import { escapeHtml } from './markdown.ts';
import { coverUrl } from './content.ts';
import { viewerStyle, mountViewer } from './viewer.ts';
import { StorageReport } from './storage.ts';
import type { PackingMeter } from './progress.ts';
import { graphStyle } from './graph-style.ts';
import { searchScript, searchShortcut } from './search.ts';
import { searchStyle } from './search-style.ts';
import { profileCss, profileReader } from './profile-page.ts';
import { retromaReader } from './retroma.ts';
import { drawingSvg } from './drawing.ts';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat, link, mkdtemp, open, readFile, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { win32 } from 'node:path';
import { ZipFile } from 'yazl';
import { Readable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { assertSeparatePaths, inspectPath, resolveCandidate, sourceFile } from './destination.ts';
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

async function* downloadPayload(source: AsyncIterable<Buffer> | Buffer[], name:string, nonce:string, saveKey:string, signal:AbortSignal) {
	yield Buffer.from(`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'"><title>Save file</title><a data-export="${saveKey}" download="${escapeHtml(name)}">Save file</a><pre hidden>`);
	for await (const chunk of source) {
		signal.throwIfAborted();
		for (let i=0;i<chunk.length;i+=65536) yield Buffer.from(chunk.subarray(i,i+65536).toString('base64')+'\n');
	}
	yield Buffer.from(`</pre><script nonce="${nonce}">(${saveOfflineFile.toString()})();</script>`);
}

function fingerprint(vault: string) {
	return createHash('sha256').update('wiki-export/1\0' + vault.toLowerCase() + '\0');
}

async function previousZip(path: string, vault: string, signal: AbortSignal) {
	const stat = await inspectPath(path);
	if (!stat) return null;
	if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size < 86) {
		throw new Error('Choose a new ZIP filename.');
	}
	const file = await open(path, 'r');
	try {
		const footer = Buffer.alloc(86);
		await file.read(footer, 0, 86, stat.size - 86);
		if (footer.readUInt32LE() === 0x06054b50 && footer.readUInt16LE(20) === 64) {
			const hash = fingerprint(vault);
			for await (const bytes of file.createReadStream({ end: stat.size - 65, autoClose: false })) {
				signal.throwIfAborted();
				hash.update(bytes as Buffer);
			}
			const digest = hash.digest('hex');
			if (footer.toString('ascii', 22) === digest) return digest;
		}
		throw new Error('Unrelated or modified ZIP. Choose a new filename.');
	} finally {
		await file.close();
	}
}

export async function zipTarget(vault: string, destination: string) {
	assertSeparatePaths(vault, destination);
	const name = win32.basename(destination);
	outputPath(name);
	if (!/\.zip$/i.test(name)) throw new Error('Choose a .zip file.');
	const parent = win32.dirname(win32.resolve(destination));
	// Saving beside the vault is valid, even when its parent is a drive root.
	const target = win32.join(await resolveCandidate(parent), name);
	assertSeparatePaths(await realpath(vault), target);
	return target;
}

async function buildZip(path: string, vault: string, snapshot: Snapshot, name: string, css: string, signal: AbortSignal, rich?: RichContent, meter?: PackingMeter) {
	const zip = new ZipFile();
	const output = zip.outputStream as Readable;
	const seen = new Set<string>();
	const destination = createWriteStream(path, { flags: 'wx' });
	let active: Readable | undefined;
	let failure: Error | undefined;
	zip.on('error', (error: Error) => output.destroy(error));
	const writing = pipeline(output, destination, {signal}).catch((error: Error) => {
		failure = error;
		active?.destroy(error);
	});

	const storage=new StorageReport();
	async function add(entry: string, content: string | Uint8Array | AsyncIterable<Buffer>, compress = true, owner = '', extra = false) {
		signal.throwIfAborted();
		if (failure) throw failure;
		outputPath(entry);
		const key = entry.normalize().toLowerCase();
		if (seen.has(key) || Buffer.byteLength(entry) > 65535) throw new Error('Invalid ZIP entry: ' + entry);
		seen.add(key);
		const source=typeof content === 'string' || content instanceof Uint8Array ? [Buffer.from(content)] : content;
		let bytes=0;
		async function* measured() {
			for await (const chunk of source) {
				bytes+=chunk.length;
				yield chunk;
			}
		}
		const input=Readable.from(measured(), { objectMode:false });
		active = input;
		try {
			zip.addReadStream(input, entry, {compressionLevel: compress ? 3 : 0});
			await finished(input, { cleanup: true });
			storage.record(entry,owner,bytes,extra);
			meter?.entry(entry,destination.bytesWritten,entry.startsWith('pages/'));
		} finally {
			active = undefined;
			input.destroy();
		}
	}
	try {
		await add('wiki.css', wikiCss + css + (rich?.profile ? profileCss : '') + searchStyle + graphStyle + viewerStyle);
		const drawings = new Map<string, string>();
		const pages: NonNullable<RichContent['pages']> = new Map();
		const embedded = new Set(snapshot.notes.flatMap(n => n.references.filter(ref => ref.embedded).map(ref => ref.target)));
		if (rich && !rich.pdf && snapshot.attachments.some(path=>embedded.has(path) && /\.pdf$/i.test(path))) {
			rich.drawingWarnings?.push('PDF renderer unavailable. Open the original PDFs to view them.');
		}
		const covers=new Map<string,string>();
		const skippedCovers=rich?.skippedCovers ?? [];
		skippedCovers.length=0;
		if (rich?.loadCover) {
			const load=rich.loadCover;
			const byUrl=new Map<string,string[]>();
			for (const note of snapshot.notes) {
				const url=coverUrl(note);
				if (!url) continue;
				const owners=byUrl.get(url)??[];
				owners.push(note.path);
				byUrl.set(url,owners);
			}
			const jobs=[...byUrl];

			for (let i=0;i<jobs.length;i+=4) {
				signal.throwIfAborted();
				const batch=jobs.slice(i,i+4);
				const images=await Promise.all(batch.map(([url])=>load(url,signal).catch(()=>undefined)));
				for (const [j,[url,owners]] of batch.entries()) {
					signal.throwIfAborted();
					const bytes=images[j];
					if (!bytes) { skippedCovers.push({url,owners}); continue; }
					const path='covers/'+(i+j+1)+'.jpg';
					await add(path,bytes,false,owners[0],true);
					for (const owner of owners) covers.set(owner,path);
				}
				if (i===0 && images.every(bytes=>!bytes) && jobs.length>4) {
					for (const [url,owners] of jobs.slice(4)) skippedCovers.push({url,owners});
					break;
				}
			}
		}
		const render = { ...rich, covers, skippedCovers, pages, diagrams: rich?.diagrams ?? new Map<string, string>(), drawings };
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
			if (rich?.renderDrawing) {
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
						const saved=await stat(await sourceFile(vault,file));
						const original=await stat(await sourceFile(vault,path));
						if (!saved.size||saved.mtimeMs<original.mtimeMs) continue;
						const backgrounds=new Set([...refs.map(ref=>ref.target),...layers.map(layer=>layer.target)].filter((name):name is string=>
							!!name && /\.pdf$/i.test(name) && assets.has(name.toLowerCase())));
						let stale=false;
						for(const name of backgrounds){
							signal.throwIfAborted();
							if ((await stat(await sourceFile(vault,name))).mtimeMs>saved.mtimeMs) {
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
							const pdfFile=await sourceFile(vault,target);
							try {
								for await (const page of rich.pdf(pdfFile,signal,number)) {
									signal.throwIfAborted();
									if (page.blank) issue='Blank preview';
									else if(page.bytes.length>budget) issue='Drawing size limit';
									else {
										budget-=page.bytes.length;
										images[id]={dataURL:'data:image/jpeg;base64,'+Buffer.from(page.bytes).toString('base64')};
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
					const file=await sourceFile(vault,target);
					const length=(await stat(file)).size;
					if (length>budget) {
						rich?.drawingWarnings?.push(path+' - Drawing size limit for '+target);
						continue;
					}
					budget-=length;
					images[match[1]!]={dataURL:'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+(await readFile(file)).toString('base64')};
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
		for (const path of snapshot.attachments) {
			if (rich?.pdf && /\.pdf$/i.test(path)) {
				const file = await sourceFile(vault, path);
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
						await add(entry, page.value.bytes,true,path,true);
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
			if (/\.excalidraw$/i.test(path)) await preview(path, await readFile(await sourceFile(vault, path), 'utf8'));
		}
		const nonce = randomBytes(16).toString('base64');
		const saveKey = randomBytes(16).toString('base64');

		const downloads: [string, number][] = [];
		async function downloadable(path: string, source: string | Buffer, owner:string) {
			const id=downloads.length;
			const bytes=typeof source==='string' ? createReadStream(source) : [source];
			await add('downloads/'+id+'.html',downloadPayload(bytes,path.split('/').pop()!,nonce,saveKey,signal),true,owner,true);
			downloads.push([relativeHref('Open Wiki.html',path),id]);
		}
		for (const asset of snapshot.attachments) {
			const path = await sourceFile(vault, asset);
			await add(outputPath(asset), createReadStream(path), !/\.(?:png|jpe?g|zip|mp4|m4v|mov|webm|ogv|mp3|m4a|ogg|flac|webp|pdf|avif)$/i.test(asset),asset);
			if (needsDownloadCopy(asset,(await stat(path)).size)) {
				await downloadable(outputPath(asset), path,asset);
			}
			meter?.entry(outputPath(asset),destination.bytesWritten,true);
		}
		for (const note of snapshot.notes) {
			if (/\.excalidraw\.md$/i.test(note.path) || /^excalidraw-plugin:/m.test(note.markdown)) {
				await downloadable('sources/' + note.path, Buffer.from(note.markdown),note.path);
			}
		}
		const extra = css.includes('--wiki-retroma:1;') ? '\n;(' + retromaReader.toString() + ')();' : '';
		const profileScript = rich?.profile ? '\n;(' + profileReader.toString() + ')();' : '';
		await add('reader.js', readerScript(snapshot.notes, downloads, snapshot.backlinks, snapshot.attachments, saveKey) + extra + profileScript + '\n;(' + searchShortcut.toString() + ')();\n;(' + mountViewer.toString() + ')();');
		await add('search.js', searchScript(snapshot.notes,snapshot.attachments));
		const notePaths=new Map(snapshot.notes.map(n=>[outputPath(n.path),n.path]));
		for (const asset of snapshot.attachments) notePaths.set(attachmentPage(asset),asset);
		let about='';
		for (const page of renderPages(snapshot, name, nonce, render)) {
			if (page.path==='About.html') about=page.html;
			else await add(page.path,page.html,true,notePaths.get(page.path),page.path.startsWith('file-pages/'));
		}
		if (about) await add('About.html',storage.page(about));

		// Reserve the comment before hashing so previous ZIP32 exports stay compatible.
		zip.end({ forceZip64Format: false, comment: '0'.repeat(64) });
		await writing;
		if (failure) throw failure;
		const file = await open(path, 'r+');
		try {
			const offset = (await file.stat()).size - 64;
			let checked=0;
			meter?.check(offset+64,checked);
			const hash = fingerprint(vault);
			for await (const chunk of file.createReadStream({ end: offset - 1, autoClose: false })) {
				signal.throwIfAborted();
				hash.update(chunk as Buffer);
				checked+=(chunk as Buffer).length;
				meter?.check(offset+64,checked);
			}
			const { bytesWritten } = await file.write(hash.digest('hex'), offset, 'ascii');
			if (bytesWritten !== 64) throw new Error('Incomplete ZIP comment.');
			await file.sync();
		} finally {
			await file.close();
		}
	} finally {
		output.destroy();
		await writing;
	}
}

// Capture the exact regular file accepted by the native Save dialog before reading the vault.
export async function selectedZip(target:string) {
	const file=await inspectPath(target);
	if (file && (!file.isFile() || file.isSymbolicLink() || file.nlink!==1)) {
		throw new Error('Choose a ZIP filename without links or shortcuts.');
	}
	return { target, identity:file ? [file.dev,file.ino,file.birthtimeMs,file.ctimeMs,file.mtimeMs,file.size].join(':') : null };
}
export async function exportZip(vault: string, destination: string, snapshot: Snapshot, name: string, css = '', signal = new AbortController().signal, rich?: RichContent, meter?: PackingMeter, selection?: Awaited<ReturnType<typeof selectedZip>>) {
	signal.throwIfAborted();
	if (snapshot.uncached.length) throw new Error('Wait for indexing to finish: ' + snapshot.uncached[0]);
	const source = await realpath(vault);
	const target = await zipTarget(source, destination);
	const identify = async () => selection ? (await selectedZip(target)).identity : previousZip(target,source,signal);
	const previous=await identify();
	if (selection && (selection.target!==target || selection.identity!==previous)) throw new Error('Destination changed after selection. Please save again.');
	const work = await mkdtemp(win32.join(win32.dirname(target), '.wiki-export-'));
	const staged = win32.join(work, 'new.zip');
	try {
		await buildZip(staged, source, snapshot, name, css, signal, rich, meter);
		meter?.save();
		if (await zipTarget(source, destination) !== target || await identify() !== previous) {
			throw new Error('Destination changed during export.');
		}
		signal.throwIfAborted();
		try {
			if (previous) await rename(staged, target);
			else await link(staged, target);
		} catch (error) {
			if (error instanceof Error && 'code' in error && ['EPERM','EBUSY','EACCES'].includes(String(error.code))) {
				throw new Error('Windows could not save the ZIP. Close any app using it, check folder permissions or choose a new filename.');
			}
			throw error;
		}
		return target;
	} finally {
		await unlink(staged).catch(() => undefined);
		await rmdir(work).catch(() => undefined);
	}
}

export function needsDownloadCopy(asset:string,bytes:number) {
	return !/\.(?:mp4|m4v|mov|mkv|avi|webm|ogv|mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(asset) && bytes <= 100 * 1024 * 1024;
}
