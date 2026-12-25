// Only accept the desktop vault adapter's local resource URL.
export async function* localStream(resource:string,path:string,size:number,signal:AbortSignal) {
	signal.throwIfAborted();
	const url=new URL(resource);
	if(url.protocol!=='app:'||!url.host||url.username||url.password||url.hash||
		!decodeURIComponent(url.pathname).endsWith('/'+path)) throw new Error('Unexpected local resource path');
	let offset=0;
	while(offset<size) {
		signal.throwIfAborted();
		const end=Math.min(offset+8*1024**2,size)-1;
		const part=await readLocalPart(url,offset,end,size,signal);
		// Some desktop handlers return the entire file as a browser-backed Blob.
		for(let pos=0;pos<part.size;pos+=1048576) {
			signal.throwIfAborted();
			const bytes=await part.slice(pos,pos+1048576).arrayBuffer();
			signal.throwIfAborted();
			yield new Uint8Array(bytes);
		}
		offset+=part.size;
	}
}

async function readLocalPart(url:URL,start:number,end:number,size:number,signal:AbortSignal):Promise<Blob> {
	const request=new XMLHttpRequest();
	request.open('GET',url.href);
	request.responseType='blob';
	request.setRequestHeader('Range','bytes='+start+'-'+end);
	const abort=()=>request.abort();
	signal.addEventListener('abort',abort,{once:true});
	try {
		return await new Promise<Blob>((resolve,reject)=>{
			request.onabort=()=>reject(new DOMException('Cancelled','AbortError'));
			request.onerror=()=>reject(new Error('Local resource unavailable'));
			request.onload=()=>{
				const data:unknown=request.response;
				const full=request.status===200&&start===0;
				const partial=request.status===206&&request.getResponseHeader('Content-Range')==='bytes '+start+'-'+end+'/'+size;
				if((request.responseURL&&request.responseURL!==url.href)||(!full&&!partial)||
					!(data instanceof Blob)||data.size!==(full?size:end-start+1)) {
					reject(new Error('Unexpected local file response'));
					return;
				}
				resolve(data);
			};
			request.send();
		});
	} finally {
		signal.removeEventListener('abort',abort);
	}
}
