import { makeIndex, lookup } from '../src/reader.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { findHome, exportInfo } from '../src/home.ts';
import { renderPages } from '../src/render.ts';
import { snapshot } from './export-fixture.mjs';

test('home resolution favors explicit markers, configured paths, and root notes before nested names', () => {
	const {notes} = snapshot(['Books/Home','Courses/Home','README','MOC/Home','Books/README']);
	assert.equal(findHome(notes, 'Coastal Atlas').path,'README.md');
	assert.equal(findHome(notes, 'Coastal Atlas','Books/Home').path,'Books/Home.md');
	notes[1].metadata = {frontmatter:{'wiki-home':true}};
	assert.equal(findHome(notes, 'Coastal Atlas','Books/Home').path,'Courses/Home.md');
	notes[0].metadata = notes[1].metadata;
	assert.equal(findHome(notes, 'Coastal Atlas','../outside').path,'README.md');
	assert.equal(findHome(snapshot(['Guides/Home','Index','hOmE','README']).notes,'v').path,'hOmE.md');
	assert.equal(findHome(snapshot(['Guides/Home','Other']).notes,'v').path,'Guides/Home.md');
	assert.equal(findHome(snapshot(['Books/Home','Courses/Home']).notes,'v'),undefined);
	assert.equal(findHome([], 'v'),undefined);
});

test('home uses the correct relative links, keeps the file catalog off-page and isolates metadata', () => {
	const graph = snapshot(['Docs/Home','Docs/Test'],['image.png']);
	graph.notes[0].markdown = 'Welcome [[Test]] ![[image.png]]';
	graph.notes[0].references = [{link:'Test',target:'Docs/Test.md'},{link:'image.png',target:'image.png'}];
	const app = {
		plugins:{ manifests:{sample:{name:'A <B>',version:'1.2',dir:'private'},other:{name:'Other',version:'3'}},enabledPlugins:new Set(['sample']) },
		internalPlugins:{plugins:{search:{enabled:true}}},
	};
	const info = exportInfo(app,{name:'Wiki Export',version:'0.2.0'},'1.15.1',undefined,new Date('2026-06-05T12:34:56Z'));
	const pages = new Map([...renderPages(graph,'A & B','nonce',{info,diagrams:new Map()})].map(p=>[p.path,p.html]));
	const home = pages.get('Open Wiki.html');
	assert.match(home,/Welcome <a href="pages\/Docs\/Test.html"/);
	assert.match(home,/src="assets\/image.png"/);
	assert.doesNotMatch(home.replace(/<template\b[^>]*>[\s\S]*?<\/template>/g,''),/<h2>Files|Community plugins|<li>/);
	assert.match(pages.get('Files.html'),/assets\/image.png/);
	const deep = pages.get('pages/Docs/Test.html');
	assert.match(deep,/href="\.\.\/\.\.\/Open%20Wiki.html">A &amp; B<\/a><\/header>/);
	assert.match(deep,/href="\.\.\/\.\.\/About.html"/);
	const about = pages.get('About.html');
	for (const text of ['Wiki Export 0.2.0','Obsidian 1.15.1','A &lt;B&gt; 1.2 · Enabled','Other 3 · Disabled','search · Enabled']) assert.ok(about.includes(text),text);
	assert.doesNotMatch(about,/private/);
	assert.match(about,/Created with Obsidian/);
	assert.match(about,/>View Wiki Export on GitHub<\/a>/);
	assert.doesNotMatch(about,/Offline wiki|↗/);
	assert.ok(about.includes('href="https://github.com/octillerage/wiki-export" target="_blank" rel="noopener noreferrer"'));
	assert.ok(about.includes('Advanced search') && about.indexOf('Advanced search') < about.indexOf('Core plugins'));
	assert.ok(about.includes('<details class="wa-panel">'));
	assert.ok(about.includes('<time datetime="2026-06-05T12:34:56.000Z">' + info.exportedLocal + '</time>'));
	assert.match(info.exportedLocal,/GMT/);
	assert.doesNotMatch(deep,/Created with Obsidian/i);
});

test('ambiguous vault opens with search instructions and a bounded homepage', () => {
	const graph = snapshot(['A/Home','B/Home'], Array.from({length:5000},(_,i)=>'image'+i+'.jpg'));
	const home = renderPages(graph,'Library','nonce').next().value.html;
	assert.ok(home.length < 2000);
	assert.match(home,/Search this vault/);
	assert.doesNotMatch(home,/image4999/);
});

test('Angular-style Dataview table uses resolved backlinks and local days in file order', () => {
	const graph = snapshot(['MOC/Angular','Z & A','Guides/Sample']);
	const [moc, late, early] = graph.notes;
	moc.markdown = '## Linked Notes\n~~~dataview\nTABLE \n\tdateformat(file.cday, "yyyy-MM-dd") AS Created,\n\tdateformat(file.mday, "yyyy-MM-dd") AS Modified\n\tFROM [[Angular]] \n\tSORT file.cday ASC\n~~~';
	early.created = new Date(2020, 0, 7).getTime();
	early.modified = late.created = new Date(2025, 3, 4).getTime();
	graph.backlinks.set(moc.path,new Set([late.path, early.path]));
	const page = () => [...renderPages(graph,'Test','nonce')].find(p=>p.path==='pages/MOC/Angular.html').html;
	const html = page();
	assert.match(html, /<table class="linked-notes">/);
	assert.match(html, /href="\.\.\/Guides\/Sample.html">Sample<\/a><\/td><td>2020-01-07<\/td><td>2025-04-04/);
	assert.match(html, /href="\.\.\/Z%20%26%20A.html">Z &amp; A/);
	assert.ok(html.indexOf('Sample') < html.indexOf('Z &amp; A'));
	assert.doesNotMatch(html, /dateformat/);
	moc.markdown = moc.markdown.replace('[[Angular]]','[[Different]]');
	assert.match(page(), /language-dataview/);
	moc.markdown = '~~~dataviewjs\nalert(1)\n~~~';
	assert.match(page(), /language-dataviewjs/);
});

test('cached frontmatter becomes read-only properties, with no remote banner or repeated heading', () => {
	const graph = snapshot(['MOC/Angular']);
	const note = graph.notes[0];
	note.markdown = '---\r\ntemplate: moc\r\n---\r\n![tp.web.random_picture](https://images.unsplash.com/x)\r\n\r\n# Angular\r\nBody\n\n---\nAfter';
	note.metadata = {frontmatter:{template:'moc', aliases:['<script>'],position:{start:0}}};
	for (const page of [...renderPages(graph,'vault','nonce')].filter(p=>p.path==='Open Wiki.html'||p.path.startsWith('pages/'))) {
		assert.match(page.html, /<details class="properties"><summary>Properties<\/summary>/);
		assert.doesNotMatch(page.html, /<dt>template/);
		assert.match(page.html, /&lt;script&gt;/);
		assert.match(page.html, /<hr>/);
		assert.equal(page.html.match(/<h1 /g).length,1);
		assert.doesNotMatch(page.html, /template: moc|random_picture|unsplash|<dt>position|Add property/);
	}
});

test('editor-only properties do not create a panel or search hits and literal examples survive', () => {
	const graph = snapshot(['Angular']);
	const note = graph.notes[0];
	note.markdown = '---\ntemplate: moc\nwiki-home: true\n---\n![tp.web.random_picture](https://example.org/placeholder)\n\n# Angular\n\n~~~yaml\ntemplate: example\n~~~\n\n![Meaningful caption](https://example.org/photo)';
	note.metadata = {frontmatter:{template:'moc','wiki-home':true}};
	const page = () => renderPages(graph,'vault','nonce').next().value.html;
	assert.doesNotMatch(page(),/Properties|random_picture|wiki-home/);
	assert.match(page(),/template: example/);
	assert.match(page(),/Meaningful caption/);
	note.metadata.frontmatter.status = 'Approved';
	assert.match(page(),/<dt>status<\/dt><dd>Approved<\/dd>/);
	const index = makeIndex(graph.notes)[2];
	assert.deepEqual(lookup(index,'moc').ids,[]);
	assert.deepEqual(lookup(index,'approved').ids,[0]);
});

test('a saved path overrides automatic choices until cleared, missing or a drawing', () => {
	const graph = snapshot(['Home','A/Home','B/Home','Map.excalidraw']);
	graph.notes[1].metadata = {frontmatter:{'wiki-home':true}};
	graph.notes[2].markdown = 'Selected landing page';
	const info = exportInfo({}, {name:'Wiki Export',version:'0.2.1'}, '1.15.1','B/Home.md');
	assert.match(renderPages(graph,'Vault','nonce',{info,diagrams:new Map()}).next().value.html,/Selected landing page/);
	for (const path of ['',undefined,'Gone.md','Map.excalidraw.md']) {
		assert.equal(findHome(graph.notes,'Vault','Home.md',path).path,'A/Home.md');
	}
});

test('About shows the active color scheme alongside the vault theme',()=>{
	for (const mode of ['Dark','Light']) {
		const profile={theme:'Default',palette:{Mode:mode},appearance:{},manifest:{},files:{},community:[],requirements:{},snippets:[],manual:[],notes:[]};
		const pages=[...renderPages(snapshot(),'Vault','nonce',{profile,diagrams:new Map()})];
		assert.ok(pages.find(p=>p.path==='About.html').html.includes('Theme: Default '+mode));
	}
});

test('a unique root Benchmark Home beats a nested default but respects user choices',()=>{
	const {notes}=snapshot(['00 Benchmark Home','Guides/Home','Other']);
	assert.equal(findHome(notes,'AI Benchmarking Vault').path,'00 Benchmark Home.md');
	assert.equal(findHome(notes,'v','Other').path,'Other.md');
	assert.equal(findHome(notes,'v','Other','Guides/Home.md').path,'Guides/Home.md');
	assert.equal(findHome(snapshot(['00 Benchmark Home','02 Team Home']).notes,'v'),undefined);
});
