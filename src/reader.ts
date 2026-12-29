import { templateScript, type Part } from './templates.ts';
import { graphEdges, mountGraph } from './graph.ts';
import { articleBody, visibleProperties } from './content.ts';
import type { Snapshot } from './markdown.ts';
import { attachmentPage, outputPath, relativeHref } from './paths.ts';

type Index = [string[], string[], [string, number[]][]];

export function makeIndex(notes: Snapshot['notes'], attachments: readonly string[] = []): Index {
	const postings = new Map<string, number[]>();
	const names: string[] = [];
	const urls: string[] = [];
	for (const note of notes) {
		const name = note.path.slice(0, -3);
		const body = /\.excalidraw\.md$/i.test(note.path) || /^excalidraw-plugin:/m.test(note.markdown)
			? note.markdown.split(/^#+ Drawing\s*$/m)[0]!.split(/^\x60{3}(?:compressed-)?json/m)[0]! : articleBody(note) + ' ' + visibleProperties(note).map(p => p.key + ' ' + p.text).join(' ');
		index(name,outputPath(note.path),body);
	}
	for (const path of attachments) index(path,attachmentPage(path),'');
	function index(name:string, path:string, body:string) {
		const id = names.length;
		names.push(name);
		urls.push(relativeHref('Open Wiki.html',path));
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
function reader([names, urls, terms]: Index, search: typeof lookup, downloads: [string, number][], edges: [number, number][], mount: typeof mountGraph, noteCount: number, pageTools: typeof mountPagePanel, aliases:string[][], saveKey:string,part:Part,homeId:number) {
	document.querySelectorAll<HTMLElement>('.pdf-pages').forEach(panel => {
		const page = panel.children[Number(panel.dataset.page) - 1];
		if (page instanceof HTMLElement) panel.scrollTop = page.offsetTop;
	});
	const root = document.querySelector<HTMLAnchorElement>('header a')!.href;
	// Local file origins can ignore the download attribute. Only navigate the
	// sandbox to numbered, exporter-generated pages, never to vault content.
	const frame=document.querySelector<HTMLIFrameElement>('#wiki-save');
	const files=new Map(downloads.map(([url,id])=>[new URL(url,root).href,id]));
	if (frame && location.protocol==='file:') {
		let busy=false;
		document.querySelectorAll<HTMLAnchorElement>('a[download]').forEach(link=>{
			const id=files.get(link.href);
			if (id===undefined) return;
			link.addEventListener('click',event=>{
				if (!link.hasAttribute('download')) return;
				event.preventDefault();
				if (busy) return;
				busy=true;
				link.ariaBusy='true';
				const channel=new MessageChannel();
				const finish=(failed:boolean)=>{
					window.clearTimeout(timer);
					window.removeEventListener('message',receive);
					channel.port1.close();
					channel.port2.close();
					frame.removeAttribute('src');
					link.ariaBusy='false';
					busy=false;
					if (failed) {
						link.textContent='Open original to save';
						link.removeAttribute('download');
					}
				};
				channel.port1.onmessage=(message:MessageEvent<unknown>)=>{
					if (!(message.data instanceof Blob)) return finish(true);
					const save=part('a');
					save.download=decodeURIComponent(link.pathname.split('/').pop()!);
					const url=URL.createObjectURL(message.data);
					save.href=url;
					document.body.append(save);
					save.click();
					save.remove();
					window.setTimeout(()=>URL.revokeObjectURL(url),60000);
					finish(false);
				};
				const receive=(message:MessageEvent)=>{
					if (message.source!==frame.contentWindow || message.data!=='wiki-save-ready') return;
					window.removeEventListener('message',receive);
					frame.contentWindow?.postMessage(saveKey,'*',[channel.port2]);
				};
				const timer=window.setTimeout(()=>finish(true),30000);
				window.addEventListener('message',receive);
				frame.src=new URL('downloads/'+id+'.html',root).href;
			});
		});
	}
	const panel = document.querySelector('nav')!;
	const input = part('input');
	input.type = 'search';
	input.placeholder = 'Quick search';
	input.setAttribute('aria-label', input.placeholder);
	const results = part('div');
	const status = part('small');
	status.setAttribute('role', 'status');
	const tree = part('div');
	const header=document.querySelector('header')!;
	const title=header.querySelector<HTMLAnchorElement>('a')!;
	title.title=title.textContent??'';
	const actions=part('div');
	actions.className='wiki-actions';
	const home=part('a');
	home.href=root;
	home.textContent='Home';
	home.className='vs-link';
	actions.append(home);
	header.append(input,actions);
	header.classList.add('wiki-header');
	const main=document.querySelector('main')!;
	// The centered reading column leaves bare layout space on wide screens.
	// Only forward wheels from that space. Nested viewers and rails scroll natively.
	const layout=main.parentElement!;
	layout.addEventListener('wheel',event=>{
		if(event.target!==layout || event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY) return;
		if(getComputedStyle(main).overflowY!=='auto' || main.scrollHeight<=main.clientHeight) return;
		const unit=event.deltaMode===1 ? parseFloat(getComputedStyle(main).lineHeight)||16 : event.deltaMode===2 ? main.clientHeight : 1;
		event.preventDefault();
		main.scrollBy({top:event.deltaY*unit,behavior:'instant'});
	},{passive:false});
	const measure=()=>{
		// Take the scrollbar out of the trailing padding, keeping the reading column centered.
		const style=getComputedStyle(main);
		const gutter=Math.max(0,main.offsetWidth-main.clientWidth-parseFloat(style.borderLeftWidth)-parseFloat(style.borderRightWidth));
		main.style.setProperty('--wiki-scrollbar',gutter+'px');
		const treeBox=panel.getBoundingClientRect();
		const page=main.getBoundingClientRect();
		const center=page.left+page.width/2;
		const origin=header.getBoundingClientRect().left;
		const gap=parseFloat(getComputedStyle(main.parentElement!).columnGap) || 0;
		const start=treeBox.right+gap;
		const right=document.getElementById('page-panel');
		if (right) header.style.setProperty('--tools-left',(right.getBoundingClientRect().left-origin)+'px');
		const available=center-start-actions.getBoundingClientRect().width-12;
		header.style.setProperty('--tree-left',(treeBox.left-origin)+'px');
		header.style.setProperty('--tree-width',treeBox.width+'px');
		header.style.setProperty('--actions-left',(start-origin)+'px');
		header.style.setProperty('--page-center',(center-origin)+'px');
		header.style.setProperty('--title-cap',Math.max(0,page.width-16)+'px');
		header.style.setProperty('--title-width',Math.max(0,2*available)+'px');
		header.classList.toggle('title-above',available<65);
		document.documentElement.style.setProperty('--wiki-bar',Math.ceil(header.getBoundingClientRect().height)+'px');
	};
	const observer=new ResizeObserver(measure);
	for (const el of [header,panel,main,actions]) observer.observe(el);
	measure();
	panel.replaceChildren(status, results, tree);
	function link(id: number, label: string) {
		const a = part('a');
		if (id < noteCount) a.textContent = label;
		else {
			const dot = label.lastIndexOf('.');
			const hasExt = dot > label.lastIndexOf('/') + 1;
			const caption = part('span');
			caption.textContent = hasExt ? label.slice(0,dot) : label;
			const badge = part('small');
			badge.textContent = hasExt ? label.slice(dot+1).toUpperCase() : 'FILE';
			a.title = names[id]!;
			a.className = 'file-row';
			a.append(caption,badge);
		}
		a.href = new URL(urls[id]!, root).href;
		if (id === current) a.setAttribute('aria-current', 'page');
		return a;
	}
	const stateKey='wiki-tree:'+root;
	let scroll:number|undefined;
	const expanded=new Set<string>();
	const counts=new Map<string,number>();
	try {
		const saved=JSON.parse(sessionStorage.getItem(stateKey) || 'null') as {url:string;open:string[];counts:[string,number][];scroll:number}|null;
		sessionStorage.removeItem(stateKey);
		if (saved?.url===location.href) {
			for (const key of saved.open) expanded.add(key);
			for (const [key,size] of saved.counts) counts.set(key,size);
			scroll=saved.scroll;
		}
	} catch { /* Local file storage may be disabled. */ }
	tree.addEventListener('click',event=>{
		const a=event.target instanceof Element && event.target.closest('a');
		if (!a || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const open=Array.from(tree.querySelectorAll<HTMLDetailsElement>('details[open]'),d=>d.dataset.folder);
		try {
			sessionStorage.setItem(stateKey,JSON.stringify({url:a.href,open,counts:[...counts],scroll:panel.scrollTop}));
		} catch { /* Navigation works without storage. */ }
	});
	function branch(parent: Element, ids: number[], depth: number, folder='', graph?:{open:Set<string>;sizes:Map<string,number>;active:()=>number|undefined}) {
		const sizes=graph?.sizes??counts;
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
			const group = part('details');
			const title = part('summary');
			title.textContent = name;
			const key=folder+name+'/';
			group.dataset.folder=key;
			group.append(title);
			const load=()=>{
				if (group.open && group.childElementCount === 1) branch(group, children, depth + 1,key,graph);
			};
			group.addEventListener('toggle',load);
			if(graph) group.addEventListener('graph-expand',load);
			parent.append(group);
			group.open = graph?graph.open.has(key):children.includes(current) || expanded.has(key);
			load();
		}
		local.sort((a,b)=>names[a]!.localeCompare(names[b]!,undefined,{numeric:true}));
		const initial=Math.max(50,sizes.get(folder) ?? 0,Math.ceil((local.indexOf(current)+1)/50)*50);
		let shown = 0;
		const more = part('button');
		function showNotes() {
			more.remove();
			const batch = local.slice(shown, shown ? shown + 50 : initial);
			for (const id of batch) {
				const row=link(id,names[id]!.split('/')[depth]!);
				if(graph) {
					row.removeAttribute('aria-current');
					if(id<noteCount) {
						row.dataset.id=String(id);
						row.title='Highlight '+names[id]+' in the graph';
						if(id===graph.active()) row.setAttribute('aria-current','true');
					}
				}
				parent.append(row);
			}
			shown += batch.length;
			if (shown>50) sizes.set(folder,shown);
			if (shown < local.length) {
				more.textContent = 'More items (' + (local.length - shown) + ')';
				more.onclick = showNotes;
				parent.append(more);
			}
		}
		showNotes();
	}
	const activeNote=document.getElementById('page-panel')?.dataset.note;
	const current = activeNote ? names.indexOf(activeNote) : urls.findIndex(url => new URL(url, root).href.replace(/%2B/gi, '+') === location.href.split('#')[0]?.replace(/%2B/gi, '+'));
	pageTools(names,urls,aliases,part);
	mount(names.slice(0,noteCount), urls.slice(0,noteCount), edges, current < noteCount ? current : -1, root,part,homeId,(target,active)=>{
		const open=new Set(Array.from(tree.querySelectorAll<HTMLDetailsElement>('details[open]'),d=>d.dataset.folder!));
		branch(target,names.map((_,i)=>i),0,'',{open,sizes:new Map(counts),active});
	});
	const widthButton=part('button');
	widthButton.type='button';
	widthButton.className='wiki-width';
	const widthKey='wiki-wide:'+root;
	const setWidth=(wide:boolean)=>{
		main.classList.toggle('wide-view',wide);
		widthButton.textContent=wide?'Reading view':'Wide view';
		widthButton.title=wide?'Restore readable line length':'Use the full space between sidebars';
		measure();
	};
	actions.append(widthButton);
	const restoreWidth=()=>{
		try { setWidth(sessionStorage.getItem(widthKey)==='wide'); }
		catch { setWidth(main.classList.contains('wide-view')); }
	};
	restoreWidth();
	window.addEventListener('pageshow',restoreWidth);
	widthButton.onclick=()=>{
		const wide=!main.classList.contains('wide-view');
		setWidth(wide);
		try { sessionStorage.setItem(widthKey,wide?'wide':'standard'); }
		catch { /* Storage is optional for local files. */ }
	};
	branch(tree, names.map((_, i) => i), 0);
	if (tree.querySelector(':scope > a')) tree.querySelector(':scope > details:last-of-type')?.classList.add('before-root-files');
	window.requestAnimationFrame(()=>{
		if (scroll!==undefined) panel.scrollTop=scroll;
		else if (panel.scrollHeight>panel.clientHeight) {
			const active=tree.querySelector('[aria-current="page"]');
			if (active) {
				const offset=active.getBoundingClientRect().top-panel.getBoundingClientRect().top;
				if (offset+active.clientHeight>panel.clientHeight) panel.scrollTop=offset-panel.clientHeight/2;
			}
		}
	});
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
			const button = part('button');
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
				const button = part('button');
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

export function readerScript(notes: Snapshot['notes'], downloads: [string, number][] = [], backlinks: Snapshot['backlinks'] = new Map(), attachments: readonly string[] = [], saveKey='',homeId=-1) {
	const aliases=notes.map(note=>{
		const fm=note.metadata?.frontmatter;
		return [fm?.aliases,fm?.alias].flatMap((value:unknown):unknown[]=>Array.isArray(value)?value:[value]).filter((v):v is string=>typeof v==='string');
	});
	const data = JSON.stringify(makeIndex(notes,attachments)).replaceAll('<', '\\u003c');
	return templateScript()+'(' + reader.toString() + ')(' + data + ',' + lookup.toString() + ',' + JSON.stringify(downloads) + ',' + JSON.stringify(graphEdges(notes, backlinks)) + ',' + mountGraph.toString() + ',' + notes.length + ',' + mountPagePanel.toString() + ',' + JSON.stringify(aliases).replaceAll('<','\\u003c') + ',' + JSON.stringify(saveKey) + ',wikiPart,'+homeId+');';
}

// Serialized into reader.js. Keep all browser helpers local.
function mountPagePanel(names:string[],urls:string[],aliases:string[][],part:Part) {
	const noteCount=aliases.length;
	const panel=document.getElementById('page-panel');
	const main=document.querySelector('main');
	if (!panel || !main) return;
	const root=document.querySelector<HTMLAnchorElement>('header a')!.href;
	const contents=panel.querySelector<HTMLButtonElement>('#page-contents')!;
	const links=panel.querySelector<HTMLButtonElement>('#page-links')!;
	const input=panel.querySelector<HTMLInputElement>('#page-filter')!;
		const tabs=part('div');
	tabs.className='page-tabs';
	tabs.append(contents,links);
	const wide=window.matchMedia('(min-width:62.01rem)');
	const placeTabs=()=>{
		if (wide.matches) document.querySelector('header')!.append(tabs);
		else input.before(tabs);
	};
	placeTabs();
	wide.addEventListener('change',placeTabs);
	const results=panel.querySelector<HTMLElement>('#page-results')!;
	const headings=Array.from(main.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')).filter(h=>h!==main.firstElementChild && !h.closest('footer,.wiki-backlinks'));
	const collapsed=new Set<HTMLElement>();
	let mode=false;
	let active:HTMLElement|undefined;
	const buttons=new Map<HTMLElement,HTMLButtonElement>();
	function track() {
		if (mode || !main) return;
		const framed=getComputedStyle(main).overflowY==='auto';
		const edge=framed ? main.getBoundingClientRect().top+main.clientTop+24 : document.querySelector('header')!.getBoundingClientRect().bottom+24;
		let current:HTMLElement|undefined;
		for (const h of headings) {
			if (h.getBoundingClientRect().top>edge) break;
			current=h;
		}
		if (framed ? main.scrollTop>0 && main.scrollTop+main.clientHeight>=main.scrollHeight-2 : window.scrollY>0 && window.scrollY+innerHeight>=document.documentElement.scrollHeight-2) current=headings[headings.length-1];
		if (active) buttons.get(active)?.removeAttribute('aria-current');
		active=current;
		if (current) buttons.get(current)?.setAttribute('aria-current','location');
	}
	const outgoing=new Map<string,string>();
	const assets=new Map<string,{url:string;label:string}>();
	for (const [i,path] of names.entries()) {
		if (i<noteCount) continue;
		const url=new URL(urls[i]!,root).href;
		assets.set(new URL('assets/'+urls[i]!.slice('file-pages/'.length,-5),root).href,{url,label:path});
	}
	for (const a of Array.from(main.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
		if (a.closest('footer,.wiki-backlinks')) continue;
		const href=a.href;
		const asset=assets.get(href);
		const url=asset?.url ?? href;
		if (!outgoing.has(url)) outgoing.set(url,asset?.label || a.textContent?.trim() || href);
	}
	for (const img of Array.from(main.querySelectorAll('img'))) {
		const asset=assets.get(img.src);
		if (asset) outgoing.set(asset.url,asset.label);
	}
	let mentions:Map<string,string>|undefined;
	function findMentions() {
		const copy=main!.cloneNode(true) as HTMLElement;
		copy.querySelectorAll('a,code,pre,script,style,button,footer,.wiki-backlinks,h1:first-child').forEach(el=>el.replaceWith(' '));
		copy.querySelectorAll('p,li,br,div,td,h2,h3,h4,h5,h6').forEach(el=>el.after(' '));
		const prose=(copy.textContent??'').normalize().toLowerCase();
		const found=new Map<string,string>();
		const word=/[\p{L}\p{N}_]/u;
		for (const [id,path] of names.entries()) {
			if (id>=noteCount || path===panel!.dataset.note) continue;
			const matches=[path.split('/').pop()!,...(aliases[id]??[])].some(value=>{
				const term=value.trim().normalize().toLowerCase();
				if (!term) return false;
				let pos=prose.indexOf(term);
				while (pos>=0) {
					if (!word.test(prose[pos-1]??'') && !word.test(prose[pos+term.length]??'')) return true;
					pos=prose.indexOf(term,pos+1);
				}
				return false;
			});
			if (matches) found.set(new URL(urls[id]!,root).href,path);
		}
		return found;
	}
	function paint() {
		buttons.clear();
		results.replaceChildren();
		contents.setAttribute('aria-pressed',String(!mode));
		links.setAttribute('aria-pressed',String(mode));
		const q=input.value.trim().toLowerCase();
		if (mode) {
			mentions??=findMentions();
			for (const [title,group] of [['Links',outgoing],['Unlinked mentions',mentions]] as const) {
				const matches=[...group].filter(([,label])=>label.toLowerCase().includes(q));
				const heading=part('strong');
				heading.textContent=title+' ('+matches.length+')';
				results.append(heading);
				for (const [href,label] of matches) {
					const a=part('a');
					a.href=href;
					a.textContent=label;
					results.append(a);
				}
			}
			return;
		}
		const stack:HTMLElement[]=[];
		const visible=new Set<HTMLElement>();
		const parents=new Map<HTMLElement,HTMLElement>();
		const branches=new Set<HTMLElement>();
		for (const h of headings) {
			while (stack.length && stack[stack.length-1]!.tagName>=h.tagName) stack.pop();
			const parent=stack[stack.length-1];
			if (parent) {
				parents.set(h,parent);
				branches.add(parent);
			}
			stack.push(h);
			if ((h.textContent??'').toLowerCase().includes(q)) stack.forEach(item=>visible.add(item));
		}
		const hidden=new Set<HTMLElement>();
		for (const h of visible) {
			const parent=parents.get(h);
			if (!q && parent && (hidden.has(parent) || collapsed.has(parent))) {
				hidden.add(h);
				continue;
			}
			const row=part('div');
			row.className='outline-row';
			row.style.paddingInlineStart=(Number(h.tagName[1])-1)*.75+'rem';
			if (!q && branches.has(h)) {
				const toggle=part('button');
				toggle.className='outline-toggle';
				toggle.textContent=collapsed.has(h)?'▸':'▾';
				toggle.setAttribute('aria-label','Toggle '+h.textContent);
				toggle.setAttribute('aria-expanded',String(!collapsed.has(h)));
				toggle.onclick=()=>{
					if (collapsed.has(h)) collapsed.delete(h); else collapsed.add(h);
					paint();
					buttons.get(h)?.parentElement?.querySelector('button')?.focus({preventScroll:true});
				};
				row.append(toggle);
			}
			const button=part('button');
			button.textContent=h.textContent;
			button.onclick=()=>h.scrollIntoView({block:'start'});
			buttons.set(h,button);
			row.append(button);
			results.append(row);
		}
		if (!visible.size) results.textContent=q?'No matching headings':'No headings on this page';
		track();
	}
	contents.onclick=()=>{mode=false;paint();};
	links.onclick=()=>{mode=true;paint();};
	input.oninput=paint;
	let pending=false;
	const onScroll=()=>{
		if (pending || mode) return;
		pending=true;
		window.requestAnimationFrame(()=>{pending=false;track();});
	};
	main.addEventListener('scroll',onScroll,{passive:true});
	window.addEventListener('scroll',onScroll,{passive:true});
	paint();
}
