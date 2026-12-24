// Retired for offline-only exports. No runtime imports.
// import { get } from 'node:https';
//
// // Only Templater image IDs on the fixed Unsplash photo host, never arbitrary vault URLs.
// export function loadCover(url:string,signal:AbortSignal):Promise<Uint8Array> {
// 	return new Promise((resolve,reject)=>{
// 		const target=new URL(url);
// 		if (target.origin!=='https://images.unsplash.com' || !/^\/photo-[\da-f-]+$/i.test(target.pathname) || target.username || target.password) {
// 			reject(new Error('Invalid cover URL'));
// 			return;
// 		}
// 		const request=get(target,{signal},response=>{
// 			if (response.statusCode!==200 || !response.headers['content-type']?.startsWith('image/jpeg')) {
// 				response.destroy();
// 				reject(new Error('Photo unavailable'));
// 				return;
// 			}
// 			const chunks:Buffer[]=[];
// 			let length=0;
// 			response.on('data',(chunk:Buffer)=>{
// 				length+=chunk.length;
// 				if (length>5*1024*1024) response.destroy(new Error('Cover too large'));
// 				else chunks.push(chunk);
// 			});
// 			response.on('error',reject);
// 			response.on('end',()=>{
// 				const data=Buffer.concat(chunks);
// 				if (data[0]===255 && data[1]===216 && data[2]===255) resolve(data);
// 				else reject(new Error('Not a JPEG'));
// 			});
// 		});
// 		const timer=window.setTimeout(()=>request.destroy(new Error('Photo timed out')),8000);
// 		request.on('close',()=>window.clearTimeout(timer));
// 		request.on('error',reject);
// 	});
// }
