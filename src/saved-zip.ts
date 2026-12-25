export function archiveName(name:string,now=new Date()) {
	const pad=(n:number)=>String(n).padStart(2,'0');
	const day=[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
	const time=[now.getHours(),now.getMinutes(),now.getSeconds()].map(pad).join('-');
	return name+'-Wiki-'+day+'_'+time+'.zip';
}

export function windowsSize(bytes:number,locale?:string) {
	let unit=0;
	while(unit<5&&bytes>=1024**(unit+1)) unit++;
	const value=bytes/1024**unit;
	const decimals=unit===0||value>=100?0:value>=10?1:2;
	const scale=10**decimals;
	const short=(Math.floor(value*scale)/scale).toLocaleString(locale,{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
	return {
		label:short+' '+['bytes','KB','MB','GB','TB','PB'][unit],
		explorer:Math.ceil(bytes/1024).toLocaleString(locale)+' KB',
		properties:bytes.toLocaleString(locale)+' bytes',
	};
}
