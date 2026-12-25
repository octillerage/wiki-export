// Only accept the desktop vault adapter's local resource URL.
export async function* localStream(resource:string,path:string,size:number,signal:AbortSignal) {
	signal.throwIfAborted();
	const url=new URL(resource);
	if(url.protocol!=='app:'||!url.host||url.username||url.password||url.hash||
		!decodeURIComponent(url.pathname).endsWith('/'+path)) throw new Error('Unexpected local resource path');
	const response=await fetch(url,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
	const length=response.headers.get('content-length');
	if(response.status!==200||!response.body||response.redirected||(length!==null&&Number(length)!==size)) {
		await response.body?.cancel();
		throw new Error('Local file response unavailable or wrong size');
	}
	const reader=response.body.getReader();
	let total=0;
	try {
		while(true) {
			signal.throwIfAborted();
			const chunk=await reader.read();
			if(chunk.done) break;
			total+=chunk.value.length;
			if(total>size) throw new Error('Local file grew during export');
			yield chunk.value;
		}
		if(total!==size) throw new Error('Incomplete local file');
	} finally {
		await reader.cancel().catch(()=>undefined);
		reader.releaseLock();
	}
}
