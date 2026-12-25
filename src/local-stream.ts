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
		let part:Blob;
		try {
			part=await readLocalPart(url,offset,end,size,signal,true);
		} catch(error) {
			signal.throwIfAborted();
			// A desktop handler can hide range headers. Retry once without Range,
			// then slice the validated whole Blob from the next unread byte.
			try {
				const whole=await readLocalPart(url,0,size-1,size,signal,false);
				part=whole.slice(offset);
			} catch(retry) {
				signal.throwIfAborted();
				throw new Error('Range read: '+String(error)+'; whole file: '+String(retry));
			}
		}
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

async function readLocalPart(url:URL,start:number,end:number,size:number,signal:AbortSignal,ranged:boolean):Promise<Blob> {
	const request=new XMLHttpRequest();
	request.open('GET',url.href);
	request.responseType='blob';
	if(ranged) request.setRequestHeader('Range','bytes='+start+'-'+end);
	const abort=()=>request.abort();
	signal.addEventListener('abort',abort,{once:true});
	try {
		return await new Promise<Blob>((resolve,reject)=>{
			request.onabort=()=>reject(new DOMException('Cancelled','AbortError'));
			request.onerror=()=>reject(new Error('Local resource unavailable'));
			request.onload=()=>{
				const data:unknown=request.response;
				const received=request.responseURL?new URL(request.responseURL,url):url;
				const sameFile=received.protocol===url.protocol&&received.host===url.host&&received.pathname===url.pathname;
				const full=(request.status===200||request.status===206)&&start===0&&data instanceof Blob&&data.size===size;
				const partial=request.status===206&&request.getResponseHeader('Content-Range')==='bytes '+start+'-'+end+'/'+size;
				if(!sameFile||(!full&&!partial)||
					!(data instanceof Blob)||data.size!==(full?size:end-start+1)) {
					reject(new Error('Status '+request.status+', received '+(data instanceof Blob?data.size:'unknown')+' bytes, expected '+(end-start+1)+', range '+(request.getResponseHeader('Content-Range')??'unavailable')+(sameFile?'':' (path changed)')));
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
