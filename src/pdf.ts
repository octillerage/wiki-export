import { readFile, stat } from 'node:fs/promises';

type Viewport = { width: number; height: number };
type PdfPage = {
	getViewport(options: {scale: number}): Viewport;
	render(options: { canvasContext: CanvasRenderingContext2D; viewport: Viewport }): {promise: Promise<void>};
	cleanup(): void;
};
export type PdfLibrary = {
	getDocument(options: {data: Uint8Array; isEvalSupported: false; useWorkerFetch: false; maxImageSize: number}): {
		promise: Promise<{numPages: number; getPage(n: number): Promise<PdfPage>}>;
		destroy(): Promise<void>;
	};
};

export type PageImage = { width: number; height: number; bytes: Uint8Array };

export async function* rasterize(lib: PdfLibrary, file: string, signal: AbortSignal): AsyncGenerator<PageImage> {
	if ((await stat(file)).size > 128 * 1024 * 1024) return;
	const data = new Uint8Array(await readFile(file, { signal }));
	const task = lib.getDocument({ data, isEvalSupported: false, useWorkerFetch: false, maxImageSize: 32_000_000 });
	try {
		const pdf = await task.promise;
		for (let number = 1; number <= pdf.numPages; number++) {
			signal.throwIfAborted();
			const page = await pdf.getPage(number);
			const original = page.getViewport({ scale: 1 });
			const scale = Math.min(1280 / original.width, 1900 / original.height);
			const viewport = page.getViewport({ scale });
			const canvas = createEl('canvas');
			canvas.width = Math.ceil(viewport.width);
			canvas.height = Math.ceil(viewport.height);
			try {
				const canvasContext = canvas.getContext('2d');
				if (!canvasContext) return;
				await page.render({ canvasContext, viewport }).promise;
				const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
				if (!blob) return;
				yield { width: canvas.width, height: canvas.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
			} finally {
				canvas.width = canvas.height = 0;
				page.cleanup();
			}
		}
	} finally {
		await task.destroy();
	}
}
