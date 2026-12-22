export function mountViewer() {
	const main=document.querySelector('main');
	if(!main) return;
	for(const button of Array.from(main.querySelectorAll<HTMLButtonElement>('button.copy-path'))){
		const path=button.previousElementSibling;
		if(!path?.matches('code.share-path')) continue;
		button.onclick=()=>{
			const select=()=>{
				const range=document.createRange();
				range.selectNodeContents(path);
				const selection=window.getSelection();
				selection?.removeAllRanges();
				selection?.addRange(range);
				button.textContent='Selected — press Ctrl+C';
			};
			if(!navigator.clipboard) {select();return;}
			void navigator.clipboard.writeText(path.textContent??'').then(()=>{button.textContent='Copied';},select);
		};
	}
	const dialog=document.createElement('dialog');
	dialog.className='wiki-viewer';
	dialog.setAttribute('aria-label','Image viewer');
	const tools=document.createElement('div');
	const title=document.createElement('strong');
	const level=document.createElement('span');
	const stage=document.createElement('div');
	const picture=document.createElement('img');
	stage.append(picture);
	dialog.append(tools,stage);
	document.body.append(dialog);
	let zoom=1,x=0,y=0;
	const touches=new Map<number,{x:number;y:number}>();
	function render() {
		x=Math.max(-stage.clientWidth*zoom/2,Math.min(stage.clientWidth*zoom/2,x));
		y=Math.max(-stage.clientHeight*zoom/2,Math.min(stage.clientHeight*zoom/2,y));
		picture.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+zoom+')');
		level.textContent=Math.round(zoom*100)+'%';
	}
	function fit() {zoom=1;x=y=0;render();}
	function scale(factor:number,px=0,py=0) {
		const next=Math.max(.25,Math.min(64,zoom*factor));
		x=px+(x-px)*next/zoom;
		y=py+(y-py)*next/zoom;
		zoom=next;
		render();
	}
	function action(text:string,label:string,run:()=>void) {
		const button=document.createElement('button');
		button.textContent=text;
		button.title=label;
		button.setAttribute('aria-label',label);
		button.onclick=run;
		tools.append(button);
	}
	action('Close','Close viewer',()=>dialog.close());
	action('−','Zoom out',()=>scale(1/1.4));
	tools.append(level);
	action('+','Zoom in',()=>scale(1.4));
	action('Fit','Fit image',fit);
	tools.append(title);
	dialog.onclose=()=>{touches.clear();picture.removeAttribute('src');};
	picture.onerror=()=>{if(dialog.open) title.textContent='Preview unavailable. Try downloading the original.';};
	function openImage(src:string,name:string) {
		title.textContent=name;
		picture.alt=name;
		picture.src=src;
		dialog.showModal();
		fit();
	}
	stage.onwheel=e=>{
		e.preventDefault();
		const box=stage.getBoundingClientRect();
		scale(Math.exp(-Math.sign(e.deltaY)*.2),e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2);
	};
	stage.onpointerdown=e=>{
		if(e.button!==0 || touches.size>=2) return;
		stage.setPointerCapture(e.pointerId);
		touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
	};
	stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{touches.delete(e.pointerId);};
	stage.onpointermove=e=>{
		const last=touches.get(e.pointerId);
		if(!last) return;
		const other=[...touches.values()].find(p=>p!==last);
		const dx=e.clientX-last.x,dy=e.clientY-last.y;
		if(other){
			const box=stage.getBoundingClientRect();
			const before=Math.hypot(other.x-last.x,other.y-last.y);
			if(before>1) scale(Math.hypot(other.x-e.clientX,other.y-e.clientY)/before,(other.x+last.x-box.width)/2-box.left,(other.y+last.y-box.height)/2-box.top);
		}
		x+=dx/touches.size;y+=dy/touches.size;
		last.x=e.clientX;last.y=e.clientY;
		render();
	};
	dialog.onkeydown=e=>{
		if(e.key==='+'||e.key==='=') scale(1.4);
		else if(e.key==='-') scale(1/1.4);
		else if(e.key==='0') fit();
		else if(e.key==='ArrowLeft') x+=60;
		else if(e.key==='ArrowRight') x-=60;
		else if(e.key==='ArrowUp') y+=60;
		else if(e.key==='ArrowDown') y-=60;
		else return;
		e.preventDefault();render();
	};
	for(const img of Array.from(main.querySelectorAll('img'))){
		if(img.closest('a,button')) continue;
		img.tabIndex=0;
		img.setAttribute('role','button');
		img.title='Open image · Scroll to zoom, drag to pan';
		img.onclick=()=>openImage(img.currentSrc||img.src,img.alt||'Image');
		img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click();}};
	}
	for(const a of Array.from(main.querySelectorAll<HTMLAnchorElement>('a[data-view-image]'))){
		a.onclick=e=>{
			if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return;
			e.preventDefault();
			openImage(a.href,a.textContent||'Image');
		};
	}
	const nav=document.querySelector('.layout > nav');
	const home=document.querySelector<HTMLAnchorElement>('header a');
	if(nav&&home){
		const files=document.createElement('a');
		files.href=new URL('Files.html',home.href).href;
		files.textContent='Browse files';
		nav.prepend(files);
	}
}
export const viewerStyle = `
main img[role=button]{cursor:zoom-in}
dialog.wiki-viewer {padding:0;border:0;max-width:none;max-height:none;width:100vw;height:100dvh;background:#101116;color:#f5f6fa;overflow:hidden}
dialog.wiki-viewer[open]{display:flex;flex-direction:column}
.wiki-viewer>div:first-child{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#20212a;flex-wrap:wrap}
.wiki-viewer strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 15px system-ui;color:inherit}
.wiki-viewer button{color:inherit;background:#303240;border:1px solid #606274;border-radius:7px;font:15px system-ui;padding:7px 13px;cursor:pointer}
.wiki-viewer button:hover{background:#494c66}
.wiki-viewer span{min-width:4em;text-align:center;font:14px system-ui}
.wiki-viewer>div:last-child{overflow:hidden;flex:1;touch-action:none;cursor:grab;user-select:none}
.wiki-viewer>div:last-child:active{cursor:grabbing}
.wiki-viewer img{display:block;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;pointer-events:none;margin:0}
@media(max-width:520px){.wiki-viewer strong{flex-basis:100%}}
`;
