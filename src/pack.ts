import { findHome } from './home.ts';
import { escapeHtml, onlineMedia } from './markdown.ts';
import { viewerStyle, mountViewer } from './viewer.ts';
import { StorageReport } from './storage.ts';
import type { PackingMeter } from './progress.ts';
import { graphStyle } from './graph-style.ts';
import { searchScript, searchShortcut } from './search.ts';
import { searchStyle } from './search-style.ts';
import { profileCss, profileReader } from './profile-page.ts';
import { retromaReader } from './retroma.ts';
import { drawingSvg, localScene } from './drawing.ts';
import type { Snapshot, RichContent } from './markdown.ts';
import { attachmentPage, outputPath, relativeHref } from './paths.ts';
import { readerScript } from './reader.ts';
import { renderPages } from './render.ts';
import { wikiCss } from './styles.ts';

// Standalone offline helper. The script is fixed at export time. File bytes
// are inert base64 text, never interpreted as code or used as a URL.
function saveOfflineFile() {
	const link = document.querySelector<HTMLAnchorElement>('a[download]')!;
	const chunks = document.querySelector('pre')!.textContent.split('\n');
	const parts: Blob[] = [];
	for (const chunk of chunks) {
		if (!chunk) continue;
		const data = atob(chunk);
		const bytes = new Uint8Array(data.length);
		for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
		parts.push(new Blob([bytes]));
	}
	const payload=new Blob(parts, {type:'application/octet-stream'});
	if (window.parent===window) {
		link.href=URL.createObjectURL(payload);
		return;
	}
	// file: frames have opaque origins. Send bytes only over the requesting
	// reader's private port after checking that it belongs to this export.
	const key=link.dataset.export;
	window.addEventListener('message',(event:MessageEvent)=>{
		if (!key || event.source!==window.parent || event.data!==key || !event.ports[0]) return;
		event.ports[0].postMessage(payload);
		event.ports[0].close();
	},{once:true});
	window.parent.postMessage('wiki-save-ready','*');
}

async function* downloadPayload(source: AsyncIterable<Uint8Array> | Uint8Array[], name:string, nonce:string, saveKey:string, signal:AbortSignal) {
	yield encode(`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'"><title>Save file</title><a data-export="${saveKey}" download="${escapeHtml(name)}">Save file</a><pre hidden>`);
	for await (const chunk of source) {
		signal.throwIfAborted();
		for (let i=0;i<chunk.length;i+=65536) yield encode(base64(chunk.subarray(i,i+65536))+'\n');
	}
	yield encode(`</pre><script nonce="${nonce}">(${saveOfflineFile.toString()})();</script>`);
}

type Source={
	resolve:(path:string)=>Promise<string>;
	stat:(path:string)=>Promise<{size:number;mtimeMs:number}>;
	stream:(path:string)=>AsyncIterable<Uint8Array>;
	read:(path:string)=>Promise<Uint8Array>;
};
type Add=(entry:string,content:string|Uint8Array|AsyncIterable<Uint8Array>,compress?:boolean,owner?:string,extra?:boolean)=>Promise<void>;
const encode=(value:string)=>new TextEncoder().encode(value);
function base64(bytes:Uint8Array) {
	const native=bytes as Uint8Array & {toBase64?:()=>string};
	if(native.toBase64) return native.toBase64();
	let out='';
	for(let i=0;i<bytes.length;i+=24576) out+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
	return out;
}

export async function pack(io:Source,add:Add,storage:StorageReport,destination:{bytesWritten:number},snapshot:Snapshot,name:string,css:string,signal:AbortSignal,rich?:RichContent,meter?:PackingMeter) {
	const {resolve,stat,stream,read}=io;
	await add('wiki.css', wikiCss + css + (rich?.profile ? profileCss : '') + searchStyle + graphStyle + viewerStyle);
	const drawings = new Map<string, string>();
	const pages: NonNullable<RichContent['pages']> = new Map();
	const embedded = new Set(snapshot.notes.flatMap(n => n.references.filter(ref => ref.embedded).map(ref => ref.target)));
	if (rich && !rich.pdf && snapshot.attachments.some(path=>embedded.has(path) && /\.pdf$/i.test(path))) {
		rich.drawingWarnings?.push('PDF renderer unavailable. Open the original PDFs to view them.');
	}
	const render = { ...rich, onlineMedia: rich?.onlineMedia ?? onlineMedia(snapshot.notes), pages, diagrams: rich?.diagrams ?? new Map<string, string>(), drawings };
	const assets=new Map(snapshot.attachments.map(path=>[path.toLowerCase(),path]));
	const uniqueNames=new Map<string,string|null>();
	for (const [key,name] of assets) {
		const base=key.slice(key.lastIndexOf('/')+1);
		uniqueNames.set(base,uniqueNames.has(base)?null:name);
	}
	async function preview(path:string,source:string,refs:Snapshot['notes'][number]['references']=[]) {
		signal.throwIfAborted();
		meter?.start('Rendering '+path);
		let svg='';
		if (rich?.renderDrawing && localScene(source)) {
			try { svg=await rich.renderDrawing(path); }
			catch { /* Use an existing local preview or the standalone renderer. */ }
			signal.throwIfAborted();
		}
		if (svg && /\.pdf(?:#|\||\]\])/i.test(source) && !/<image\b/i.test(svg)) svg='';
		if (!svg) {
			const layers=Array.from(source.matchAll(/^([\w-]+):\s*!?\[\[([^|\]#]+)(?:[|#][^\]]*)?\]\]/gm),match=>{
				const key=match[2]!.trim().toLowerCase();
				const explicit=refs.find(r=>r.link.split('#')[0]!.trim().toLowerCase()===key)?.target;
				const target=explicit ? assets.get(explicit.toLowerCase()) : key.includes('/') ? assets.get(key) : uniqueNames.get(key);
				return {match,key,target};
			});
			const stem=path.replace(/\.md$/i,'');
			const bases=[stem,stem.replace(/\.excalidraw$/i,'')];
			for (const base of bases) {
				for (const type of ['svg','png']) {
					const file=assets.get((base+'.'+type).toLowerCase());
					if (!file) continue;
					const saved=await stat(await resolve(file));
					const original=await stat(await resolve(path));
					if (!saved.size||saved.mtimeMs<original.mtimeMs) continue;
					const backgrounds=new Set([...refs.map(ref=>ref.target),...layers.map(layer=>layer.target)].filter((name):name is string=>
						!!name && /\.pdf$/i.test(name) && assets.has(name.toLowerCase())));
					let stale=false;
					for(const name of backgrounds){
						signal.throwIfAborted();
						if ((await stat(await resolve(name))).mtimeMs>saved.mtimeMs) {
							stale=true;
							break;
						}
					}
					if(stale) continue;
					drawings.set(path,outputPath(file));
					rich?.drawingWarnings?.push(path+' · Using saved preview '+file);
					return;
				}
			}
			const images:Record<string,{dataURL:string}>=Object.create(null) as Record<string,{dataURL:string}>;
			let budget=24*1024*1024;
			for (const {match,key,target} of layers) {
				signal.throwIfAborted();
				if (!target||!assets.has(target.toLowerCase())) {
					if (/\.pdf$/i.test(key)) rich?.drawingWarnings?.push(path+' - Unresolved PDF layer '+match[2]);
					continue;
				}
				if (/\.pdf$/i.test(target)) {
					const number=Number(/[#&]page=([^&|\]]+)/i.exec(match[0])?.[1] ?? 1);
					const id=match[1]!;
					let issue=!rich?.pdf ? 'Renderer unavailable' : budget<=0 ? 'Drawing size limit' : 'Page unavailable';
					if (rich?.pdf && budget>0 && Number.isSafeInteger(number) && number>0) {
						const pdfFile=await resolve(target);
						try {
							for await (const page of rich.pdf(pdfFile,signal,number)) {
								signal.throwIfAborted();
								if (page.blank) issue='Blank preview';
								else if(page.bytes.length>budget) issue='Drawing size limit';
								else {
									budget-=page.bytes.length;
									images[id]={dataURL:'data:image/jpeg;base64,'+base64(page.bytes)};
								}
								break;
							}
						} catch { signal.throwIfAborted(); }
					}
					if (!Object.prototype.hasOwnProperty.call(images,id)) rich?.drawingWarnings?.push(path+' - '+issue+' for PDF layer '+target+' page '+number);
					continue;
				}
				const ext=/\.(jpe?g|png|gif|webp)$/i.exec(target)?.[1]?.toLowerCase();
				if (!ext) continue;
				const file=await resolve(target);
				const length=(await stat(file)).size;
				if (length>budget) {
					rich?.drawingWarnings?.push(path+' - Drawing size limit for '+target);
					continue;
				}
				budget-=length;
				images[match[1]!]={dataURL:'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+base64(await read(file))};
			}
			svg=drawingSvg(source,images);
			rich?.drawingWarnings?.push(path+(svg?' · Simplified preview. Check complex elements.':' · No preview available. Original included.'));
		}
		if (!svg) return;
		const out = 'drawings/' + path + '.svg';
		await add(out, svg,true,path,true);
		drawings.set(path, out);
	}
	for (const note of snapshot.notes) {
		if (!/\.excalidraw\.md$/i.test(note.path) && !/^excalidraw-plugin:/m.test(note.markdown)) continue;
		await add('sources/' + note.path, note.markdown,true,note.path,true);
		await preview(note.path, note.markdown,note.references);
	}
	const nonce = base64(crypto.getRandomValues(new Uint8Array(16)));
	const saveKey = base64(crypto.getRandomValues(new Uint8Array(16)));

	const downloads: [string, number][] = [];
	async function downloadable(path: string, source: string | Uint8Array, owner:string) {
		const id=downloads.length;
		const bytes=typeof source==='string' ? stream(source) : [source];
		await add('downloads/'+id+'.html',downloadPayload(bytes,path.split('/').pop()!,nonce,saveKey,signal),true,owner,true);
		downloads.push([relativeHref('Open Wiki.html',path),id]);
	}
	for (const asset of snapshot.attachments) {
		meter?.start(asset);
		const path = await resolve(asset);
		await add(outputPath(asset), stream(path), !/\.(?:png|jpe?g|zip|mp4|m4v|mov|webm|ogv|mp3|m4a|ogg|flac|webp|pdf|avif)$/i.test(asset),asset);
		if (needsDownloadCopy(asset,(await stat(path)).size)) {
			await downloadable(outputPath(asset), path,asset);
		}
		meter?.entry(outputPath(asset),destination.bytesWritten,true);
	}
	for (const path of snapshot.attachments) {
		if (rich?.pdf && /\.pdf$/i.test(path)) {
			const file = await resolve(path);
			meter?.start('Preparing PDF · '+path);
			const iterator = rich.pdf(file, signal)[Symbol.asyncIterator]();
			const list: {path: string; width: number; height: number}[] = [];
			pages.set(path, list);
			const blanks:number[]=[];
			let interrupted=false;
			try {
				while (true) {
					signal.throwIfAborted();
					const page = await iterator.next().catch(() => {
						signal.throwIfAborted();
						interrupted=true;
						rich.drawingWarnings?.push(path+' - PDF preview interrupted. Open the original PDF.');
						return undefined;
					});
					if (!page || page.done) break;
					if (page.value.blank) blanks.push(list.length+1);
					const entry = 'pdf/' + pages.size + '/' + (list.length + 1) + '.jpg';
					await add(entry, page.value.bytes,false,path,true);
					meter?.preview(path,list.length+1,page.value.pageCount,destination.bytesWritten);
					list.push({path: entry, width: page.value.width, height: page.value.height});
				}
			} finally {
				await iterator.return?.();
			}
			if (!list.length && !interrupted) rich.drawingWarnings?.push(path+' - No PDF preview generated. Open the original PDF.');
			if (blanks.length) {
				const ranges:string[]=[];
				for(let i=0;i<blanks.length;i++){
					const start=blanks[i]!;
					while(i+1<blanks.length && blanks[i+1]===blanks[i]!+1) i++;
					ranges.push(start===blanks[i] ? String(start) : start+'-'+blanks[i]);
				}
				rich.drawingWarnings?.push(path+' - Blank PDF previews on pages '+ranges.join(', ')+'. Check the original PDF.');
			}
		}
		if (/\.excalidraw$/i.test(path)) await preview(path, new TextDecoder().decode(await read(await resolve(path))));
	}
	for (const note of snapshot.notes) {
		if (/\.excalidraw\.md$/i.test(note.path) || /^excalidraw-plugin:/m.test(note.markdown)) {
			await downloadable('sources/' + note.path, encode(note.markdown),note.path);
		}
	}
	const extra = css.includes('--wiki-retroma:1;') ? '\n;(' + retromaReader.toString() + ')(wikiPart);' : '';
	const profileScript = rich?.profile ? '\n;(' + profileReader.toString() + ')(wikiPart);' : '';
	const home=findHome(snapshot.notes,name,rich?.info?.configured,rich?.info?.selected);
	await add('reader.js', readerScript(snapshot.notes, downloads, snapshot.backlinks, snapshot.attachments, saveKey, home?snapshot.notes.indexOf(home):-1) + extra + profileScript + '\n;(' + searchShortcut.toString() + ')(wikiPart);\n;(' + mountViewer.toString() + ')(wikiPart);');
	await add('search.js', searchScript(snapshot.notes,snapshot.attachments));
	const notePaths=new Map(snapshot.notes.map(n=>[outputPath(n.path),n.path]));
	for (const asset of snapshot.attachments) notePaths.set(attachmentPage(asset),asset);
	let about='';
	for (const page of renderPages(snapshot, name, nonce, render)) {
		if (page.path==='About.html') about=page.html;
		else await add(page.path,page.html,true,notePaths.get(page.path),page.path.startsWith('file-pages/'));
	}
	if (about) await add('About.html',storage.page(about));
}

export function needsDownloadCopy(asset:string,bytes:number) {
	return !/\.(?:mp4|m4v|mov|mkv|avi|webm|ogv|mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(asset) && bytes <= 100 * 1024 * 1024;
}
