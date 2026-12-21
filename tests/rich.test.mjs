import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import LZString from 'lz-string';
import { unzipSync } from 'fflate';
import { drawingSvg } from '../src/drawing.ts';
import { exportZip } from '../src/archive.ts';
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
	assert.ok(!entries['assets/notes.tmp']);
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
	const chunks = [...text('downloads/0.js').matchAll(/"([A-Za-z0-9+/=]+)"/g)].map(match=>Buffer.from(match[1],'base64'));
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
	graph.notes[0].markdown=packed;
	await writeFile(join(vault,'Board.excalidraw'),scene);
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
	assert.equal(Buffer.from(zip['sources/Plan.excalidraw.md']).toString(),packed);
	assert.equal(Buffer.from(zip['assets/Board.excalidraw']).toString(),scene);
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
