import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { exportZip } from '../tests/node/archive.ts';
import { fixture, snapshot } from './export-fixture.mjs';

test('an extracted wiki resolves Unicode, spaces and reserved URL characters below its new root', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root, 'Portable.zip');
	const graph = snapshot(['Home', 'A B/Guide #1', '日本語/入口'], ['diagram.png']);
	await exportZip(vault, path, graph, 'Portable');
	const zip = unzipSync(await readFile(path));
	const names = Object.keys(zip);
	assert.equal(names.filter(name => name.endsWith('.html') && !name.startsWith('downloads/')).length, graph.notes.length + graph.attachments.length + 4);
	for (const name of ['About.html', 'Files.html', 'Open Wiki.html', 'reader.js', 'search.js', 'Search.html', 'wiki.css', ...graph.outputs.values()]) {
		assert.ok(zip[name], name);
	}
	assert.deepEqual(names.filter(name=>name.startsWith('downloads/')),['downloads/0.html']);
	const base = 'file:///sample%20folder/';
	for (const name of names) {
		assert.doesNotMatch(name, /(?:^|\/)\.\.?(?:\/|$)|^\/|[:\\]/);
		if (!name.endsWith('.html')) continue;
		const html = Buffer.from(zip[name]).toString();
		assert.ok(!html.includes(vault));
		const page = base + name.split('/').map(encodeURIComponent).join('/');
		for (const [, attr, link] of html.matchAll(/(href|src)="([^"]+)"/g)) {
			if (name==='About.html' && attr==='href' && link==='https://github.com/octillerage/wiki-export') continue;
			const url = new URL(link.replaceAll('&amp;', '&'), page);
			assert.ok(url.href.startsWith(base), link);
			const dest = decodeURIComponent(url.href.slice(base.length).split('#')[0]);
			assert.ok(zip[dest], dest);
		}
	}
});

test('inert download data reconstructs a file over 16 MiB without dynamic scripts', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root,'Multipart.zip');
	const data = Buffer.alloc(16 * 1024 * 1024 + 3, 17);
	data.write('end', data.length - 3);
	await writeFile(join(vault, 'diagram.png'), data);
	await exportZip(vault, path, snapshot(['Home'], ['diagram.png']), 'Large');
	const entries = unzipSync(await readFile(path));
	const html=Buffer.from(entries['downloads/0.html']).toString();
	assert.doesNotMatch(html,/script[^>]* src=/);
	assert.doesNotMatch(Buffer.from(entries['reader.js']).toString(),/createElement\(['"]script/i);
	assert.ok(!Object.keys(entries).some(name=>/^downloads\/.*\.js$/.test(name)));
	const chunks=html.split('<pre hidden>')[1].split('</pre>')[0].trim().split('\n').map(line=>Buffer.from(line,'base64'));
	assert.ok(Buffer.concat(chunks).equals(data));
	assert.ok(Buffer.from(entries['assets/diagram.png']).equals(data));
});

test('offline helpers isolate attachment content and use a fixed script with a separate channel key',async t=>{
	const {root,vault}=await fixture(t);
	const target=join(root,'Isolated.zip');
	const markup='</pre><script>unexpected()</script>';
	const files=['A & B.html','empty.csv'];
	await writeFile(join(vault,files[0]),markup);
	await writeFile(join(vault,files[1]),'');
	await exportZip(vault,target,snapshot(['Home'],files),'Example');
	const entries=unzipSync(await readFile(target));
	const text=path=>Buffer.from(entries[path]).toString();
	const first=text('downloads/0.html');
	const second=text('downloads/1.html');
	assert.ok(!first.includes(markup));
	assert.match(first,/download="A &amp; B.html"/);
	assert.match(second,/<pre hidden><\/pre>/);
	assert.equal(first.split('<script ')[1],second.split('<script ')[1]);
	assert.equal(first.match(/<script /g).length,1);
	const key=first.match(/data-export="([^"]+)"/)[1];
	assert.notEqual(key,first.match(/nonce="([^"]+)"/)[1]);
	assert.ok(text('reader.js').includes(key));
	assert.match(text('Files.html'),/sandbox="allow-scripts"/);
	assert.match(first,/default-src 'none'/);
	assert.equal(text('assets/A & B.html'),markup);
});
