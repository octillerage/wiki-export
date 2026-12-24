import type { DataAdapter } from 'obsidian';
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { pack } from './pack.ts';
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

export async function browserZip(adapter:DataAdapter,handle:Handle|undefined,snapshot:Snapshot,name:string,css:string,signal:AbortSignal,rich?:RichContent,meter?:PackingMeter) {
	const encoder=new TextEncoder();
	const storage=new StorageReport();
	const seen=new Set<string>();
	const progress={bytesWritten:0};
	const parts:Blob[]=[];
	let pending:Uint8Array[]=[];
	let failure:Error|undefined;
	let ended=false;
	let last=Date.now();
	const zip=new Zip((error,chunk,final)=>{
		if (error) failure=error;
		else {
			progress.bytesWritten+=chunk.length;
			if(progress.bytesWritten>=0xffffffff) failure=new Error('This export exceeds the 4 GiB ZIP limit.');
			pending.push(chunk);
			if(final) ended=true;
		}
	});
	signal.throwIfAborted();
	const writer=await handle?.createWritable();
	async function drain() {
		if(failure) throw failure;
		for(const chunk of pending) {
			signal.throwIfAborted();
			if(writer) await writer.write(chunk);
			else parts.push(new Blob([chunk.slice()]));
		}
		pending=[];
		if(Date.now()-last>45) {
			await new Promise<void>(done=>{
				const channel=new MessageChannel();
				channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();done();};
				channel.port2.postMessage(null);
			});
			last=Date.now();
		}
		signal.throwIfAborted();
	}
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
	async function* stream(path:string) {
		const size=(await stat(path)).size;
		if(size>=0xffffffff-progress.bytesWritten) throw new Error('File exceeds remaining ZIP capacity: '+path);
		const data=await read(path);
		if(data.length!==size) throw new Error('File changed during export: '+path);
		yield data;
	}
	async function add(entry:string,content:string|Uint8Array|AsyncIterable<Uint8Array>,compress=true,owner='',extra=false) {
		signal.throwIfAborted();
		outputPath(entry);
		const key=entry.normalize().toLowerCase();
		if(seen.size>=65534||seen.has(key)||encoder.encode(entry).length>65535) throw new Error('Duplicate, oversized or excess ZIP entry: '+entry);
		seen.add(key);
		const file=compress?new ZipDeflate(entry,{level:3}):new ZipPassThrough(entry);
		zip.add(file);
		const source=typeof content==='string'?[encoder.encode(content)]:content instanceof Uint8Array?[content]:content;
		let bytes=0;
		for await (const data of source) {
			bytes+=data.length;
			if(bytes>=0xffffffff) throw new Error('ZIP entry too large: '+entry);
			for(let i=0;i<data.length;i+=524288) {
				file.push(data.subarray(i,i+524288));
				await drain();
			}
		}
		file.push(new Uint8Array(),true);
		await drain();
		storage.record(entry,owner,bytes,extra);
		meter?.entry(entry,progress.bytesWritten,entry.startsWith('pages/'));
	}
	try {
		await pack({resolve:path=>{outputPath(path);return Promise.resolve(path);},read,stat,stream},add,storage,progress,snapshot,name,css,signal,rich,meter);
		zip.end();
		await drain();
		if(!ended) throw new Error('Incomplete ZIP.');
		await writer?.close();
		return {target:handle?.name??name+'-Wiki.zip',bytes:progress.bytesWritten,blob:writer?undefined:new Blob(parts,{type:'application/zip'})};
	} catch(error) {
		zip.terminate();
		await writer?.abort().catch(()=>undefined);
		throw error;
	}
}
