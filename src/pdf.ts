import { readFile, stat } from 'node:fs/promises';

type Viewport = { width: number; height: number };
type PdfPage = {
	getViewport(options: {scale: number}): Viewport;
	render(options: { canvasContext: CanvasRenderingContext2D; viewport: Viewport }): {promise: Promise<void>};
	cleanup(): void;
};
export type PdfLibrary = {
	getDocument(options: {data: Uint8Array; isEvalSupported: false; useWorkerFetch: false; maxImageSize: number; isImageDecoderSupported?: false; isOffscreenCanvasSupported?: false}): {
		promise: Promise<{numPages: number; getPage(n: number): Promise<PdfPage>}>;
		destroy(): Promise<void>;
	};
};

export type PageImage = { width: number; height: number; bytes: Uint8Array; blank?: boolean };

export function hasInk(context: CanvasRenderingContext2D, width: number, height: number) {
	for (let y=0; y<height; y+=64) {
		const {data}=context.getImageData(0,y,width,Math.min(64,height-y));
		for (let i=0; i<data.length; i+=4) {
			if (data[i+3] && (data[i]!<250 || data[i+1]!<250 || data[i+2]!<250)) return true;
		}
	}
	return false;
}

async function renderPage(page:PdfPage, signal:AbortSignal): Promise<PageImage> {
	const canvas=createEl('canvas');
	try {
		signal.throwIfAborted();
		const original = page.getViewport({ scale: 1 });
		if (![original.width,original.height].every(n=>Number.isFinite(n) && n>0)) throw new Error('Invalid PDF page dimensions');
		const scale = Math.min(1280 / original.width, 1900 / original.height);
		const viewport = page.getViewport({ scale });
		canvas.width = Math.ceil(viewport.width);
		canvas.height = Math.ceil(viewport.height);
		const canvasContext = canvas.getContext('2d',{alpha:false});
		if (!canvasContext) throw new Error('PDF canvas unavailable');
		canvasContext.fillStyle='#fff';
		canvasContext.fillRect(0,0,canvas.width,canvas.height);
		await page.render({ canvasContext, viewport }).promise;
		signal.throwIfAborted();
		const blank=!hasInk(canvasContext,canvas.width,canvas.height);
		const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
		if (!blob) throw new Error('PDF preview encoding failed');
		return { blank, width: canvas.width, height: canvas.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
	} finally {
		canvas.width = canvas.height = 0;
		page.cleanup();
	}
}

export async function* rasterize(lib: PdfLibrary, file: string, signal: AbortSignal, onlyPage?: number): AsyncGenerator<PageImage> {
	signal.throwIfAborted();
	if (onlyPage!==undefined && (!Number.isSafeInteger(onlyPage) || onlyPage<1)) return;
	if ((await stat(file)).size > 128 * 1024 * 1024) return;
	const open=async (maxImageSize:number) => {
		const data=new Uint8Array(await readFile(file,{signal}));
		const options={data,isEvalSupported:false,useWorkerFetch:false,maxImageSize} as const;
		return maxImageSize===32_000_000 ? lib.getDocument(options) :
			lib.getDocument({...options,isImageDecoderSupported:false,isOffscreenCanvasSupported:false});
	};
	const task=await open(32_000_000);
	let fallback:ReturnType<PdfLibrary['getDocument']>|undefined;
	try {
		const pdf=await task.promise;
		let blankRetries=0;
		let preferred=pdf;
		const last=Math.min(onlyPage ?? pdf.numPages,pdf.numPages);
		for (let number=onlyPage ?? 1; number<=last; number++) {
			signal.throwIfAborted();
			let image:PageImage;
			try {
				image=await renderPage(await preferred.getPage(number),signal);
			} catch (error) {
				signal.throwIfAborted();
				if (preferred===pdf) throw error;
				preferred=pdf;
				image=await renderPage(await pdf.getPage(number),signal);
			}
			if (image.blank && preferred===pdf && blankRetries<3) {
				try {
					// PDF.js applies the scan limit per document. Reuse one higher-limit reader.
					fallback ??= await open(64_000_000);
					const reader=await fallback.promise;
					image=await renderPage(await reader.getPage(number),signal);
					// After three blank separators, use the alternate reader directly for later scans.
					if (image.blank && ++blankRetries===3) preferred=reader;
				} catch {
					signal.throwIfAborted();
					blankRetries++;
					// Keep the original page in sequence when recovery fails.
				}
			}
			signal.throwIfAborted();
			yield image;
		}
	} finally {
		try { await fallback?.destroy(); }
		finally { await task.destroy(); }
	}
}
