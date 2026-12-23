import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { exportZip } from '../src/archive.ts';
import { fixture, snapshot } from './export-fixture.mjs';

test('an extracted wiki resolves Unicode, spaces and reserved URL characters below its new root', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root, 'Portable.zip');
	const graph = snapshot(['Home', 'A B/Guide #1', '日本語/入口'], ['diagram.png']);
	await exportZip(vault, path, graph, 'Portable');
	const zip = unzipSync(await readFile(path));
	const names = Object.keys(zip);
	assert.equal(names.filter(name => name.endsWith('.html')).length, graph.notes.length + graph.attachments.length + 4);
	for (const name of ['About.html', 'Files.html', 'Open Wiki.html', 'reader.js', 'search.js', 'Search.html', 'wiki.css', ...graph.outputs.values()]) {
		assert.ok(zip[name], name);
	}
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

test('multi-part download scripts reconstruct a file larger than the chunk limit', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root,'Multipart.zip');
	const data = Buffer.alloc(16 * 1024 * 1024 + 3, 17);
	data.write('end', data.length - 3);
	await writeFile(join(vault, 'diagram.png'), data);
	await exportZip(vault, path, snapshot(['Home'], ['diagram.png']), 'Large');
	const entries = unzipSync(await readFile(path));
	const chunks = [];
	for (const part of ['downloads/0.js','downloads/1.js']) {
		for (const match of Buffer.from(entries[part]).toString().matchAll(/"([A-Za-z0-9+/=]+)"/g)) {
			chunks.push(Buffer.from(match[1],'base64'));
		}
	}
	assert.ok(Buffer.concat(chunks).equals(data));
	assert.ok(Buffer.from(entries['assets/diagram.png']).equals(data));
});
