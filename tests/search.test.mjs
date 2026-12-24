import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { searchRows } from '../src/search.ts';
import { exportZip } from '../tests/node/archive.ts';
import { fixture, snapshot } from './export-fixture.mjs';

test('full search preserves paths, aliases, and nested tags without indexing code as tags', () => {
	const graph = snapshot(['One/A + B','Two/A + B']);
	const note = graph.notes[0];
	note.metadata = {frontmatter:{tags:['Books','#books','Code/TS'], aliases:['Alternate']}};
	note.markdown = '---\nprivate: absent\n---\n# A + B\nLinks [[Guide|published page]] #Code/TS #日本語 #123 \u0060#inline\u0060\n~~~\n#fenced\n~~~';
	const [a,b] = searchRows(graph.notes);
	assert.deepEqual(a.tags,['books','code/ts','日本語']);
	assert.equal(a.aliases,'Alternate');
	assert.equal(a.url,'pages/One/A%20%2B%20B.html');
	assert.equal(a.title,b.title);
	assert.notEqual(a.folder,b.folder);
	assert.match(a.body,/published page/);
	assert.doesNotMatch(a.body,/private|absent/);
});

test('drawing data and template banners stay out of previews',()=>{
	const graph=snapshot(['Mindmap.excalidraw','Note']);
	graph.notes[0].markdown='Text\n# Drawing\ncompressed-json\nHIDDEN';
	graph.notes[1].markdown='![tp.web.random_picture](https://example.org/image)\nVisible';
	const rows=searchRows(graph.notes);
	assert.equal(rows[0].body,'Text');
	assert.equal(rows[1].body,'Visible');
});

test('search is a separate offline document and index in ZIP exports',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Folder/Article']);
	graph.notes[0].markdown='Unique phrase </script><script>unexpected()</script> #Topic';
	const file=join(root,'Search.zip');
	await exportZip(vault,file,graph,'Search example');
	const entries=unzipSync(await readFile(file));
	const text=name=>Buffer.from(entries[name]).toString();
	assert.match(text('Search.html'),/nonce="[^"]+" src="search.js"/);
	assert.doesNotMatch(text('Search.html'),/src="reader.js"/);
	assert.match(text('search.js'),/Unique phrase/);
	assert.doesNotMatch(text('search.js'),/<\/script>/i);
	assert.match(text('reader.js'),/Search.html/);
	assert.doesNotMatch(text('reader.js'),/Unique phrase/);
	assert.doesNotMatch(text('pages/Folder/Article.html'),/src=".*search.js"/);
});
