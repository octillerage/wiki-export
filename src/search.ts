import { templateScript, type Part, type ControlTag } from './templates.ts';
import { articleBody } from './content.ts';
import { attachmentPage, outputPath, relativeHref } from './paths.ts';
import type { Snapshot } from './markdown.ts';

type Row = { title: string; folder: string; url: string; tags: string[]; body: string; aliases: string };
export function searchRows(notes: Snapshot['notes'], attachments: readonly string[] = []): Row[] {
	const rows: Row[] = notes.map(note => {
		const path = note.path.slice(0,-3);
		const slash = path.lastIndexOf('/');
		const fm = note.metadata?.frontmatter;
		const values = (value: unknown): string[] => Array.isArray(value) ? value.filter((s): s is string => typeof s === 'string') : typeof value === 'string' ? [value] : [];
		const tags = new Set<string>();
		const add = (s: string) => {
			const tag = s.trim().replace(/^#/,'').normalize().toLowerCase();
			if (/^[\p{L}\p{M}\p{N}_/-]+$/u.test(tag) && !/^\d+$/.test(tag)) tags.add(tag);
		};
		for (const name of [...values(fm?.tags), ...values(fm?.tag)]) name.split(/[\s,]+/).forEach(add);
		const drawing = /\.excalidraw$/i.test(path) || !!fm?.['excalidraw-plugin'];
		let body = articleBody(note).replace(/^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'');
		if (drawing) body = body.split(/^#+ Drawing\s*$/m)[0]!.split(/^\x60{3}(?:compressed-)?json/m)[0]!;
		body = body.replace(/^==.*Switch to EXCALIDRAW VIEW.*==\s*$/gim,' ')
			.replace(/^#+\s+(?:Text Elements|Internal Links)\s*$/gim,' ')
			.replace(/^(?:\((?:date|time|weather)::[^\n)]*\)[ \t|]*)+$/gim,' ')
			.replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g,' ')
			.replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g,'$1')
			.replace(/!?\[\[([^\]\n]+)\]\]/g, (_,s: string) => s.split('|').pop() ?? '')
			.replace(/https?:\/\/\S+/gi,' ');
		const prose = body.replace(/^(?:\x60{3}|~{3})[^\n]*\n[\s\S]*?^(?:\x60{3}|~{3}).*$/gm,' ').replace(/\x60[^\x60\n]*\x60/g,' ');
		for (const m of prose.matchAll(/(?:^|[\s([{])#([\p{L}\p{M}\p{N}_/-]+)/gu)) add(m[1]!);
		for (const t of note.metadata?.tags ?? []) add(t.tag);
		body = body.replace(/^\x60{3}(?:dataview(?:js)?|compressed-json)[^\n]*\n[\s\S]*?^\x60{3}.*$/gm,' ')
			.replace(/^(?:#{1,6}\s+|[> \t]*[-*+]\s+|---+\s*$|\x60{3}.*$)/gm,' ')
			.replace(/[*\x60]+|\^[a-zA-Z0-9-]+(?=\s|$)/g,' ').replace(/\s+/g,' ').trim().normalize();
		const title = path.slice(slash+1).normalize();
		if (body.startsWith(title+' ')) body = body.slice(title.length).trim();
		return {title,folder:slash<0?'':path.slice(0,slash),url:relativeHref('Search.html',outputPath(note.path)),
			tags:[...tags].sort(),body,aliases:[...values(fm?.aliases),...values(fm?.alias)].join(' ')};
	});
	for (const path of attachments) {
		const slash = path.lastIndexOf('/');
		rows.push({title:path.slice(slash+1),folder:slash<0?'':path.slice(0,slash),url:relativeHref('Search.html',attachmentPage(path)),tags:[],body:'',aliases:''});
	}
	return rows;
}

export const searchMarkup = '<div id="vault-search"><form role="search"><input type="search" maxlength="180" aria-label="Search notes" placeholder="Search notes, folders or #tags" autocomplete="off"><button type="submit">Search</button></form>'+
	'<div class="vs-options"><button type="button" aria-expanded="true" aria-controls="vs-filters">Hide filters</button><strong role="status"></strong><select aria-label="Sort results"><option value="rank">Relevance</option><option value="az">Title A–Z</option><option value="folder">Folder</option></select></div>'+
	'<div class="vs-grid"><aside id="vs-filters" aria-label="Search filters"></aside><div class="vs-results"></div></div></div>';

export function searchShortcut(part:Part) {
	const header = document.querySelector('header');
	const input = document.querySelector<HTMLInputElement>('header input[type=search]');
	const home = header?.querySelector('a');
	if (!header || !home || !input) return;
	const link = part('a');
	link.className = 'vs-link';
	const update = () => {
		const q = input.value.trim();
		const search=new URL('Search.html',home.href);
		const params=new URLSearchParams();
		if(q) params.set('q',q);
		const base=new URL('.',home.href).href;
		const here=location.href.split('#')[0]!;
		if(here.startsWith(base)) params.set('from',here.slice(base.length));
		search.hash=params.toString();
		link.href=search.href;
		link.textContent = 'Advanced search';
	};
	update();
	input.addEventListener('input',update);
	input.addEventListener('keyup',update);
	document.querySelector('.layout > nav')?.addEventListener('keyup',update);
	document.querySelector('.layout > nav')?.addEventListener('click',update);
	const actions=header.querySelector('.wiki-actions') ?? header;
	actions.insertBefore(link,actions.querySelector('.wiki-width'));
}

function fullSearch(rows: Row[],part:Part) {
	const host = document.getElementById('vault-search')!;
	const header=document.querySelector('header')!;
	const close=part('button');
	close.className='vs-link';
	close.textContent='Close search';
	close.onclick=()=>{
		if(returnPage) location.replace(returnPage);
		else header.querySelector('a')?.click();
	};
	header.prepend(close);
	new ResizeObserver(()=>document.documentElement.style.setProperty('--wiki-bar',Math.ceil(header.getBoundingClientRect().height)+'px')).observe(header);
	const field = host.querySelector('input')!;
	const order = host.querySelector('select')!;
	const status = host.querySelector('strong')!;
	const toggle = host.querySelector<HTMLButtonElement>('.vs-options button')!;
	const filters = host.querySelector('aside')!;
	const results = host.querySelector<HTMLElement>('.vs-results')!;
	const grid = host.querySelector<HTMLElement>('.vs-grid')!;
	const norm = (s: string) => s.normalize().toLowerCase();
	const index = rows.map(row=>({row,title:norm(row.title),folder:norm(row.folder),body:norm(row.body),alias:norm(row.aliases)}));
	const active = part('div');
	active.className = 'vs-active';
	grid.before(active);
	const params = new URLSearchParams(location.hash.slice(1));
	const from=params.get('from');
	// Only return to an exported page, even when opening a copied search URL.
	const returnPage=rows.find(row=>row.url===from)?.url ?? ['Files.html','About.html','Open%20Wiki.html'].find(url=>url===from);
	let folder = params.get('folder');
	let tag = params.get('tag');
	let titleOnly = params.get('in')==='title';
	field.value = (params.get('q')??'').slice(0,180);
	order.value = ['az','folder'].includes(params.get('sort')??'') ? params.get('sort')! : 'rank';
	const create = <K extends ControlTag>(parent: HTMLElement, type: K, text = '') => {
		const el = part(type);
		el.textContent = text;
		parent.append(el);
		return el;
	};
	function button(parent: HTMLElement, text: string, action: ()=>void, on?: boolean) {
		const b = create(parent,'button',text);
		b.type = 'button';
		if (on!==undefined) b.setAttribute('aria-pressed',String(on));
		b.onclick = action;
		return b;
	}
	function clear() {
		folder = tag = null;
		titleOnly = false;
		order.value = 'rank';
		field.value = '';
		update();
		field.focus();
	}
	function update() {
		const q = norm(field.value.trim());
		const parts = q.split(/\s+/).filter(Boolean);
		const hashtags = parts.filter(s=>s.startsWith('#')&&s.length>1).map(s=>s.slice(1));
		const words = parts.filter(s=>!s.startsWith('#'));
		const state = new URLSearchParams();
		if (q) state.set('q',field.value.trim());
		if (returnPage) state.set('from',returnPage);
		if (folder!==null) state.set('folder',folder);
		if (tag) state.set('tag',tag);
		if (titleOnly) state.set('in','title');
		if (order.value!=='rank') state.set('sort',order.value);
		history.replaceState(null,'','#'+state.toString());
		const hits: {row: Row; score: number; pos: number}[] = [];
		const folders = new Map<string,number>();
		const tags = new Map<string,number>();
		let allFolders=0,allTags=0;
		for (const entry of index) {
			const {row,title,body,alias} = entry;
			if (!hashtags.every(t=>row.tags.some(x=>x.startsWith(t)))) continue;
			let score = title===q ? 500 : title.startsWith(q) ? 80 : 0;
			let pos = -1;
			let found = true;
			for (const word of words) {
				const at = body.indexOf(word);
				if (at>=0 && (pos<0 || at<pos)) pos=at;
				if (title.includes(word)) score+=50;
				else if (titleOnly) {found=false;break;}
				else if (alias.includes(word)) score+=35;
				else if (row.tags.some(t=>t.includes(word))) score+=25;
				else if (at>=0) score+=10;
				else if (entry.folder.includes(word)) score+=5;
				else {found=false;break;}
			}
			if (!found) continue;
			const inFolder = folder===null || row.folder===folder || (!!folder && row.folder.startsWith(folder+'/'));
			const tagged = !tag || row.tags.includes(tag);
			if (tagged) {
				allFolders++;
				let prefix = '';
				for (const segment of row.folder.split('/')) {
					prefix = prefix ? prefix+'/'+segment : segment;
					folders.set(prefix,(folders.get(prefix)??0)+1);
				}
			}
			if (inFolder) {
				allTags++;
				for (const t of row.tags) tags.set(t,(tags.get(t)??0)+1);
			}
			if (inFolder && tagged) hits.push({row,score,pos});
		}
		hits.sort((a,b)=>(order.value==='rank'?b.score-a.score:order.value==='folder'?a.row.folder.localeCompare(b.row.folder):0)||a.row.title.localeCompare(b.row.title)||a.row.folder.localeCompare(b.row.folder));
		status.textContent = hits.length.toLocaleString()+(hits.length===1?' result':' results');
		active.replaceChildren();
		if (titleOnly) button(active,'Note titles ×',()=>{titleOnly=false;update();});
		if (folder!==null) button(active,(folder || 'Vault root')+' ×',()=>{folder=null;update();});
		if (tag) button(active,'#'+tag+' ×',()=>{tag=null;update();});
		filters.replaceChildren();
		create(filters,'h2','Search in');
		button(filters,'All content',()=>{titleOnly=false;update();},!titleOnly);
		button(filters,'Note titles',()=>{titleOnly=true;update();},titleOnly);
		function facet(isTag: boolean, counts: Map<string,number>, selected: string|null,total:number) {
			const select = (v:string|null) => {
				if (isTag) tag=v; else folder=v;
				update();
			};
			create(filters,'h2',isTag?'Tags':'Folders');
			const all = button(filters,isTag?'All tags':'All folders',()=>select(null),selected===null);
			create(all,'span',String(total));
			const group = create(filters,'div');
			group.className = 'vs-scroll';
			if (selected!==null&&!counts.has(selected)) counts.set(selected,0);
			const keys = [...counts.keys()].sort((a,b)=>isTag?(counts.get(b)!-counts.get(a)!||a.localeCompare(b)):a.localeCompare(b));
			if (selected!==null) keys.unshift(...keys.splice(keys.indexOf(selected),1));
			let shown=0;
			function more() {
				for (const k of keys.slice(shown,shown+30)) {
					const b = button(group,isTag?'#'+k:k.replaceAll('/',' / ')||'Vault root',()=>select(selected===k?null:k),k===selected);
					create(b,'span',String(counts.get(k)));
				}
				shown+=30;
				if (shown<keys.length) {
					const b=button(group,'Show more',()=>{b.remove();more();});
				}
			}
			more();
		}
		facet(false,folders,folder,allFolders);
		facet(true,tags,tag,allTags);
		button(filters,'Reset search',clear).className='vs-reset';
		results.replaceChildren();
		if (!hits.length) {
			create(results,'h2','No matching results');
			create(results,'p','Try a shorter search or remove a folder or tag filter.');
			button(results,'Clear search',clear);
			return;
		}
		const pieces = words.map(w=>w.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).sort((a,b)=>b.length-a.length);
		const pattern = pieces.length ? new RegExp('('+pieces.join('|')+')','igu') : null;
		function highlight(el: HTMLElement,text:string) {
			if (!pattern) {el.textContent=text;return;}
			text.split(pattern).forEach((s,i)=>{if(i%2)create(el,'mark',s);else el.append(s);});
		}
		let shown=0;
		function more() {
			for (const {row,pos} of hits.slice(shown,shown+20)) {
				const item = create(results,'article');
				const path = create(item,'div');
				path.className = 'vs-path';
				const trail = row.folder ? row.folder.split('/') : [];
				button(path,trail.length?'Vault':'Vault root',()=>{folder=trail.length?null:'';update();});
				trail.forEach((part,i)=>{
					path.append(' › ');
					button(path,part,()=>{folder=trail.slice(0,i+1).join('/');update();});
				});
				const a = create(create(item,'h2'),'a');
				a.href = row.url;
				highlight(a,row.title);
				let start = Math.max(0,pos-70);
				if (start>0) {
					const boundary=row.body.lastIndexOf(' ',start)+1;
					if (boundary>0 && start-boundary<30) start=boundary;
				}
				const end = start+240;
				const preview = row.body.slice(start,end);
				highlight(create(item,'p'),(start?'… ':'')+(preview || row.aliases || 'No text preview available.')+(end<row.body.length?'…':''));
				for (const t of row.tags) button(item,'#'+t,()=>{tag=tag===t?null:t;update();},tag===t).className='vs-tag';
			}
			shown+=20;
			if (shown<hits.length) {
				const b = button(results,'Show more results',()=>{b.remove();more();});
				b.className = 'vs-more';
			}
		}
		more();
	}
	toggle.onclick=()=>{
		filters.hidden=!filters.hidden;
		grid.classList.toggle('vs-wide',filters.hidden);
		toggle.setAttribute('aria-expanded',String(!filters.hidden));
		toggle.textContent=filters.hidden?'Show filters':'Hide filters';
	};
	if (matchMedia('(max-width: 700px)').matches) toggle.click();
	let timer = 0;
	field.oninput=()=>{window.clearTimeout(timer);timer=window.setTimeout(update,100);};
	host.querySelector('form')!.onsubmit=e=>{e.preventDefault();update();};
	order.onchange=update;
	update();
	field.focus({preventScroll:true});
}

export function searchScript(notes: Snapshot['notes'], attachments: readonly string[] = []) {
	return templateScript()+'('+fullSearch.toString()+')('+JSON.stringify(searchRows(notes,attachments)).replaceAll('<','\\u003c')+',wikiPart);';
}
