import { archiveName } from './saved-zip.ts';
import { localStream } from './local-stream.ts';
import type { DataAdapter } from 'obsidian';
import {Archive} from './zip64.ts';
import { pack, needsDownloadCopy } from './pack.ts';
import { outputPath } from './paths.ts';
import { StorageReport } from './storage.ts';
import type { PackingMeter } from './progress.ts';
import type { Snapshot, RichContent } from './markdown.ts';

type Writer={write:(data:Uint8Array)=>Promise<void>;close:()=>Promise<void>;abort:()=>Promise<void>};
type Handle={name:string;createWritable:()=>Promise<Writer>};
type Picker=(options:{suggestedName:string;startIn:string;types:{description:string;accept:Record<string,string[]>}[]})=>Promise<Handle>;
export async function chooseZip(win:Window,name:string) {
	const picker=(win as Window & {showSaveFilePicker?:Picker}).showSaveFilePicker;
	if (!picker) return;
	try {
		return await picker.call(win,{suggestedName:name,startIn:'downloads',types:[{description:'Wiki ZIP',accept:{'application/zip':['.zip']}}]});
	} catch (err) {
		if (err instanceof Error && ['NotSupportedError','SecurityError'].includes(err.name)) return;
		throw err;
	}
}

// Only reclaim our own private temporary ZIPs after the creating window exits.
// A lock survives dialog closure and is automatically released on window exit.
export async function cleanFinishedSessions() {
	if(typeof navigator==='undefined'||!navigator.storage?.getDirectory||!navigator.locks) return;
	const root=await navigator.storage.getDirectory();
	const entries=root as FileSystemDirectoryHandle & {keys():AsyncIterable<string>};
	if(!entries.keys) return;
	for await(const name of entries.keys()) {
		if(!/^wiki-export-session-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.zip$/.test(name)) continue;
		await navigator.locks.request(name,{ifAvailable:true},async lock=>{
			if(lock) await root.removeEntry(name).catch(()=>undefined);
		});
	}
}

// Browser-private temporary output when a native Save dialog is unavailable.
async function temporaryZip() {
	if(typeof navigator==='undefined'||!navigator.storage?.getDirectory) return;
	try {
		const root=await navigator.storage.getDirectory();
		const name=(navigator.locks?'wiki-export-session-':'wiki-export-')+crypto.randomUUID()+'.zip';
		let release:(()=>void)|undefined;
		if(navigator.locks) {
			await new Promise<void>((resolve,reject)=>{
				void navigator.locks.request(name,()=>new Promise<void>(done=>{
					release=done;
					resolve();
				})).catch(reject);
			});
		}
		const cleanup=async()=>{await root.removeEntry(name).catch(()=>undefined);release?.();};
		try {
			const file=await root.getFileHandle(name,{create:true});
			const sink=await file.createWritable();
			const writer:Writer={write:async data=>sink.write(data as Uint8Array<ArrayBuffer>),close:()=>sink.close(),abort:()=>sink.abort()};
			return {file,writer,cleanup};
		} catch {await cleanup();}
	} catch { /* Browser storage unavailable. Use the Blob download path. */ }
	return undefined;
}

export async function browserZip(adapter:DataAdapter,handle:Handle|undefined,snapshot:Snapshot,name:string,css:string,signal:AbortSignal,rich?:RichContent,meter?:PackingMeter,temporary=false) {
	const encoder=new TextEncoder();
	const storage=new StorageReport();
	const sourceSizes=new WeakMap<AsyncIterable<Uint8Array>,string>();
	const progress={bytesWritten:0};
	const parts:Blob[]=[];
	signal.throwIfAborted();
	const temp=!handle&&temporary?await temporaryZip():undefined;
	const writer=temp?.writer??await handle?.createWritable();
	let last=Date.now();
	let cache:{path:string;data:Uint8Array}|undefined;
	let used=0;
	const buffer=new Uint8Array(1048576);
	async function flush() {
		if(!used) return;
		const chunk=buffer.subarray(0,used);
		if(writer) await writer.write(chunk.slice());
		else parts.push(new Blob([chunk]));
		used=0;
	}
	const zip=new Archive(async chunk=>{
			signal.throwIfAborted();
			for(let i=0;i<chunk.length;) {
				const n=Math.min(buffer.length-used,chunk.length-i);
				buffer.set(chunk.subarray(i,i+n),used);
				used+=n;i+=n;
				if(used===buffer.length) await flush();
			}
			progress.bytesWritten+=chunk.length;
			if(Date.now()-last>60) {
				await new Promise<void>(done=>{
					const channel=new MessageChannel();
					channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();done();};
					channel.port2.postMessage(null);
				});
				last=Date.now();
			}
	});
	async function stat(path:string) {
		const file=await adapter.stat(path);
		if(!file||file.type!=='file') throw new Error('Missing file: '+path);
		return {size:file.size,mtimeMs:file.mtime};
	}
	async function read(path:string) {
		signal.throwIfAborted();
		const data=new Uint8Array(await adapter.readBinary(path));
		signal.throwIfAborted();
		return data;
	}
	function stream(path:string) { const result=chunksOf(path);sourceSizes.set(result,path);return result; }
	let streamed=0;
	async function* chunksOf(path:string) {
		const cached=cache;
		cache=undefined;
		if(cached?.path===path) {yield cached.data;return;}
		const {size,mtimeMs}=await stat(path);
		if(size>=128*1024**2) {
			let started=false;
			try {
				for await(const chunk of localStream(adapter.getResourcePath(path),path,size,signal)) {
					started=true;
					yield chunk;
				}
				const after=await stat(path);
				if(after.size!==size||after.mtimeMs!==mtimeMs) throw new Error('File changed during export: '+path);
				streamed++;
				return;
			} catch(error) {
				signal.throwIfAborted();
				if(started||size>=1024**3) throw new Error('Cannot stream '+path+' locally. '+String(error));
			}
		}
		const data=await read(path);
		if(data.length!==size) throw new Error('File changed during export: '+path);
		if(needsDownloadCopy(path,size)) cache={path,data};
		yield data;
	}
	async function add(entry:string,content:string|Uint8Array|AsyncIterable<Uint8Array>,compress=true,owner='',extra=false) {
		signal.throwIfAborted();
		const data=typeof content==='string'?encoder.encode(content):content;
		async function* chunks() {
			let done=0,nextUpdate=0;
			for await (const bytes of data instanceof Uint8Array?[data]:data) {
				for(let pos=0;pos<bytes.length;pos+=524288) {
					const block=bytes.subarray(pos,pos+524288);
					yield block;
					done+=block.length;
					if(meter&&path&&size&&size>100*1024**2&&Date.now()>=nextUpdate) {
						meter.partial(entry,progress.bytesWritten,done,size);
						nextUpdate=Date.now()+125;
					}
				}
			}
		}
		const path=data instanceof Uint8Array?undefined:sourceSizes.get(data);
		const size=data instanceof Uint8Array?data.length:path?(await stat(path)).size:undefined;
		const bytes=await zip.add(entry,chunks(),compress,size,signal);
		storage.record(entry,owner,bytes,extra);
		if(!path&&!entry.startsWith('pdf/')) meter?.entry(entry,progress.bytesWritten,entry.startsWith('pages/'));
	}
	try {
		await pack({resolve:path=>{outputPath(path);return Promise.resolve(path);},read,stat,stream},add,storage,progress,snapshot,name,css,signal,rich,meter);
		meter?.save();
		await zip.close();
		await flush();
		signal.throwIfAborted();
		await writer?.close();
		return {target:handle?.name??archiveName(name),bytes:progress.bytesWritten,cleanup:temp?.cleanup,mode:(handle?'Direct save':temp?'Temporary disk':'Browser download')+(streamed?' · Streamed '+streamed:''),blob:temp?await temp.file.getFile():writer?undefined:new Blob(parts,{type:'application/zip'})};
	} catch(error) {

		await writer?.abort().catch(()=>undefined);
		await temp?.cleanup();
		throw error;
	}
}
