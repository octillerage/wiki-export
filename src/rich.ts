import { diagramSources, escapeHtml, type RichContent, type Snapshot } from './markdown.ts';

type PrismToken = string | { type: string; content: PrismToken | PrismToken[] };
export type Prism = { languages: Record<string, object>; tokenize: (code: string, grammar: object) => PrismToken[] };
export type Mermaid = {
	mermaidAPI: { getConfig: () => { securityLevel: string } };
	render: (id: string, code: string) => Promise<{ svg: string }>;
};

export function highlight(prism: Prism, source: string, language: string) {
	if (!/^(ts|typescript|js|javascript|python|py|css|json|bash|sql|java|c|cpp|csharp|rust|go|powershell|yaml|markup|html)$/i.test(language)) return '';
	const grammar = prism.languages[language.toLowerCase()];
	if (!grammar) return '';
	function span(part: PrismToken | PrismToken[]): string {
		if (typeof part === 'string') return escapeHtml(part);
		if (Array.isArray(part)) return part.map(span).join('');
		return '<span class="token ' + escapeHtml(part.type) + '">' + span(part.content) + '</span>';
	}
	try {
		return span(prism.tokenize(source, grammar));
	} catch {
		return '';
	}
}

export function safeDiagram(code: string) {
	return code.length <= 8000 && code.split('\n').length <= 120 &&
		/^\s*(?:graph\s|flowchart\s|sequenceDiagram\b|classDiagram\b|stateDiagram-v2\b|erDiagram\b|pie\b)/.test(code) &&
		!/[<%&@\\]|(?:click|href|linkStyle|classDef|style|callback|url|javascript|data|file|https?)\b|:\/\//i.test(code);
}

// Rebuild a passive subset. Neither host CSS nor interactive SVG nodes enter the wiki.
function passiveSvg(source: string) {
	const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
	if (svg.localName !== 'svg' || !svg.hasAttribute('viewBox')) return '';
	const tags = new Set('svg g path line polyline polygon rect circle ellipse text tspan marker defs'.split(' '));
	const allowed = new Set('id class viewBox transform d x y x1 y1 x2 y2 dx dy width height rx ry points cx cy r refX refY orient markerWidth markerHeight markerUnits marker-end marker-start text-anchor'.split(' '));
	const labels=Array.from(svg.querySelectorAll('foreignObject'));
	const prototype=labels.length ? new DOMParser().parseFromString('<text xmlns="http://www.w3.org/2000/svg" y="16"/>','image/svg+xml').documentElement : null;
	if (prototype) for (const el of labels) {
		const text=svg.ownerDocument.importNode(prototype,false);
		text.textContent = el.textContent;
		el.replaceWith(text);
	}
	for (const el of [svg, ...Array.from(svg.querySelectorAll('*'))]) {
		if (!tags.has(el.localName) || el.namespaceURI !== 'http://www.w3.org/2000/svg') {
			el.remove();
			continue;
		}
		for (const attr of Array.from(el.attributes)) {
			if (!allowed.has(attr.name) || (attr.name.startsWith('marker-') && !/^url\(#[\w-]+\)$/.test(attr.value))) {
				el.removeAttribute(attr.name);
			}
		}
	}
	if (!svg.querySelector('path,rect,circle,polygon')) return '';
	svg.setAttribute('role', 'img');
	svg.setAttribute('aria-label', 'Mermaid diagram');
	return svg.outerHTML;
}

export async function prepareRich(notes: Snapshot['notes'], signal: AbortSignal, prism?: Prism, engine?: Mermaid) {
	const rich: RichContent = { diagrams: new Map() };
	if (prism) rich.highlight = (source, language) => highlight(prism, source, language);
	if (!engine || engine.mermaidAPI.getConfig().securityLevel !== 'strict') return rich;
	for (const note of notes) {
		for (const source of diagramSources(note.markdown)) {
			signal.throwIfAborted();
			if (!safeDiagram(source) || rich.diagrams.has(source)) continue;
			const id = 'wiki' + crypto.randomUUID().replaceAll('-', '');
			try {
				const { svg } = await engine.render(id, source);
				rich.diagrams.set(source, passiveSvg(svg));
			} catch {
				document.getElementById('d' + id)?.remove();
				rich.diagrams.set(source, '');
			}
		}
	}
	return rich;
}
