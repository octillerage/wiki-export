import type { Snapshot } from './markdown.ts';

type Edge = [number, number];

export function graphEdges(notes: Snapshot['notes'], backlinks: Snapshot['backlinks']) {
	const ids = new Map(notes.map((note,id) => [note.path,id]));
	const seen = new Set<string>();
	const edges: Edge[] = [];
	for (const [path,sources] of backlinks) {
		const v = ids.get(path);
		if (v === undefined) continue;
		for (const source of sources) {
			const u = ids.get(source);
			if (u === undefined || u === v) continue;
			const a = Math.min(u,v), b = Math.max(u,v);
			const key = a + ':' + b;
			if (!seen.has(key)) { seen.add(key); edges.push([a,b]); }
		}
	}
	return edges;
}

// Serialized with the reader. Keep all runtime dependencies inside this function.
export function mountGraph(names: string[], urls: string[], edges: Edge[], root: number, base: string) {
	const header = document.querySelector('header');
	if (!header || document.getElementById('wiki-graph')) return;
	const add = <K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text = '') => {
		const node = document.createElement(tag);
		node.textContent = text;
		parent.append(node);
		return node;
	};
	function button(parent: Element, text: string, action: () => void) {
		const b = add(parent,'button',text);
		b.type = 'button';
		b.onclick = action;
		return b;
	}
	const panel = add(document.body,'aside');
	panel.id = 'wiki-graph';
	panel.className = 'wiki-graph';
	panel.hidden = true;
	panel.setAttribute('aria-label','Graph view');
	const trigger = button(header.querySelector('.wiki-actions') ?? header,'Graph',()=>panel.hidden ? show() : close());
	trigger.setAttribute('aria-controls',panel.id);
	trigger.setAttribute('aria-expanded','false');
	const toolbar = add(panel,'div');
	toolbar.className = 'toolbar';
	let selected:number|undefined=root>=0?root:undefined;
	let explicitlySelected=false;
	let refresh=()=>{};
	const query = add(toolbar,'input');
	query.type = 'search';
	query.placeholder = 'Filter notes';
	query.setAttribute('aria-label','Search wiki graph');
	let timer = 0;
	query.oninput = ()=>{ window.clearTimeout(timer); timer=window.setTimeout(draw,100); };
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns,'svg');
	svg.setAttribute('aria-label','Linked notes');
	panel.append(svg);
	const bar = add(toolbar,'div');
	bar.className = 'camera';
	button(bar,'Close',close);
	const status = add(bar,'span');
	status.setAttribute('role','status');
	const list = add(panel,'ul');
	list.className = 'graph-list';
	let zoom=1, x=400, y=300;
	function camera() {
		svg.setAttribute('viewBox',[x-400/zoom,y-300/zoom,800/zoom,600/zoom].join(' '));
	}
	function scale(factor: number) { zoom=Math.max(.5,Math.min(8,zoom*factor)); camera(); }
	function fit() { zoom=1; x=400; y=300; camera(); }
	let center:number|undefined;
	let previousSearch='';
	function resetLinks() {
		center=undefined;
		query.value=previousSearch;
		draw();
	}
	const linked=button(bar,'Show links',()=>{
		if (center!==undefined) { resetLinks(); return; }
		if (selected===undefined) return;
		center=selected;
		previousSearch=query.value;
		query.value='';
		draw();
	});
	const clear=button(bar,'Clear',()=>{
		selected=undefined;
		if (center!==undefined) resetLinks(); else refresh();
	});
	clear.title='Clear the selection and return to the full graph';
	button(bar,'−',()=>scale(.8)).setAttribute('aria-label','Zoom out');
	button(bar,'+',()=>scale(1.25)).setAttribute('aria-label','Zoom in');
	button(bar,'Fit',fit);
	const hint=add(bar,'small','Click a dot to select it. Click again to open the note.');
	hint.className='graph-hint';
	bar.append(status);
	svg.onwheel = event=>{ event.preventDefault(); scale(event.deltaY > 0 ? 0.85 : 1.18); };
	function close() {
		panel.hidden = true;
		trigger.setAttribute('aria-expanded','false');
		trigger.focus({preventScroll:true});
	}
	function show() {
		panel.hidden = false;
		trigger.setAttribute('aria-expanded','true');
		draw();
		query.focus({preventScroll:true});
	}
	document.addEventListener('keydown',e=>{
		if (panel.hidden || e.key!=='Escape' || e.defaultPrevented) return;
		e.preventDefault();
		if (e.target===query && query.value) { query.value=''; draw(); }
		else close();
	});
	const titles = names.map(n=>n.slice(n.lastIndexOf('/')+1));
	const counts = new Map<string,number>();
	for (const t of titles) counts.set(t,(counts.get(t)??0)+1);
	const labels = titles.map((t,i)=>counts.get(t)===1?t:names[i]!);
	const normalized = names.map(s=>s.normalize().toLowerCase());
	const adj = names.map((): number[]=>[]);
	for (const [u,v] of edges) { adj[u]?.push(v); adj[v]?.push(u); }
	const maxDegree=adj.reduce((max,row)=>Math.max(max,row.length),1);
	const baseRadius=names.length>100?5:9;
	function draw() {
		if (panel.hidden) return;
		const needle=query.value.trim().normalize().toLowerCase();
		const pool=center===undefined?names.map((_,i)=>i):[center,...adj[center]!];
		const ids=pool.filter(i=>i===center||normalized[i]?.includes(needle));
		linked.textContent=center===undefined?'Show links':'Show all';
		linked.title=center===undefined?'Show incoming and outgoing links for the selected note':'Restore the previous graph and search';
		const visible=new Set(ids);
		const links=edges.filter(([a,b])=>visible.has(a)&&visible.has(b));
		const large=ids.length>2000||links.length>6000;
		status.textContent=ids.length+' notes · '+links.length+' links'+(large?' · Filter to draw':'');
		svg.replaceChildren();
		list.replaceChildren();
		fit();
		for (const id of ids) {
			const item=button(add(list,'li'),labels[id]!,()=>{
				selected=id;
				explicitlySelected=true;
				if (large) { query.value=names[id]!; draw(); return; }
				refresh();
				const point=points.get(id)!;
				if (Math.abs(point.x-x)>360/zoom||Math.abs(point.y-y)>255/zoom) {
					x=point.x; y=point.y; camera();
				}
			});
			item.title='Highlight '+names[id]+' in the graph. Click the dot to open it.';
			item.dataset.id=String(id);
			item.setAttribute('aria-pressed',String(selected===id));
		}
		list.scrollTop=0;
		panel.toggleAttribute('data-list',large||!ids.length);
		if (!ids.length) add(list,'li','No matching notes. Try another filter.');
		clear.disabled=selected===undefined;
		linked.disabled=selected===undefined;
		refresh=()=>{
			clear.disabled=selected===undefined;
			linked.disabled=selected===undefined;
			list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
			list.querySelector('[data-id="'+selected+'"]')?.setAttribute('aria-pressed','true');
		};
		if (large||!ids.length) return;

		// Keep connected notes together along the spiral.
		const order:number[]=[];
		const visited=new Set<number>();
		for (const id of ids) {
			if (visited.has(id)) continue;
			const queue=[id];
			visited.add(id);
			for (const node of queue) {
				order.push(node);
				for (const n of adj[node]!) if (visible.has(n)&&!visited.has(n)) {visited.add(n);queue.push(n);}
			}
		}
		const points=new Map<number,{x:number;y:number}>();
		order.forEach((id,i)=>{
			const a=i*2.399963;
			const radius=Math.sqrt(i/Math.max(1,order.length-1));
			points.set(id,{x:400+315*radius*Math.cos(a),y:300+240*radius*Math.sin(a)});
		});
		const redraw=new Map<number,Array<()=>void>>();
		for (const [u,v] of links) {
			const line=document.createElementNS(ns,'line');
			svg.append(line);
			const move=()=>{
				const a=points.get(u)!, b=points.get(v)!;
				line.setAttribute('x1',String(a.x)); line.setAttribute('y1',String(a.y));
				line.setAttribute('x2',String(b.x)); line.setAttribute('y2',String(b.y));
			};
			move();
			for (const id of [u,v]) {
				const handlers=redraw.get(id)??[];
				handlers.push(move);redraw.set(id,handlers);
			}
		}
		const front=document.createElementNS(ns,'text');
		front.setAttribute('text-anchor','middle');
		front.setAttribute('aria-hidden','true');
		const pinned=front.cloneNode(false) as SVGTextElement;
		pinned.classList.add('selected-title');
		let hovered:number|undefined, focused:number|undefined;
		function highlight() {
			const id=hovered??focused;
			const active=selected===undefined?undefined:points.get(selected);
			if (active&&selected!==id) {
				pinned.textContent=labels[selected!]!;
				pinned.setAttribute('x',String(active.x));
				pinned.setAttribute('y',String(active.y-17));
				if (!pinned.isConnected) svg.insertBefore(pinned,front.isConnected?front:null);
			} else pinned.remove();
			if (id===undefined) { front.remove(); return; }
			const point=points.get(id)!;
			front.textContent=labels[id]!;
			front.setAttribute('x',String(point.x));
			front.setAttribute('y',String(point.y-17));
			if (!front.isConnected) svg.append(front);
		}
		for (const id of ids) {
			const point=points.get(id)!;
			const group=document.createElementNS(ns,'g');
			group.dataset.id=String(id);
			group.setAttribute('role','link');
			group.setAttribute('aria-label',names[id]!);
			group.setAttribute('tabindex','0');

			const title=document.createElementNS(ns,'title');
			title.textContent=names[id]!+' · Click to select, click again to open';
			const dot=document.createElementNS(ns,'circle');
			dot.setAttribute('r',String(baseRadius*(.5+.75*Math.sqrt(adj[id]!.length/maxDegree))));
			const label=document.createElementNS(ns,'text');
			label.setAttribute('y','-17');
			label.setAttribute('text-anchor','middle');
			label.textContent=labels[id]!.length>27?labels[id]!.slice(0,25)+'…':labels[id]!;
			if (ids.length>24) group.classList.add('compact');
			group.append(title,dot,label);
			group.onpointerenter=()=>{ hovered=id; highlight(); };
			group.onpointerleave=()=>{ hovered=undefined; highlight(); };
			group.onfocus=()=>{ focused=id; highlight(); };
			group.onblur=()=>{ focused=undefined; highlight(); };
			svg.append(group);
			const position=()=>group.setAttribute('transform','translate('+point.x+' '+point.y+')');
			position();
			const visit=()=>{location.href=new URL(urls[id]!,base).href;};
			group.onkeydown=e=>{if(e.key==='Enter')visit();};
			group.onclick=()=>{
				if (dragged) return;
				if (selected===id&&explicitlySelected) { visit(); return; }
				selected=id;
				explicitlySelected=true;
				refresh();
				list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
			};
		}
		const refreshList=refresh;
		refresh=()=>{
			refreshList();
			svg.querySelector('[aria-current]')?.removeAttribute('aria-current');
			svg.querySelector('g[data-id="'+selected+'"]')?.setAttribute('aria-current','true');
			highlight();
		};
		refresh();
		let dragged=false;
		svg.onpointerdown=e=>{
			if (e.button!==0||!e.isPrimary) return;
			const target=e.target instanceof Element?e.target.closest('g[data-id]'):null;
			const matrix=svg.getScreenCTM()?.inverse();
			if (!matrix) return;
			const id=Number(target?.getAttribute('data-id')??-1);
			const point=points.get(id);
			const origin=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix);
			const startX=point?.x??x, startY=point?.y??y;
			dragged=false;
			const capture=target??svg;
			capture.setPointerCapture(e.pointerId);
			svg.onpointermove=move=>{
				if(move.pointerId!==e.pointerId)return;
				if(Math.hypot(move.clientX-e.clientX,move.clientY-e.clientY)>4)dragged=true;
				if(!dragged)return;
				const p=new DOMPoint(move.clientX,move.clientY).matrixTransform(matrix);
				const dx=p.x-origin.x, dy=p.y-origin.y;
				if(point&&target){
					point.x=startX+dx;point.y=startY+dy;
					target.setAttribute('transform','translate('+point.x+' '+point.y+')');
					redraw.get(id)?.forEach(fn=>fn());
					highlight();
				}else{x=startX-dx;y=startY-dy;camera();}
			};
			svg.onlostpointercapture=()=>{svg.onpointermove=null;};
		};
	}
}
