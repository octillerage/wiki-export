import type { App } from 'obsidian';

type DrawingAPI = {
	createSVG: (path:string,embedFonts:boolean)=>Promise<SVGSVGElement>;
	destroy?:()=>void;
};
type Factory = {getAPI?:()=>DrawingAPI};
type Host = {plugins?:{plugins?:Record<string,{ea?:Factory}>}};

// Serialize an inert, local SVG. Never inject the plugin's DOM into an article.
export function cleanDrawing(root:SVGSVGElement,depth=0):string {
	if(root?.localName!=='svg'||!root.hasAttribute('viewBox')) return '';
	const svg=root.cloneNode(true) as SVGSVGElement;
	const allowed=new Set('svg g defs symbol use path polyline polygon rect line circle ellipse text tspan textPath image clipPath mask marker linearGradient radialGradient stop pattern filter feColorMatrix feGaussianBlur feOffset feBlend feComposite feFlood feMerge feMergeNode title desc style'.split(' '));
	for(const link of Array.from(svg.querySelectorAll('a'))) link.replaceWith(...Array.from(link.childNodes));
	for(const el of [svg,...Array.from(svg.querySelectorAll('*'))]){
		if(el.namespaceURI!=='http://www.w3.org/2000/svg'||!allowed.has(el.localName)){
			el.remove();
			continue;
		}
		if(el.localName==='style'){
			// Retain embedded typefaces but discard external style rules and imports.
			const fonts=(el.textContent??'').match(/@font-face\s*\{[^{}]*\}/gi)??[];
			el.textContent=fonts.filter(rule=>{
				const rest=rule.replace(/url\(\s*["']?data:(?:font\/[\w-]+|application\/(?:font-woff2?|octet-stream));base64,[a-zA-Z0-9+/=]+["']?\s*\)/gi,'');
				return !/url|@import|\\|\/\*|image-set|expression/i.test(rest);
			}).join('\n');
		}
		for(const attr of Array.from(el.attributes)){
			const key=attr.localName.toLowerCase(),value=attr.value.trim();
			if(key==='href'){
				if(/^#[\w:.-]+$/.test(value)) continue;
				if(el.localName==='image'&&/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/]+=*$/i.test(value)) continue;
				if (depth<3 && el.localName==='image' && /^data:image\/svg\+xml;base64,/i.test(value)) {
					const text=new TextDecoder().decode(Uint8Array.from(atob(value.slice(value.indexOf(',')+1)),c=>c.charCodeAt(0)));
					if (!/<!DOCTYPE/i.test(text)) {
						const child=new DOMParser().parseFromString(text,'image/svg+xml').querySelector('svg');
						const nested=child && cleanDrawing(child,depth+1);
						if (nested) {
							attr.value='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(nested);
							continue;
						}
					}
				}
				el.removeAttributeNode(attr);
			}else if(key.startsWith('on')||key==='base'||key==='src'||key.startsWith('data-')||
				/url\s*\(|@import|expression\s*\(|image-set|\\|\/\*/i.test(value.replace(/url\(#[\w:.-]+\)/g,''))){
				el.removeAttributeNode(attr);
			}
		}
	}
	for(const node of Array.from(svg.querySelectorAll('image,use'))) {
		if(!node.hasAttribute('href') && !node.hasAttributeNS('http://www.w3.org/1999/xlink','href')) node.remove();
	}
	if(!svg.querySelector('path,polyline,polygon,line,circle,ellipse,text,image,use,rect')) return '';
	const result=new XMLSerializer().serializeToString(svg);
	return result.length<=64_000_000?result:'';
}

export function nativeExporter(app:App) {
	const plugin=(app as unknown as Host).plugins?.plugins?.['obsidian-excalidraw-plugin'];
	const factory=plugin?.ea??(window as Window & {ExcalidrawAutomate?:Factory}).ExcalidrawAutomate;
	if(!factory?.getAPI) return;
	return async (path:string)=>{
		const api=factory.getAPI!();
		try {
			return cleanDrawing(await api.createSVG(path,true));
		} finally {
			api.destroy?.();
		}
	};
}
