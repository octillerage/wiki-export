import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import LZString from 'lz-string';
import { unzipSync } from 'fflate';
import { drawingSvg } from '../src/drawing.ts';
import { exportZip } from '../tests/node/archive.ts';
import { snapshotVault } from '../src/plan.ts';
import { renderArticle } from '../src/markdown.ts';
import { highlight, safeDiagram, prepareRich } from '../src/rich.ts';
import { safeStyle, localTexture } from '../src/theme.ts';
import { fixture, contents, snapshot } from './export-fixture.mjs';

function article(markdown) {
	return renderArticle({ path: 'A.md', markdown, references: [{link:'Home',target:'Home.md'}] }, new Map([['Home.md','pages/Home.html']]));
}

test('task markers, callouts and tags are static, preserving markup and nested links', () => {
	const html = article('- [x] **Verified** [[Home]]\n  - [ ] Nested #status/new\n- [X] Third\n- [-] Unknown\n\n[ ] plain\n\n> [!Note] Read <script>\n> body\n\n\x60#code\x60');
	assert.equal(html.match(/<input type="checkbox" disabled/g)?.length, 3);
	assert.equal(html.match(/disabled checked/g)?.length, 2);
	assert.match(html, /<strong>Verified<\/strong> <a href="Home.html">Home/);
	assert.match(html, /class="tag">#status\/new/);
	assert.match(html, /<blockquote class="callout" data-callout="note">/);
	assert.match(html, /Read &lt;script&gt;/);
	assert.match(html, /\[-\] Unknown/);
	assert.match(html, /\[ \] plain/);
	assert.match(html, /<code>#code<\/code>/);
	assert.doesNotMatch(html, /<script/);
});

test('MathML supports inline and display TeX, rejects active URLs, and leaves invalid math readable', () => {
	const math = article('Inline $x^2$.\n\n$$\na^2+b^2=c^2\n$$');
	assert.equal(math.match(/<math /g)?.length, 2);
	assert.match(math, /display="block"/);
	assert.match(math, /<msup>/);
	assert.doesNotMatch(article('$\\href{https://example.com}{bad}$'), /href=|<a /);
	assert.match(article('$\\badcommand{x}$'), /badcommand/);
	assert.match(article('\x60$x$\x60'), /<code>\$x\$<\/code>/);
	assert.doesNotMatch(article('Costs $5 and $7'), /<math/);
});

test('only strict diagrams and passive highlighting reach the output', async () => {
	assert.ok(safeDiagram('graph LR\nA --> B'));
	for (const bad of ['graph LR\nclick A "x"', 'graph LR\nA[<img>]', '%%{init:1}%%\ngraph LR', 'graph LR\nA[https://a]']) assert.ok(!safeDiagram(bad));
	const engine = { mermaidAPI: {getConfig: () => ({securityLevel:'loose'})}, render: () => assert.fail() };
	const rich = await prepareRich([{markdown:'~~~mermaid\ngraph LR\nA --> B\n~~~'}], new AbortController().signal, undefined, engine);
	assert.equal(rich.diagrams.size, 0);
	const prism = {languages:{js:{}},tokenize: () => [{type:'keyword',content:'<script>'}]};
	assert.equal(highlight(prism,'abc','js'), '<span class="token keyword">&lt;script&gt;</span>');
	assert.equal(highlight(prism,'abc','unknown'), '');
	assert.equal(safeStyle('image-set("https://example.org")'), false);
	assert.ok(safeStyle('repeating-linear-gradient(0deg, transparent 0px, #eee 20px)'));
});

const scene = JSON.stringify({type:'excalidraw',elements:[
	{type:'rectangle',x:10,y:10,width:220,height:90,strokeColor:'url(https://evil.example)'},
	{type:'arrow',x:30,y:20,width:100,height:0,points:[[0,0],[100,0]]},
	{type:'text',x:30,y:50,width:120,height:20,text:'<script> Test'},
	{type:'text',isDeleted:true,text:'Hidden'},
]});
const packed = '---\nexcalidraw-plugin: parsed\n---\n## Drawing\n~~~compressed-json\n' + LZString.compressToBase64(scene) + '\n~~~';

test('compressed and JSON drawings render static graphics without active content', () => {
	const svg = drawingSvg(scene);
	assert.match(svg, /<polyline/);
	assert.match(svg, /&lt;script&gt; Test/);
	assert.doesNotMatch(svg, /<script|https:|Hidden|url\(/);
	assert.equal(drawingSvg(packed), svg);
	assert.equal(drawingSvg('~~~json\n'+scene+'\n~~~'), svg);
	assert.equal(drawingSvg('bad scene'), '');
});

test('ZIP preserves unlinked media, PDF links, compressed and standalone drawings and original source bytes', async t => {
	const {root,vault} = await fixture(t);
	const files = {'Home.md':'![[Plan.excalidraw]] ![[Book.pdf]]\n\n![[Other]]','Plan.excalidraw.md':packed,
		'Other.md':'Example <iframe> **bold**', 'Raw.excalidraw':scene,'Book.pdf':'%PDF-1.7','Photo #1.jpg':'pixels','notes.tmp':'skip'};
	for (const [name,data] of Object.entries(files)) await writeFile(join(vault,name),data);
	const before = await contents(vault);
	const graph = await snapshotVault({
		vault:{getFiles: () => Object.keys(files).map(path => ({path})),cachedRead: async f => files[f.path]},
		metadataCache:{getFileCache:f=> f.path==='Home.md'?{embeds:['Plan.excalidraw','Book.pdf','Other'].map(link=>({link}))}:{},
			getFirstLinkpathDest:link=>({path:link==='Book.pdf'?link:link+'.md'})},
	});
	const path = join(root,'Drawing.zip');
	await exportZip(vault,path,graph,'Drawings');
	const entries = unzipSync(await readFile(path));
	const get = p=>Buffer.from(entries[p]).toString();
	assert.equal(get('assets/Photo #1.jpg'),'pixels');
	assert.equal(get('assets/Book.pdf'),'%PDF-1.7');
	assert.equal(get('assets/Raw.excalidraw'),scene);
	assert.equal(get('sources/Plan.excalidraw.md'),packed);
	assert.match(get('drawings/Plan.excalidraw.md.svg'), /<svg/);
	assert.match(get('drawings/Raw.excalidraw.svg'), /<svg/);
	assert.match(get('pages/Home.html'), /src="\.\.\/drawings\/Plan.excalidraw.md.svg"/);
	assert.match(get('pages/Home.html'), /class="pdf" href="\.\.\/assets\/Book.pdf"/);
	assert.match(get('pages/Home.html'), /Example &lt;iframe&gt; <strong>bold<\/strong>/);
	assert.match(get('Files.html'), /Photo%20%231.jpg/);
	assert.doesNotMatch(get('reader.js'), /compressed-json/);
	assert.ok(entries['assets/notes.tmp']); assert.ok(entries['file-pages/notes.tmp.html']);
	assert.deepEqual(await contents(vault),before);
});

test('textures reuse only planned vault images and never copy a remote or arbitrary local address', () => {
	const assets = new Map([['app://local/note.png','assets/A%20B/note.png'],['file:///escape','assets/../outside']]);
	assert.equal(localTexture('url("app://local/note.png?123")',assets), 'url("assets/A%20B/note.png")');
	for (const url of ['https://example.org/a','file:///escape','file:///secret','data:text/html,hello']) {
		assert.equal(localTexture('url("' + url + '")',assets), '');
	}
});

test('PDF pages scroll from the requested page, downloads retain bytes, and ordinary links stay links', async t => {
	const {root, vault} = await fixture(t);
	const graph = snapshot(['Guides/Manual'], ['Field Manual.pdf','diagram.png']);
	const bytes = Buffer.alloc(130000, 173);
	await writeFile(join(vault,'Field Manual.pdf'), bytes);
	graph.notes[0].markdown = '![[Field Manual.pdf#page=2]] [[Field Manual.pdf]] ![[diagram.png]]';
	graph.notes[0].references = [
		{link:'Field Manual.pdf#page=2',target:'Field Manual.pdf',embedded:true},
		{link:'Field Manual.pdf',target:'Field Manual.pdf',embedded:false},
		{link:'diagram.png',target:'diagram.png',embedded:true},
	];
	const path = join(root, 'Manual.zip');
	const pdf = async function* () {
		for (let i=1;i<=3;i++) yield {width:500,height:600,bytes:Uint8Array.of(i)};
	};
	await exportZip(vault, path, graph, 'Manual','',undefined,{diagrams:new Map(),pdf});
	const entries = unzipSync(await readFile(path));
	const text = key => Buffer.from(entries[key]).toString();
	const article = text('pages/Guides/Manual.html');
	assert.match(article, /data-page="2"/);
	assert.equal(article.match(/class="pdf-pages"/g).length,1);
	assert.equal(article.match(/loading="lazy"/g).length,3);
	assert.match(article, /href="\.\.\/\.\.\/assets\/Field%20Manual.pdf#page=2"/);
	for (const html of [article,text('Files.html')]) {
		assert.match(html,/download href="[^"]+Field%20Manual.pdf">Download PDF/);
		assert.match(html,/download href="[^"]+diagram.png">Download image/);
	}
	const chunks = [...text('downloads/0.html').split('<pre hidden>')[1].split('</pre>')[0].matchAll(/^([A-Za-z0-9+/=]+)$/gm)].map(match=>Buffer.from(match[1],'base64'));
	assert.deepEqual(Buffer.concat(chunks),bytes);
	assert.deepEqual(Buffer.from(entries['assets/Field Manual.pdf']),bytes);
});

test('large Excalidraw connectors with negative offsets stay inside the preview',()=>{
	const file=JSON.stringify({elements:[{type:'line',x:10,y:30,width:7000,height:3000,points:[[0,0],[-7000,-3000]]}]});
	assert.match(drawingSvg('\uFEFF'+file),/viewBox="-7010 -2990 7040 3040"/);
});

test('native drawing exports take priority and preserve editable sources',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Plan.excalidraw'],['Board.excalidraw']);
	const local=scene.replace('url(https://evil.example)','#123456');
	const packedLocal=packed.replace(LZString.compressToBase64(scene),LZString.compressToBase64(local));
	graph.notes[0].markdown=packedLocal;
	await writeFile(join(vault,'Board.excalidraw'),local);
	const calls=[];
	const rich={diagrams:new Map(),drawingWarnings:[],renderDrawing:async path=>{
		calls.push(path);
		return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>';
	}};
	const target=join(root,'Native.zip');
	await exportZip(vault,target,graph,'Native','',undefined,rich);
	const zip=unzipSync(await readFile(target));
	assert.deepEqual(calls,['Plan.excalidraw.md','Board.excalidraw']);
	assert.deepEqual(rich.drawingWarnings,[]);
	for(const name of calls) assert.match(Buffer.from(zip['drawings/'+name+'.svg']).toString(),/M0 0L10/);
	assert.equal(Buffer.from(zip['sources/Plan.excalidraw.md']).toString(),packedLocal);
	assert.equal(Buffer.from(zip['assets/Board.excalidraw']).toString(),local);
});

test('remote drawing references never reach the native renderer, including compressed scenes',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Plan.excalidraw'],['Board.excalidraw']);
	graph.notes[0].markdown=packed;
	await writeFile(join(vault,'Board.excalidraw'),scene);
	const calls=[];
	await exportZip(vault,join(root,'Offline.zip'),graph,'Offline','',undefined,
		{diagrams:new Map(),drawingWarnings:[],renderDrawing:async path=>{calls.push(path);return '';}});
	assert.deepEqual(calls,[]);
});

test('saved preview, embedded raster fallback and unreadable drawings are reported separately',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Plan.excalidraw'],['Board.excalidraw','Board.excalidraw.png','diagram.png','Broken.excalidraw']);
	graph.notes[0].references=[{link:'diagram.png',target:'diagram.png',embedded:true}];
	graph.notes[0].markdown='## Embedded Files\nasset1: [[diagram.png]]\n## Drawing\n~~~json\n'+JSON.stringify({elements:[{type:'image',fileId:'asset1',width:18,height:16,x:0,y:0}]})+'\n~~~';
	await writeFile(join(vault,'Board.excalidraw'),scene);
	await writeFile(join(vault,'Board.excalidraw.png'),'saved');
	await writeFile(join(vault,'Broken.excalidraw'),'invalid');
	const rich={diagrams:new Map(),drawingWarnings:[],renderDrawing:async()=>{throw new Error('Unavailable');}};
	const target=join(root,'Saved.zip');
	await exportZip(vault,target,graph,'Saved','',undefined,rich);
	const zip=unzipSync(await readFile(target));
	assert.match(Buffer.from(zip['Files.html']).toString(),/data-view-image href="assets\/Board.excalidraw.png"/);
	assert.match(Buffer.from(zip['drawings/Plan.excalidraw.md.svg']).toString(),/data:image\/png;base64,AQID/);
	assert.equal(rich.drawingWarnings.length,3);
	assert.match(rich.drawingWarnings.join(' '),/No preview available/);
});

test('note tables get a focusable overflow container',()=>{
	assert.match(article('|Header #1|\n|---|\n|ok|'),/<div class="note-table" tabindex="0"[^>]*><table>[\s\S]*Header #1[\s\S]*<\/table><\/div>/);
});

test('PDF ink accepts saturated colors and ignores transparent pixels',async()=>{
	const {hasInk}=await import('../tests/node/pdf.ts');
	const ink=(data)=>hasInk({getImageData:()=>({data})},1,1);
	assert.equal(ink([255,0,0,255]),true);
	assert.equal(ink([0,0,0,0]),false);
	assert.equal(ink([255,255,255,255]),false);
});

test('drawing uses requested PDF page below annotation',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Plan.excalidraw'],['scan.pdf']);
	graph.notes[0].markdown='## Embedded Files\nlayer: [[scan.pdf#page=2|Scan]]\n## Drawing\n~~~json\n'+JSON.stringify({elements:[{type:'image',fileId:'layer',width:18,height:16,x:0,y:0},{type:'rectangle',width:8,height:6,x:2,y:1}]})+'\n~~~';
	await writeFile(join(vault,'scan.pdf'),'mock');
	const requested=[];
	const rich={diagrams:new Map(),drawingWarnings:[],pdf:async function*(_,signal,page){
		requested.push(page);
		yield {width:18,height:16,bytes:Uint8Array.of(1,2,3)};
	}};
	const target=join(root,'Saved.zip');
	await exportZip(vault,target,graph,'Saved','',undefined,rich);
	const zip=unzipSync(await readFile(target));
	assert.deepEqual(requested,[2,undefined]);
	assert.match(Buffer.from(zip['file-pages/scan.pdf.html']).toString(), /pdf\/1\/1.jpg/);
	assert.match(Buffer.from(zip['drawings/Plan.excalidraw.md.svg']).toString(),/data:image\/jpeg;base64,AQID[\s\S]*<rect/);
});

test('disk scan skips config and hidden folders while including standalone files',async t=>{
	const {vault}=await fixture(t);
	const {mkdir}=await import('node:fs/promises');
	const {diskMedia}=await import('../tests/node/media.ts');
	for(const folder of ['.hidden','prefs','Drop']){
		await mkdir(join(vault,folder));
		await writeFile(join(vault,folder,'test.PDF'),'mock');
	}
	await writeFile(join(vault,'Drop','never.exe'),'mock');
	const files=await diskMedia(vault,'prefs',new AbortController().signal);
	assert.deepEqual(files.filter(path=>/test.PDF|never.exe/.test(path)).sort(),['Drop/never.exe','Drop/test.PDF']);
});

test('blank PDF retries are bounded and preserve page count',async t=>{
	const {vault}=await fixture(t);
	const {rasterize}=await import('../tests/node/pdf.ts');
	const file=join(vault,'blank.pdf');
	await writeFile(file,'mock');
	let opens=0,closed=0;
	const requests=[];
	const lib={getDocument({maxImageSize}){
		opens++;
		return {destroy:async()=>{closed++;},promise:Promise.resolve({numPages:50,getPage:async number=>{requests.push([maxImageSize,number]);return ({
			getViewport:()=>({width:1,height:1}),cleanup(){},render:()=>({promise:Promise.resolve()})
		});}})};
	}};
	const previous=globalThis.createEl;
	t.after(()=>{if(previous)globalThis.createEl=previous;else delete globalThis.createEl;});
	globalThis.createEl=()=>({getContext:()=>({fillRect(){},getImageData:()=>({data:[255,255,255,255]})}),toBlob:done=>done(new Blob(['mock']))});
	const pages=[];
	for await(const page of rasterize(lib,file,new AbortController().signal)) pages.push(page.blank);
	assert.deepEqual(pages,Array(50).fill(true));
	assert.equal(requests.length,53);
	assert.deepEqual(requests.filter(([limit])=>limit===32000000).map(([,page])=>page),[1,2,3]);
	assert.deepEqual(requests.filter(([limit])=>limit===64000000).map(([,page])=>page),Array.from({length:50},(_,i)=>i+1));
	assert.equal(opens,2);
	assert.equal(closed,opens);
});

test('real note renderer numbers tables locally and preserves cell markup',()=>{
	const table='|Header #1|Value|\n|---|---:|\n|A\\|B|[[Home]] and \x60code\x60|';
	const html=article(table+'\n\n'+table);
	assert.deepEqual([...html.matchAll(/aria-label="Table (\d+)"/g)].map(m=>m[1]),['1','2']);
	assert.match(html,/<td>A\|B<\/td>/);
	assert.match(html,/<td style="text-align:right"><a href="Home.html">Home<\/a> and <code>code<\/code>/);
	assert.match(article(table),/aria-label="Table 1"/);
});

test('PDF ink scan checks the final partial stripe without reading past the page',async()=>{
	const {hasInk}=await import('../tests/node/pdf.ts');
	const calls=[];
	const context={getImageData(x,y,w,h){
		calls.push([x,y,w,h]);
		return {data:y===64 ? [0,0,255,255] : new Uint8ClampedArray(w*h*4)};
	}};
	assert.equal(hasInk(context,1,65),true);
	assert.deepEqual(calls,[[0,0,1,64],[0,64,1,1]]);
});

test('two background pages use resolved IDs in scene order over stale scene data',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Layer.excalidraw'],['scan.pdf']);
	const image=fileId=>({type:'image',fileId,x:0,y:0,width:10,height:10});
	const scene={elements:[image('b'),image('a')],files:{a:{dataURL:'data:image/jpeg;base64,AAAA'}}};
	graph.notes[0].markdown='## Embedded Files\na: [[scan.pdf#page=1]]\nb: [[scan.pdf#page=2]]\n## Drawing\n~~~json\n'+JSON.stringify(scene)+'\n~~~';
	await writeFile(join(vault,'scan.pdf'),'mock');
	const target=join(root,'layers.zip');
	const rich={diagrams:new Map(),drawingWarnings:[],pdf:async function*(_,signal,n){
		yield {width:10,height:10,bytes:Uint8Array.of(n,n,n)};
	}};
	await exportZip(vault,target,graph,'Test','',undefined,rich);
	const svg=Buffer.from(unzipSync(await readFile(target))['drawings/Layer.excalidraw.md.svg']).toString();
	assert.deepEqual([...svg.matchAll(/data:image\/jpeg;base64,(\w+)/g)].map(m=>m[1]),['AgIC','AQEB']);
});

test('standalone drawings accept inline raster backgrounds but not raw PDF data URLs',()=>{
	const scene=dataURL=>JSON.stringify({
		elements:[{type:'image',fileId:'card',x:0,y:0,width:40,height:60}],
		files:{card:{dataURL}}
	});
	assert.match(drawingSvg(scene('data:image/jpeg;base64,AQID')),/<image href="data:image\/jpeg;base64,AQID"/);
	assert.equal(drawingSvg(scene('data:application/pdf;base64,JVBERg==')),'');
});

test('50 scanned cards recover beyond page three and cancel cleanly at 25',async t=>{
	const {vault}=await fixture(t);
	const {rasterize,hasInk}=await import('../tests/node/pdf.ts');
	const file=join(vault,'cards.pdf');
	await writeFile(file,'mock');
	const requests=[],closed=[],viewports=[];
	let pixel=255;
	const lib={getDocument({maxImageSize:limit}){
		return {destroy:async()=>closed.push(limit),promise:Promise.resolve({numPages:50,getPage:async n=>{
			requests.push([limit,n]);
			return {
				getViewport:({scale})=>({width:288*scale,height:432*scale}),
				render(){pixel=limit===64000000 ? 0 : 255;return {promise:Promise.resolve()};},
				cleanup(){}
			};
		}})};
	}};
	const previous=globalThis.createEl;
	t.after(()=>{if(previous) globalThis.createEl=previous;else delete globalThis.createEl;});
	globalThis.createEl=()=>({
		getContext:()=>({fillRect(){},getImageData:()=>({data:[pixel,pixel,pixel,255]})}),
		toBlob(done){viewports.push([this.width,this.height]);done(new Blob(['jpeg']));}
	});
	for(const gray of [249,250,254]){
		assert.equal(hasInk({getImageData:()=>({data:[gray,gray,gray,255]})},1,1),gray===249);
	}
	const pages=[];
	for await(const image of rasterize(lib,file,new AbortController().signal)) pages.push(image.blank);
	assert.deepEqual(pages,Array(50).fill(false));
	assert.equal(requests.length,100);
	assert.deepEqual(closed,[64000000,32000000]);
	assert.deepEqual(viewports[0],[1267,1900]);
	requests.length=closed.length=0;
	const control=new AbortController();
	const iterator=rasterize(lib,file,control.signal);
	for(let n=1;n<=25;n++) assert.equal((await iterator.next()).done,false);
	control.abort();
	await assert.rejects(iterator.next(),{name:'AbortError'});
	assert.equal(requests.at(-1)[1],25);
	assert.deepEqual(closed,[64000000,32000000]);
});

test('blank page ranges and missing renderer warning preserve the original PDF',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Home'],['scan.pdf']);
	await writeFile(join(vault,'scan.pdf'),'original');
	graph.notes[0].markdown='![[scan.pdf]]';
	graph.notes[0].references=[{link:'scan.pdf',target:'scan.pdf',embedded:true}];
	for(const available of [true,false]){
		const target=join(root,String(available)+'.zip');
		const rich={diagrams:new Map(),drawingWarnings:[]};
		if(available) rich.pdf=async function*(){
			for(let i=1;i<=10;i++)yield {width:1,height:1,bytes:Uint8Array.of(i),blank:[1,2,3,7,9,10].includes(i)};
		};
		await exportZip(vault,target,graph,'Test','',undefined,rich);
		assert.equal(rich.drawingWarnings.length,1);
		assert.match(rich.drawingWarnings[0],available?/1-3, 7, 9-10/:/renderer unavailable/);
		assert.equal(Buffer.from(unzipSync(await readFile(target))['assets/scan.pdf']).toString(),'original');
	}
});

test('newer PDF invalidates saved drawing, blank layer keeps the annotation',async t=>{
	const {root,vault}=await fixture(t);
	const {utimes}=await import('node:fs/promises');
	const graph=snapshot(['Board.excalidraw'],['Board.png','cards.pdf']);
	const note=graph.notes[0];
	note.references=[{link:'cards.pdf#page=4',target:'cards.pdf',embedded:true}];
	note.markdown='## Embedded Files\nbg: [[cards.pdf#page=4]]\n## Drawing\n~~~json\n'+JSON.stringify({elements:[
		{type:'image',fileId:'bg',x:0,y:0,width:10,height:10},
		{type:'rectangle',x:1,y:2,width:7,height:8}
	]})+'\n~~~';
	for(const [i,file] of [note.path,'Board.png','cards.pdf'].entries()){
		const name=join(vault,file);
		await writeFile(name,'mock');
		await utimes(name,1600000000,1600000000+i*100);
	}
	const rich={diagrams:new Map(),drawingWarnings:[],pdf:async function*(){
		yield {width:10,height:10,bytes:Uint8Array.of(1),blank:true};
	}};
	const target=join(root,'drawing.zip');
	await exportZip(vault,target,graph,'Test','',undefined,rich);
	const zip=unzipSync(await readFile(target));
	assert.match(Buffer.from(zip['drawings/Board.excalidraw.md.svg']).toString(),/<rect width="7" height="8"/);
	assert.match(rich.drawingWarnings.join(' '),/Blank preview for PDF layer cards.pdf page 4/);
});

test('drawing crops use local coordinates and preserve mirrored image bounds',()=>{
	const item={type:'image',fileId:'a',x:40,y:50,width:100,height:80,scale:[-1,1]};
	const svg=crop=>drawingSvg(JSON.stringify({elements:[{...item,crop}]}),{a:{dataURL:'data:image/png;base64,AQID'}});
	const crop={x:10,y:20,width:100,height:80,naturalWidth:400,naturalHeight:300};
	assert.match(svg(crop),/translate\(100 0\) scale\(-1 1\)/);
	assert.match(svg(crop),/viewBox="10 20 100 80"/);
	assert.doesNotMatch(svg({...crop,x:350}),/<svg overflow/);
});

test('standalone Windows shares preserve both leading slashes without linking to the network',()=>{
	const path="\\\\netapp\\team\\Data & Charts";
	const html=article(path);
	assert.ok(html.includes("\\\\netapp\\team\\Data &amp; Charts"));
	assert.match(html,/class="copy-path"/);
	assert.doesNotMatch(html,/href=|src=/);
	assert.doesNotMatch(article('~~~text\n'+path+'\n~~~'),/class="copy-path"/);
	assert.doesNotMatch(article("\\\\server\\share\\..\\path"),/class="copy-path"/);
});

test('drawing background lookup refuses ambiguous basename without metadata',async t=>{
	const {root,vault}=await fixture(t);
	const {mkdir}=await import('node:fs/promises');
	for(const folder of ['East','West']){
		await mkdir(join(vault,folder));
		await writeFile(join(vault,folder,'map.pdf'),'mock');
	}
	const graph=snapshot(['View.excalidraw'],['East/map.pdf','West/map.pdf']);
	graph.notes[0].markdown='## Embedded Files\nbg: [[map.pdf#page=2]]\n## Drawing\n~~~json\n'+JSON.stringify({elements:[{type:'image',fileId:'bg',width:10,height:10,x:0,y:0}]})+'\n~~~';
	const requested=[];
	const rich={diagrams:new Map(),drawingWarnings:[],pdf:async function*(path,signal,page){
		requested.push([path,page]);
		yield {width:10,height:10,bytes:Uint8Array.of(1)};
	}};
	await exportZip(vault,join(root,'ambiguous.zip'),graph,'Test','',undefined,rich);
	assert.deepEqual(requested.map(([,page])=>page),[undefined,undefined]);
	assert.match(rich.drawingWarnings.join(' '),/Unresolved PDF layer/);
	graph.notes[0].references=[{link:'map.pdf#page=2',target:'West/map.pdf',embedded:false}];
	await exportZip(vault,join(root,'resolved.zip'),graph,'Test','',undefined,rich);
	assert.deepEqual(requested.filter(([,page])=>page!==undefined),[[join(vault,'West','map.pdf'),2]]);
});

test('hide generator comments while preserving literal code examples',()=>{
	const html=article('<!-- Generated by mini/vault.mjs -->\n\nBefore<!-- hidden -->after\n\n\x60<!-- sample -->\x60');
	assert.doesNotMatch(html,/Generated|hidden/);
	assert.match(html,/Beforeafter/);
	assert.match(html,/&lt;!-- sample --&gt;/);
});
