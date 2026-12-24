import LZString from 'lz-string';

type Shape = {
	type: string; x: number; y: number; width: number; height: number; angle?: number;
	strokeWidth?: number; strokeColor?: string; backgroundColor?: string; fontSize?: number;
	isDeleted?: boolean; text?: string; points?: number[][]; fileId?: string;
	scale?: number[];
	crop?: {x:number;y:number;width:number;height:number;naturalWidth:number;naturalHeight:number};
};

function color(value: unknown, fallback: string) {
	return typeof value === 'string' && /^(?:#[0-9a-f]{3,8}|transparent|black|white)$/i.test(value) ? value : fallback;
}

function bounded(value: unknown, fallback = 0) {
	return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 1e6 ? value : fallback;
}

function shape(s: Shape, files: Record<string, { dataURL?: string }>) {
	const x = bounded(s.x), y = bounded(s.y), w = bounded(s.width), h = bounded(s.height);
	const stroke = color(s.strokeColor, '#222');
	const fill = color(s.backgroundColor, 'none');
	const width = Math.min(30, Math.max(0.5, bounded(s.strokeWidth, 2)));
	const transform = 'translate(' + x + ' ' + y + ') rotate(' + bounded(s.angle) * 180 / Math.PI + ' ' + w / 2 + ' ' + h / 2 + ')';
	const open = '<g transform="' + transform + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + width + '">';
	let body = '';
	switch (s.type) {
		case 'rectangle':
		case 'frame':
			body = '<rect width="' + w + '" height="' + h + '"/>';
			break;
		case 'ellipse':
			body = '<ellipse cx="' + w / 2 + '" cy="' + h / 2 + '" rx="' + w / 2 + '" ry="' + h / 2 + '"/>';
			break;
		case 'diamond':
			body = '<polygon points="' + [w/2,0,w,h/2,w/2,h,0,h/2].join(' ') + '"/>';
			break;
		case 'image': {
			const data = files[s.fileId ?? '']?.dataURL;
			if (typeof data !== 'string' || !/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(data)) return '';
			const crop=s.crop;
			if (crop && [crop.x,crop.y,crop.width,crop.height,crop.naturalWidth,crop.naturalHeight].every(Number.isFinite)
				&& crop.x>=0 && crop.y>=0 && crop.width>0 && crop.height>0
				&& crop.x+crop.width<=crop.naturalWidth && crop.y+crop.height<=crop.naturalHeight) {
				const box=[crop.x,crop.y,crop.width,crop.height].join(' ');
				body='<svg overflow="hidden" width="'+w+'" height="'+h+'" viewBox="'+box+'" preserveAspectRatio="none">'+
					'<image href="'+data+'" width="'+crop.naturalWidth+'" height="'+crop.naturalHeight+'" preserveAspectRatio="none"/></svg>';
			} else {
				body = '<image href="' + data + '" width="' + w + '" height="' + h + '"/>';
			}
			const flipX=s.scale?.[0]===-1,flipY=s.scale?.[1]===-1;
			if (flipX||flipY) body='<g transform="translate('+(flipX?w:0)+' '+(flipY?h:0)+') scale('+(flipX?-1:1)+' '+(flipY?-1:1)+')">'+body+'</g>';
			break;
		}
		case 'text': {
			const size = Math.max(1, Math.min(500, bounded(s.fontSize, 20)));
			body = String(s.text ?? '').split('\n').map((line, i) =>
				'<text stroke="none" fill="' + stroke + '" font-size="' + size + '" y="' + (i + 0.85) * size * 1.2 + '">' +
				line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</text>').join('');
			break;
		}
		case 'freedraw':
		case 'line':
		case 'arrow': {
			if (!Array.isArray(s.points) || s.points.length < 2) return '';
			const pts = s.points.map(p => [bounded(p[0]), bounded(p[1])] as const);
			body = '<polyline fill="none" points="' + pts.map(p => p.join(',')).join(' ') + '"/>';
			if (s.type === 'arrow') {
				const [a,b] = pts[pts.length - 2]!;
				const [c,d] = pts[pts.length - 1]!;
				body += '<path fill="none" d="M-12,-6 L0,0 L-12,6" transform="translate(' + c + ' ' + d +
					') rotate(' + Math.atan2(d-b, c-a) * 180 / Math.PI + ')"/>';
			}
			break;
		}
		default: return '';
	}
	return open + body + '</g>';
}

function sceneJson(source:string) {
	const text=source.replace(/^\uFEFF/,'');
	const normalized = text.trimStart().startsWith('{') ? text : text.split(/^#{1,3}\s+Drawing\s*$/im).pop()!.replaceAll('\x60\x60\x60', '~~~');
	const block = /~~~(compressed-json|json)[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*~~~/i.exec(normalized);
	let json = block?.[2] ?? normalized;
	if (block?.[1]?.toLowerCase() === 'compressed-json') {
		if (json.length > 8_000_000) return '';
		json = LZString.decompressFromBase64(json.replace(/\s/g, ''));
	}
	if (!json || json.length > 32_000_000) return '';
	return json;
}

// A third-party renderer can resolve remote references before we see its SVG.
// Inspect compressed scenes too. If uncertain, use the local fallback.
export function localScene(source:string) {
	try {
		const json=sceneJson(source);
		if (!json) return false;
		const scene=JSON.parse(json) as Record<string,unknown>;
		// Excalidraw writes the editor website as metadata, not a resource.
		delete scene.source;
		const header=source.trimStart().startsWith('{')?'':source.split(/^#{1,3}\s+Drawing\s*$/im)[0]??'';
		return !/(?:https?:|ftp:|["'\s(]\/\/|@import|url\s*\()/i.test(header+JSON.stringify(scene));
	} catch { return false; }
}

export function drawingSvg(source: string, images:Record<string,{dataURL:string}>={}) {
	try {
		const json=sceneJson(source);
		if (!json) return '';
		const scene = JSON.parse(json) as { elements: Shape[]; files?: Record<string,{dataURL?:string}>; appState?: { viewBackgroundColor?: string } };
		if (!Array.isArray(scene.elements) || scene.elements.length > 10000) return '';
		const files={...scene.files,...images};
		const shapes = scene.elements.filter(s => !s.isDeleted);
		// Freehand lines and connectors may extend left or above their local origin.
		let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
		for (const s of shapes) {
			const x=bounded(s.x),y=bounded(s.y),cx=bounded(s.width)/2,cy=bounded(s.height)/2;
			const angle=bounded(s.angle),cos=Math.cos(angle),sin=Math.sin(angle);
			const include=(px:number,py:number)=>{
				const dx=px-cx,dy=py-cy;
				const a=x+cx+dx*cos-dy*sin,b=y+cy+dx*sin+dy*cos;
				minX=Math.min(minX,a);maxX=Math.max(maxX,a);
				minY=Math.min(minY,b);maxY=Math.max(maxY,b);
			};
			if (Array.isArray(s.points)&&s.points.length) {
				for(const p of s.points) include(bounded(p[0]),bounded(p[1]));
			} else {
				include(0,0);include(cx*2,0);include(0,cy*2);include(cx*2,cy*2);
			}
		}
		const left=minX-20,top=minY-20,width=maxX-minX+40,height=maxY-minY+40;
		let pieces = '';
		for (const item of shapes) {
			pieces += shape(item, files);
			if (pieces.length > 40_000_000) return '';
		}
		if (!pieces) return '';
		const box = [left, top, width, height].join(' ');
		return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '" font-family="sans-serif">' +
			'<rect x="' + left + '" y="' + top + '" width="' + width + '" height="' + height +
			'" fill="' + color(scene.appState?.viewBackgroundColor, '#fff') + '"/>' + pieces + '</svg>';
	} catch {
		return '';
	}
}
