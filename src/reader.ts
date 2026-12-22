import { graphEdges, mountGraph } from './graph.ts';
import { articleBody, visibleProperties } from './content.ts';
import type { Snapshot } from './markdown.ts';
import { outputPath, relativeHref } from './paths.ts';

type Index = [string[], string[], [string, number[]][]];

export function makeIndex(notes: Snapshot['notes']): Index {
	const postings = new Map<string, number[]>();
	const names: string[] = [];
	const urls: string[] = [];
	for (const [id, note] of notes.entries()) {
		const name = note.path.slice(0, -3);
		names.push(name);
		urls.push(relativeHref('Open Wiki.html', outputPath(note.path)));
		const body = /\.excalidraw\.md$/i.test(note.path) || /^excalidraw-plugin:/m.test(note.markdown)
			? note.markdown.split(/^#+ Drawing\s*$/m)[0]!.split(/^\x60{3}(?:compressed-)?json/m)[0]! : articleBody(note) + ' ' + visibleProperties(note).map(p => p.key + ' ' + p.text).join(' ');
		const counts = new Map<string, number>();
		for (const [text, weight] of [[name, 1], [name.split('/').pop()!, 10], [body, 1]] as const) {
			for (const term of text.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
				counts.set(term, (counts.get(term) ?? 0) + weight);
			}
		}
		for (const [term, count] of counts) {
			const list = postings.get(term) ?? [];
			list.push(id, count);
			postings.set(term, list);
		}
	}
	return [names, urls, [...postings].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)];
}

export function lookup(terms: Index[2], query: string) {
	const words = query.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
	const scores = new Map<number, number>();
	const suggestions: string[] = [];
	for (const [position, word] of words.entries()) {
		let low = 0;
		let high = terms.length;
		while (low < high) {
			const mid = (low + high) >>> 1;
			if (terms[mid]![0] < word) low = mid + 1;
			else high = mid;
		}
		const matches = new Map<number, number>();
		for (let i = low; i < terms.length; i++) {
			const [term, list] = terms[i]!;
			if (!term.startsWith(word)) break;
			if (position === words.length - 1 && suggestions.length < 6) suggestions.push(term);
			for (let j = 0; j < list.length; j += 2) {
				const id = list[j]!;
				if (position && !scores.has(id)) continue;
				const score = list[j + 1]! * (term === word ? 2 : 1);
				matches.set(id, Math.max(matches.get(id) ?? 0, score));
			}
		}
		for (const id of scores.keys()) if (!matches.has(id)) scores.delete(id);
		for (const [id, score] of matches) scores.set(id, score + (scores.get(id) ?? 0));
	}
	return { suggestions, ids: [...scores.keys()].sort((a, b) => scores.get(b)! - scores.get(a)! || a - b) };
}

// Serialized as a classic script. Keep this function independent of plugin globals.
function reader([names, urls, terms]: Index, search: typeof lookup, downloads: [string, string[]][], edges: [number, number][], mount: typeof mountGraph) {
	document.querySelectorAll<HTMLElement>('.pdf-pages').forEach(panel => {
		const page = panel.children[Number(panel.dataset.page) - 1];
		if (page instanceof HTMLElement) panel.scrollTop = page.offsetTop;
	});
	const root = document.querySelector<HTMLAnchorElement>('header a')!.href;
	const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
	const files = new Map(downloads.map(([url, path]) => [new URL(url, root).href, path]));
	document.querySelectorAll<HTMLAnchorElement>('a[download]').forEach(link => {
		const scripts = files.get(link.href);
		if (!scripts || !nonce) return;
		link.addEventListener('click', event => {
			event.preventDefault();
			if (link.ariaBusy === 'true') return;
			link.ariaBusy = 'true';
			const parts: Blob[] = [];
			let index = 0;
			let payload = document.createElement('script') as HTMLScriptElement & { deliver?: (chunks: string[]) => void };
			payload.nonce = nonce;
			payload.src = new URL(scripts[index]!, root).href;
			function cleanup() {
				link.ariaBusy = 'false';
				payload.remove();
			}
			payload.deliver = chunks => {
				const buffers = chunks.map(chunk => {
					const decoded = atob(chunk);
					const bytes = new Uint8Array(decoded.length);
					for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
					return bytes;
				});
				parts.push(new Blob(buffers));
				if (++index < scripts.length) return;
				const save = document.createElement('a');
				save.download = decodeURIComponent(link.pathname.split('/').pop()!);
				const url = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' }));
				save.href = url;
				save.click();
				window.setTimeout(() => URL.revokeObjectURL(url), 60000);
			};
			payload.onload = () => {
				if (index >= scripts.length) cleanup();
				else {
					const next = document.createElement('script') as typeof payload;
					next.nonce = payload.nonce;
					next.src = new URL(scripts[index]!, root).href;
					next.deliver = payload.deliver;
					next.onload = payload.onload;
					next.onerror = payload.onerror;
					payload.replaceWith(next);
					payload = next;
				}
			};
			payload.onerror = () => {
				cleanup();
				link.textContent = 'Open original to save';
				link.removeAttribute('download');
				location.href = link.href;
			};
			document.head.append(payload);
		});
	});
	const panel = document.querySelector('nav')!;
	const input = document.createElement('input');
	input.type = 'search';
	input.placeholder = 'Search this vault';
	input.setAttribute('aria-label', input.placeholder);
	const results = document.createElement('div');
	const status = document.createElement('small');
	status.setAttribute('role', 'status');
	const tree = document.createElement('div');
	const header=document.querySelector('header')!;
	header.append(input);
	const measure=()=>document.documentElement.style.setProperty('--wiki-bar',Math.ceil(header.getBoundingClientRect().height)+'px');
	measure();
	new ResizeObserver(measure).observe(header);
	panel.replaceChildren(status, results, tree);
	function link(id: number, label: string) {
		const a = document.createElement('a');
		a.textContent = label;
		a.href = new URL(urls[id]!, root).href;
		if (a.href === location.href.split('#')[0]) a.setAttribute('aria-current', 'page');
		return a;
	}
	function branch(parent: Element, ids: number[], depth: number) {
		const folders = new Map<string, number[]>();
		const local: number[] = [];
		for (const id of ids) {
			const parts = names[id]!.split('/');
			const part = parts[depth]!;
			if (depth === parts.length - 1) local.push(id);
			else {
				const children = folders.get(part) ?? [];
				children.push(id);
				folders.set(part, children);
			}
		}
		for (const [name, children] of folders) {
			const group = document.createElement('details');
			const title = document.createElement('summary');
			title.textContent = name;
			group.append(title);
			group.addEventListener('toggle', () => {
				if (group.open && group.childElementCount === 1) branch(group, children, depth + 1);
			});
			parent.append(group);
			group.open = children.includes(current);
		}
		if (local.length > 50 && local.includes(current)) {
			local.splice(local.indexOf(current), 1);
			local.unshift(current);
		}
		let shown = 0;
		const more = document.createElement('button');
		function showNotes() {
			more.remove();
			const batch = local.slice(shown, shown + 50);
			for (const id of batch) parent.append(link(id, names[id]!.split('/')[depth]!));
			shown += batch.length;
			if (shown < local.length) {
				more.textContent = 'More notes (' + (local.length - shown) + ')';
				more.onclick = showNotes;
				parent.append(more);
			}
		}
		showNotes();
	}
	const current = urls.findIndex(url => new URL(url, root).href.replace(/%2B/gi, '+') === location.href.split('#')[0]?.replace(/%2B/gi, '+'));
	mount(names, urls, edges, current, root);
	branch(tree, names.map((_, i) => i), 0);
	function update() {
		if (!tree.hidden && input.value.trim()) panel.style.setProperty('--tree-height',panel.getBoundingClientRect().height+'px');
		results.replaceChildren();
		status.textContent = '';
		tree.hidden = Boolean(input.value.trim());
		panel.classList.toggle('quick-results',tree.hidden);
		panel.scrollTop=0;
		if (!tree.hidden) return;
		const { ids, suggestions } = search(terms, input.value);
		status.textContent = ids.length ? ids.length + ' results' : 'No matches';
		for (const term of suggestions) {
			const button = document.createElement('button');
			button.textContent = term;
			button.onclick = () => {
				input.value = input.value.trimEnd().replace(/[\p{L}\p{M}\p{N}]+$/u, term);
				update();
				input.focus({preventScroll:true});
			};
			results.append(button);
		}
		let shown = 0;
		function more() {
			const next = ids.slice(shown, shown + 30);
			for (const id of next) results.append(link(id, names[id]!));
			shown += next.length;
			if (shown < ids.length) {
				const button = document.createElement('button');
				button.textContent = 'More results';
				button.onclick = () => { button.remove(); more(); };
				results.append(button);
			}
		}
		more();
	}
	input.oninput = update;
	input.onfocus=input.onclick=()=>panel.classList.toggle('quick-results',tree.hidden);
	document.addEventListener('pointerdown',event=>{
		if(event.target instanceof Node && event.target!==input && !panel.contains(event.target)) panel.classList.remove('quick-results');
	});
	for (const target of [panel,input]) target.addEventListener('keydown', event => {
		if (event.key === 'Escape') {
			input.value = '';
			input.dispatchEvent(new Event('input'));
			input.focus({preventScroll:true});
		} else if (event.key === 'Enter' && event.target === input) {
			results.querySelector('a')?.click();
		} else if (tree.hidden && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
			event.preventDefault();
			const items = [input, ...Array.from(results.querySelectorAll<HTMLElement>('button,a'))];
			const index = items.indexOf(document.activeElement as HTMLElement);
			items[(index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]?.focus();
		}
	});
}

export function readerScript(notes: Snapshot['notes'], downloads: [string, string[]][] = [], backlinks: Snapshot['backlinks'] = new Map()) {
	const data = JSON.stringify(makeIndex(notes)).replaceAll('<', '\\u003c');
	return '(' + reader.toString() + ')(' + data + ',' + lookup.toString() + ',' + JSON.stringify(downloads) + ',' + JSON.stringify(graphEdges(notes, backlinks)) + ',' + mountGraph.toString() + ');';
}
