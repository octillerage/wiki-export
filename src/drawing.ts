import LZString from 'lz-string';

type Shape = {
	type: string; x: number; y: number; width: number; height: number; angle?: number;
	strokeWidth?: number; strokeColor?: string; backgroundColor?: string; fontSize?: number;
	isDeleted?: boolean; text?: string; points?: number[][]; fileId?: string;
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
			body = '<image href="' + data + '" width="' + w + '" height="' + h + '"/>';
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

export function drawingSvg(source: string) {
	try {
		const block = /~~~(compressed-json|json)\s*\n([\s\S]*?)\n~~~/i.exec(source.replaceAll('\x60\x60\x60', '~~~'));
		let json = block?.[2] ?? source;
		if (block?.[1] === 'compressed-json') {
			if (json.length > 2_000_000) return '';
			json = LZString.decompressFromBase64(json.replace(/\s/g, ''));
		}
		if (!json || json.length > 32_000_000) return '';
		const scene = JSON.parse(json) as { elements: Shape[]; files?: Record<string,{dataURL?:string}>; appState?: { viewBackgroundColor?: string } };
		if (!Array.isArray(scene.elements) || scene.elements.length > 10000) return '';
		const shapes = scene.elements.filter(s => !s.isDeleted);
		const left = Math.min(...shapes.map(s => bounded(s.x))) - 20;
		const top = Math.min(...shapes.map(s => bounded(s.y))) - 20;
		const width = Math.max(...shapes.map(s => bounded(s.x) + bounded(s.width))) - left + 20;
		const height = Math.max(...shapes.map(s => bounded(s.y) + bounded(s.height))) - top + 20;
		let pieces = '';
		for (const item of shapes) {
			pieces += shape(item, scene.files ?? {});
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
