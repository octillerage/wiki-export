export function archiveName(name:string,now=new Date()) {
	const pad=(n:number)=>String(n).padStart(2,'0');
	const day=[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
	const time=[now.getHours(),now.getMinutes(),now.getSeconds()].map(pad).join('-');
	return name+'-Wiki-'+day+'_'+time+'.zip';
}

// Compare the end of this exact export, including its ZIP64 records if present.
export async function checkSavedZip(file:File,original:Blob) {
	if(!/\.zip$/i.test(file.name)) return 'Select the saved .zip file after the download finishes.';
	if(file.size<original.size) return 'File is smaller than expected. Wait for the download to finish and check again.';
	if(file.size!==original.size||file.size<22) return 'Size mismatch. Choose the ZIP from this export.';
	const start=Math.max(0,file.size-65536);
	const [a,b]=await Promise.all([file,original].map(async blob=>new Uint8Array(await blob.slice(start).arrayBuffer())));
	if(!a||!b||a.length!==file.size-start||a.length!==b.length||
		new DataView(a.buffer,a.byteOffset,a.length).getUint32(a.length-22,true)!==0x06054b50||
		!a.every((byte,i)=>byte===b[i])) return 'ZIP ending does not match. Wait or select the correct download.';
	return '';
}
