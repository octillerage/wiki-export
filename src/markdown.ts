import type { VaultProfile } from './profile-data.ts';
import { articleBody, visibleProperties } from './content.ts';
import type { ExportInfo } from './home.ts';
import type { PageImage } from './page-images.ts';
import katex from 'katex';
import type Token from 'markdown-it/lib/token.mjs';
import MarkdownIt from 'markdown-it';
import { outputPath, relativeHref } from './paths.ts';
import type { snapshotVault } from './plan.ts';

export type Snapshot = Awaited<ReturnType<typeof snapshotVault>>;
type Note = Snapshot['notes'][number];
const md = new MarkdownIt({ html: false, linkify: false });
// Skip comments during inline parsing only. Literal code and escaped examples stay visible.
md.inline.ruler.before('html_inline','comment',(state)=>{
	if (!state.src.startsWith('<!--',state.pos)) return false;
	const end=state.src.indexOf('-->',state.pos+4);
	if (end<0 || end+3>state.posMax) return false;
	state.pos=end+3;
	return true;
});
md.renderer.rules.table_open = (tokens,index) => '<div class="note-table" tabindex="0" role="region" aria-label="Table ' + tokens[index]!.attrGet('data-number') + '"><table>';
md.renderer.rules.table_close = () => '</table></div>';
export const escapeHtml = (value: string) => md.utils.escapeHtml(value).replaceAll("'", '&#39;');

// Parse embeds, including reference-style images and leading covers, before
// articleBody strips template syntax. Never resolve or request an address.
export function onlineMedia(notes:Snapshot['notes']) {
	const files=new Map<string,Set<string>>();
	for (const note of notes) {
		function record(raw:string) {
			if (!/^(?:https?:)?\/\//i.test(raw)) return;
			try {
				const url=new URL(raw.startsWith('//')?'https:'+raw:raw);
				const label=url.host+url.pathname;
				const owners=files.get(label)??new Set<string>();
				owners.add(note.path);
				files.set(label,owners);
			} catch { /* Ignore malformed embeds. */ }
		}
		if (!note.markdown.includes('//')) continue;
		for (const block of md.parse(note.markdown,{})) {
			for (const token of block.children??[]) {
				if (token.type==='image') record(token.attrGet('src')??'');
				if (token.type==='text') {
					for (const hit of token.content.matchAll(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]|<(?:img|video|audio|source|iframe)\b[^>]*?\bsrc\s*=\s*["']?([^\s"'>]+)/gi)) record(hit[1]??hit[2]??'');
				}
			}
		}
	}
	return Array.from(files,([url,owners])=>({url,owners:[...owners]}));
}

export type RichContent = {
	info?: ExportInfo;
	profile?: VaultProfile;
	backlinks?: Snapshot['backlinks'];
	diagrams: Map<string, string>;
	drawings?: Map<string, string>;
	renderDrawing?: (path:string)=>Promise<string>;
	drawingWarnings?: string[];
	onlineMedia?: {url:string;owners:string[]}[];
	pdf?: (file: string, signal: AbortSignal, page?: number) => AsyncIterable<PageImage>;
	pages?: Map<string, PdfPage[]>;
	highlight?: (source: string, language: string) => string;
};

export function diagramSources(markdown: string) {
	if (!markdown.includes('mermaid')) return [];
	return md.parse(markdown, {}).filter(t => t.type === 'fence' && t.info.trim() === 'mermaid').map(t => t.content);
}

md.inline.ruler.before('escape', 'equation', (state, silent) => {
	const start = state.pos;
	if (state.src[start] !== '$') return false;
	const displayMode = state.src[start + 1] === '$';
	const delimiter = displayMode ? '$$' : '$';
	const offset = start + delimiter.length;
	if (!displayMode && /\s/.test(state.src[offset] ?? '')) return false;
	let end = state.src.indexOf(delimiter, offset);
	while (end >= 0 && state.src[end - 1] === '\\') end = state.src.indexOf(delimiter, end + 1);
	if (end <= offset || end >= state.posMax || end - offset > 4096) return false;
	if (!displayMode && (/\s/.test(state.src[end - 1]!) || /\d/.test(state.src[end + 1] ?? ''))) return false;
	const expression = state.src.slice(offset, end);
	if (!silent) {
		const token = state.push('html_inline', '', 0);
		token.content = escapeHtml(state.src.slice(start, end + delimiter.length));
		try {
			const result = katex.renderToString(expression, {
				displayMode, output: 'mathml', trust: false, strict: 'error', maxSize: 20, maxExpand: 250,
			});
			if (!/<(?:a|img|script|style|iframe)\b|\s(?:href|src|on\w+)=/i.test(result)) token.content = result;
		} catch {
			// Keep invalid TeX readable.
		}
	}
	state.pos = end + delimiter.length;
	return true;
});

function decorate(block: Token, parent?: Token) {
	const first = block.children?.[0];
	if (first?.type !== 'text') return;
	if (parent?.type === 'list_item_open') {
		const task = /^\[([ xX])\]\s+/.exec(first.content);
		if (task) {
			parent.attrJoin('class', 'task-list-item');
			const checked = task[1] === ' ' ? '' : ' checked';
			first.type = 'html_inline';
			first.content = '<input type="checkbox" disabled' + checked + '> ' + tagged(first.content.slice(task[0].length));
		}
	}
	if (parent?.type === 'blockquote_open') {
		const callout = /^\[!([\w-]+)\][+-]?\s*/.exec(first.content);
		if (callout) {
			parent.attrSet('class', 'callout');
			parent.attrSet('data-callout', callout[1]!.toLowerCase());
			const label = first.content.slice(callout[0].length) || callout[1]!;
			first.type = 'html_inline';
			first.content = '<strong class="callout-title">' + escapeHtml(label) + '</strong>';
		}
	}
}

function tagged(text: string) {
	return escapeHtml(text).replace(/(^|\s)(#(?!\d+(?=\s|$))[\p{L}\p{N}_/-]+)/gu, '$1<span class="tag">$2</span>');
}

function linkedTable(query: string, note: Note, from: string, rich: RichContent, notes?: Map<string, Note>) {
	const match = /^TABLE dateformat\(\s*file\.cday\s*,\s*"yyyy-MM-dd"\s*\) AS Created,\s*dateformat\(\s*file\.mday\s*,\s*"yyyy-MM-dd"\s*\) AS Modified FROM \[\[([^\]\r\n]+)\]\] SORT file\.cday (ASC|DESC)$/i.exec(query.trim().replace(/\s+/g, ' '));
	if (!match || !notes || !rich.backlinks) return '';
	const target = match[1]!.replace(/\.md$/i, '').toLowerCase();
	const full = note.path.slice(0, -3).toLowerCase();
	if (target !== full && target !== full.split('/').pop()) return '';
	const rows: Note[] = [];
	for (const path of rich.backlinks.get(note.path) ?? []) {
		const linked = notes.get(path);
		if (linked) rows.push(linked);
	}
	const day = (ms?: number) => {
		if (ms === undefined) return '—';
		const date = new Date(ms);
		const pad = (n: number) => String(n).padStart(2, '0');
		return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
	};
	const direction = match[2]!.toLowerCase() === 'desc' ? -1 : 1;
	rows.sort((a, b) => direction * day(a.created).localeCompare(day(b.created)) || a.path.localeCompare(b.path));
	const html = rows.map(item => {
		const href = relativeHref(from, outputPath(item.path));
		const name = item.path.slice(item.path.lastIndexOf('/') + 1, -3);
		return '<tr><td><a href="' + escapeHtml(href) + '">' + escapeHtml(name) + '</a></td><td>' +
			day(item.created) + '</td><td>' + day(item.modified) + '</td></tr>';
	}).join('');
	return '<table class="linked-notes"><thead><tr><th>File</th><th>Created</th><th>Modified</th></tr></thead><tbody>' +
		html + '</tbody></table>\n';
}

function renderFence(block: Token, rich: RichContent, note: Note, from: string, notes?: Map<string, Note>) {
	if (block.info.trim() === 'dataview') {
		const html = linkedTable(block.content, note, from, rich, notes);
		if (html) {
			block.type = 'html_block';
			block.content = html;
		}
		return;
	}
	const lang = block.info.trim().split(/\s+/)[0] ?? '';
	const diagram = lang === 'mermaid' ? rich.diagrams.get(block.content) : undefined;
	if (diagram) {
		block.type = 'html_block';
		block.content = '<figure class="mermaid">' + diagram + '</figure>\n';
	} else if (rich.highlight && /^[a-z0-9-]{1,32}$/i.test(lang) && block.content.length < 30000) {
		const html = rich.highlight(block.content, lang);
		if (html) {
			block.type = 'html_block';
			block.content = '<pre><code class="language-' + lang + '">' + html + '</code></pre>\n';
		}
	}
}

// Accept only paired legacy color tags. Keep all other raw HTML disabled.
md.inline.ruler.before('html_inline','font_color',(state,silent)=>{
	if (state.src[state.pos]!=='<') return false;
	const match=/^<font\s+color\s*=\s*(["']?)([a-z]{1,24}|#[a-f0-9]{3}(?:[a-f0-9]{3})?)\1\s*>([^<>]*)<\/font\s*>/i.exec(state.src.slice(state.pos,state.posMax));
	if (!match) return false;
	if (!silent) {
		state.push('font_open','font',1).attrSet('color',match[2]!);
		state.push('text','',0).content=match[3]!;
		state.push('font_close','font',-1);
	}
	state.pos+=match[0].length;
	return true;
});

function linkedText(text:string) {
	if (/<[^>]*$|<[^>]+>/.test(text)) return tagged(text);
	let start=0;
	let html='';
	for (const match of md.linkify.match(text)??[]) {
		if (!/^https?:\/\//i.test(match.raw)) continue;
		const href=webUrl(match.raw);
		if (!href) continue;
		html+=tagged(text.slice(start,match.index))+'<a href="'+escapeHtml(href)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(match.raw)+'</a>';
		start=match.lastIndex;
	}
	return html+tagged(text.slice(start));
}

md.inline.ruler.before('link', 'wikilink', (state, silent) => {
	const start = state.pos;
	const embed = state.src.startsWith('![[', start);
	if (!embed && !state.src.startsWith('[[', start)) return false;
	const body = start + (embed ? 3 : 2);
	const end = state.src.indexOf(']]', body);
	if (end < 0 || end + 2 > state.posMax) return false;
	const raw = state.src.slice(body, end);
	if (raw.includes('\n') || raw.includes('[')) return false;
	if (!silent) {
		const bar = raw.indexOf('|');
		const link = (bar < 0 ? raw : raw.slice(0, bar)).trim();
		const label = bar < 0 ? link : raw.slice(bar + 1).trim();
		if (embed) {
			const image = state.push('image', 'img', 0);
			image.attrSet('src', link);
			image.content = label;
		} else {
			state.push('link_open', 'a', 1).attrSet('href', link);
			state.push('text', '', 0).content = label;
			state.push('link_close', 'a', -1);
		}
	}
	state.pos = end + 2;
	return true;
});

type PdfPage = {path: string; width: number; height: number};

export function pdfPages(pages: PdfPage[], from: string, start = 1) {
	const images = pages.map((page, index) =>
	'<img loading="lazy" width="' + page.width + '" height="' + page.height +
	'" src="' + escapeHtml(relativeHref(from, page.path)) + '" alt="Page ' + (index + 1) + '">').join('');
	return (images ? '<span class="pdf-pages" tabindex="0" role="region" aria-label="PDF pages" data-page="' + start + '">' + images + '</span>' : '');
}

export function headingId(text: string): string {
	return 'section-' + text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '-');
}

function decode(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

function webUrl(text:string) {
	if (!/^https?:\/\//i.test(text)) return;
	try {
		const url=new URL(text);
		return !url.username && !url.password && url.hostname ? url.href : undefined;
	} catch { return; }
}

function properties(note: Note) {
	const rows = visibleProperties(note).map(({ key, text }) => {
		const href=webUrl(text);
		const value=href?'<a href="'+escapeHtml(href)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(text)+'</a>':escapeHtml(text);
		return '<dt>' + escapeHtml(key) + '</dt><dd>' + value + '</dd>';
	});
	if (!rows.length) return '';
	return '<details class="properties"><summary>Properties</summary><dl>' + rows.join('') + '</dl></details>';
}

export function renderArticle(note: Note, outputs: Snapshot['outputs'], rich?: RichContent, notes?: Map<string, Note>, host?: string): string {
	const from = host ?? outputPath(note.path);
	const targets = new Map(note.references.map(ref => [ref.link, ref.target]));
	function destination(raw: string) {
		const link = targets.has(raw) ? raw : decode(raw);
		const target = link.startsWith('#') ? note.path : targets.get(link);
		const to = target && outputs.get(target);
		if (!to || !target || to !== outputPath(target)) return null;
		const asset = to.startsWith('assets/');
		const hash = link.indexOf('#');
		const page = /#page=(\d+)/i.exec(link)?.[1];
		const fragment = asset && /\.pdf$/i.test(target) && page ? '#page=' + page : !asset && hash >= 0 ? '#' + encodeURIComponent(headingId(link.slice(hash + 1))) : '';
		return { href: relativeHref(from, to) + fragment, asset, target };
	}

	const env = {};
	const tokens = md.parse(articleBody(note), env);
	for (let i=tokens.length-3;i>=0;i--) {
		if (tokens[i]?.type==='paragraph_open' && tokens[i+1]?.children?.length===0 && tokens[i+2]?.type==='paragraph_close') tokens.splice(i,3);
	}
	let tableNumber=0;
	for (const token of tokens) {
		if (token.type==='table_open') token.attrSet('data-number',String(++tableNumber));
	}
	const used = new Set<string>();
	const first = tokens[0];
	const title = note.path.slice(note.path.lastIndexOf('/') + 1, -3);
	if (first?.tag === 'h1' && tokens[1]?.content === title) {
		tokens.splice(0, 3);
	}
	used.add(headingId(title));
	for (const [i, block] of tokens.entries()) {
		if (block.type === 'heading_open') {
			const base = headingId(tokens[i + 1]?.content ?? '');
			let id = base;
			for (let n = 2; used.has(id); n++) id = base + '-' + n;
			used.add(id);
			if (!host || host === 'Open Wiki.html') block.attrSet('id', id);
		}
		if (rich && block.type === 'fence') renderFence(block, rich, note, from, notes);
		if (block.type === 'inline' && tokens[i - 1]?.type === 'paragraph_open') {
			const path=block.content.trim();
			// Use Markdown source so the leading pair of backslashes survives escaping.
			if (/^\\\\[\w-]+(?:\.[\w-]+)*\\[^\\/:*?"<>|\r\n]+(?:\\[^\\/:*?"<>|\r\n]+)*\\?$/.test(path)
				&& !path.split('\\').some(part=>part==='.' || part==='..')) {
				block.type='html_inline';
				block.content='<code class="share-path">'+escapeHtml(path)+'</code> <button type="button" class="copy-path">Copy path</button>';
				continue;
			}
			decorate(block, tokens[i - 2]);
		}
		let linked = false;
		let unavailable=false;
		for (const token of block.children ?? []) {
			if (token.type === 'link_open') linked = true;
			if (token.type === 'link_close') {
				if (unavailable) token.tag='span';
				unavailable=false;
				linked=false;
			}
			if (!linked && token.type === 'text' && /#|https?:\/\//i.test(token.content)) {
				token.type = 'html_inline';
				token.content = linkedText(token.content);
			}
			const image = token.type === 'image';
			if (!image && token.type !== 'link_open') continue;
			const raw = token.attrGet(image ? 'src' : 'href') ?? '';
			const dest = destination(raw);
			token.attrs = null;
			if (image) {
				const label = escapeHtml(token.content || raw);
				token.type = 'html_inline';
				if (!dest) {
					token.content = '<span class="missing">' + label + '</span>';
				} else if (rich?.drawings?.has(dest.target)) {
					const src = relativeHref(from, rich.drawings.get(dest.target)!);
					token.content = '<img class="drawing" src="' + escapeHtml(src) + '" alt="' + label + '">';
				} else if (dest.asset && /\.(mp4|webm|mov|m4v|ogv)$/i.test(dest.target)) {
					const href=escapeHtml(dest.href);
					const filename=escapeHtml(dest.target.split('/').pop()!);
					token.content=(linked?'':'<span class="media-links"><a target="_blank" rel="noopener noreferrer" href="'+href+'">Open video · '+filename+'</a><a download href="'+href+'">Download video</a></span>')+
						'<video class="note-video" controls playsinline preload="metadata" aria-label="'+label+'" src="'+href+'"></video>';
				} else if (dest.asset && /\.pdf$/i.test(dest.target)) {
					const pages = rich?.pages?.get(dest.target) ?? [];
					const start = Number(/#page=(\d+)/i.exec(dest.href)?.[1] ?? 1);
					token.content = '<span class="media-links"><a target="_blank" rel="noopener noreferrer" class="pdf" href="' + escapeHtml(dest.href) + '">Open PDF · ' + label + '</a>' +
						'<a download href="' + escapeHtml(relativeHref(from, outputPath(dest.target))) + '">Download PDF</a></span>' +
						pdfPages(pages, from, start);
				} else if (!dest.asset && notes?.has(dest.target) && dest.target !== note.path && !raw.includes('#')) {
					const embedded = notes.get(dest.target)!;
					const alone = block.children?.length === 1 && tokens[i - 1]?.type === 'paragraph_open';
					if (alone && embedded.markdown.length <= 16000 && !/\.excalidraw\.md$/i.test(dest.target)) {
						const before = tokens[i - 1]!;
						const after = tokens[i + 1]!;
						before.tag = after.tag = 'div';
						before.attrSet('class', 'note-embed');
						token.content = '<a href="' + escapeHtml(dest.href) + '">' + label + '</a>' +
							renderArticle(embedded, outputs, rich, undefined, from);
					} else {
						token.content = '<a href="' + escapeHtml(dest.href) + '">' + label + '</a>';
					}
				} else if (dest.asset && /\.(?:png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(dest.target)) {
					token.content = '<img src="' + escapeHtml(dest.href) + '" alt="' + label + '">' +
						(linked ? '' : '<a class="image-download" download href="' + escapeHtml(dest.href) + '">Download image</a>');
				} else {
					token.content = '<a href="' + escapeHtml(dest.href) + '"' + (dest.asset ? ' download' : '') + '>' + label + '</a>';
				}
			} else if (dest) {
				token.attrSet('href', dest.href);
				const drawing=rich?.drawings?.get(dest.target);
				if (drawing) token.attrSet('href',relativeHref(from,drawing));
				if (drawing || (dest.asset && /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(dest.target))) token.attrSet('data-view-image','');
				else if (dest.asset && /\.pdf$/i.test(dest.target)) { token.attrSet('target','_blank'); token.attrSet('rel','noopener noreferrer'); }
				else if (dest.asset) token.attrSet('download', '');
			} else {
				const external = webUrl(raw);
				if (external) {
					token.attrSet('href',external);
					token.attrSet('target','_blank');
					token.attrSet('rel','noopener noreferrer');
				} else {
					token.tag='span';
					unavailable=true;
				}
			}
		}
	}
	return (host && host !== 'Open Wiki.html' ? '' : properties(note)) + md.renderer.render(tokens, md.options, env);
}
