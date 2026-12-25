import { outputPath } from './paths.ts';

const crcTable=Uint32Array.from({length:256},(_,i)=>{
	let value=i;
	for(let j=0;j<8;j++) value=(value>>>1)^((value&1)?0xedb88320:0);
	return value;
});
// Fold four bytes per iteration for large media without copying or assuming alignment.
function nextTable(table:Uint32Array) {
	return table.map(value=>(value>>>8)^crcTable[value&255]!);
}
const second=nextTable(crcTable),third=nextTable(second),fourth=nextTable(third);
function updateCrc(crc:number,data:Uint8Array) {
	let i=0;
	for(;i+3<data.length;i+=4) {
		crc=fourth[(crc^data[i]!)&255]!^third[((crc>>>8)^data[i+1]!)&255]!^
			second[((crc>>>16)^data[i+2]!)&255]!^crcTable[(crc>>>24)^data[i+3]!]!;
	}
	for(;i<data.length;i++) crc=(crc>>>8)^crcTable[(crc^data[i]!)&255]!;
	return crc;
}
const limit=0xffffffff;
const u16=(n:number)=>[n&255,(n>>>8)&255];
const u32=(n:number)=>[...u16(n),...u16(n>>>16)];
const u64=(n:number)=>[...u32(n),...u32(Math.floor(n/4294967296))];
const field=(values:number[])=>values.length?[1,0,...u16(values.length*8),...values.flatMap(u64)]:[];
const encode=new TextEncoder();

// Single-disk ZIP. Stream data descriptors so no seeking or patching is required.
export class Archive {
	private offset=0;
	private directory:Uint8Array[]=[];
	private extended=false;
	private names=new Set<string>();
	private writeChunk:(part:Uint8Array)=>Promise<void>;
	constructor(write:(part:Uint8Array)=>Promise<void>) { this.writeChunk=write; }
	private async emit(data:Uint8Array) {
		if(!Number.isSafeInteger(this.offset+data.length)) throw new Error('ZIP exceeds precise browser addressing');
		await this.writeChunk(data);
		this.offset+=data.length;
	}
	async add(path:string,source:AsyncIterable<Uint8Array>,compress:boolean,size:number|undefined,signal:AbortSignal) {
		outputPath(path);
		const key=path.normalize().toLowerCase();
		const name=encode.encode(path);
		if(this.names.has(key)||name.length>65535) throw new Error('Duplicate or invalid ZIP entry: '+path);
		this.names.add(key);
		const start=this.offset;
		const wide=size===undefined?false:size>=limit-(compress?Math.ceil(size/100)+1024:0);
		const far=start>=limit;
		this.extended ||= wide||far;
		const method=compress?8:0;
		const flags=[...u16(wide||far?45:20),...u16(0x808),...u16(method),0,0,33,0];
		const local=field(wide?[0,0]:[]);
		const placeholder=u32(wide?limit:0);
		await this.emit(Uint8Array.of(80,75,3,4,...flags,0,0,0,0,...placeholder,...placeholder,...u16(name.length),...u16(local.length)));
		await this.emit(name);
		if(local.length) await this.emit(new Uint8Array(local));
		const begin=this.offset;
		let crc=limit,bytes=0;
		const iterator=source[Symbol.asyncIterator]();
		const input=new ReadableStream<Uint8Array<ArrayBuffer>>({
			async pull(control) {
				signal.throwIfAborted();
				const next=await iterator.next();
				if(next.done){control.close();return;}
				const data=next.value;
				bytes+=data.length;
				crc=updateCrc(crc,data);
				control.enqueue(data.buffer instanceof ArrayBuffer ? data as Uint8Array<ArrayBuffer> : data.slice());
			},
			async cancel(){await iterator.return?.();}
		});
		const stream=compress?input.pipeThrough(new CompressionStream('deflate-raw')):input;
		await stream.pipeTo(new WritableStream({write:part=>this.emit(part)}),{signal});
		const packed=this.offset-begin;
		if((size!==undefined&&bytes!==size)||(!wide&&Math.max(packed,bytes)>=limit)) throw new Error('Unexpected size: '+path);
		const checksum=u32((crc^limit)>>>0);
		const length=wide?u64:u32;
		await this.emit(Uint8Array.of(80,75,7,8,...checksum,...length(packed),...length(bytes)));
		const extra=field([...(wide?[bytes,packed]:[]),...(far?[start]:[])]);
		const header=Uint8Array.of(80,75,1,2,45,0,...flags,...checksum,...u32(wide?limit:packed),...u32(wide?limit:bytes),
			...u16(name.length),...u16(extra.length),0,0,0,0,0,0,0,0,0,0,...u32(far?limit:start));
		const record=new Uint8Array(header.length+name.length+extra.length);
		record.set(header);record.set(name,header.length);record.set(extra,header.length+name.length);
		this.directory.push(record);
		return bytes;
	}
	async close(){
		const start=this.offset,count=this.directory.length;
		for(const record of this.directory) await this.emit(record);
		const bytes=this.offset-start;
		if(this.extended||count>=65535||bytes>=limit||start>=limit){
			const end=this.offset;
			await this.emit(Uint8Array.of(80,75,6,6,...u64(44),45,0,45,0,0,0,0,0,0,0,0,0,...u64(count),...u64(count),...u64(bytes),...u64(start)));
			await this.emit(Uint8Array.of(80,75,6,7,0,0,0,0,...u64(end),1,0,0,0));
		}
		const n=u16(Math.min(count,65535));
		await this.emit(Uint8Array.of(80,75,5,6,0,0,0,0,...n,...n,...u32(Math.min(limit,bytes)),...u32(Math.min(limit,start)),0,0));
	}
}
