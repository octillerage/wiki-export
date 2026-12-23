import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { renderPages } from '../src/render.ts';
import { buildBacklinks, snapshotVault } from '../src/plan.ts';

test('backlinks include embedded notes once and omit self-links, missing targets and assets', () => {
	const note = (path, ...targets) => ({
		path, references: targets.map(target => ({ target, embedded: true })),
	});
	const result = buildBacklinks([note('A.md', 'B.md', 'B.md', null, 'A.md', 'a.svg'), note('B.md')]);
	assert.deepEqual(result, new Map([['A.md', new Set()], ['B.md', new Set(['A.md'])]]));
});

test('a disposable vault snapshot maps the graph without changing any source bytes', async t => {
	const root = mkdtempSync(join(tmpdir(), 'wiki-fixture-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	cpSync(new URL('./vault/', import.meta.url), root, { recursive: true });
	const contents = () => new Map(readdirSync(root, { recursive: true, withFileTypes: true })
		.filter(entry => entry.isFile())
		.map(entry => {
			const path = join(entry.parentPath, entry.name);
			return [path.slice(root.length + 1).replaceAll('\\', '/'), readFileSync(path)];
		}));
	const before = contents();
	const files = Object.freeze([...before.keys()].reverse().map(path => Object.freeze({ path })));
	const refs = (...names) => names.map(link => ({ link }));
	const cache = {
		'Home.md': {
			links: refs('Guides/Start here#Setup', 'Reference/Overview', 'Missing', 'assets/data.csv'),
			embeds: refs('assets/plot.svg'),
		},
		'Guides/Start here.md': { links: refs('Home', 'Overview') },
		'Reference/Overview.md': { links: refs('Home') },
		'Guides/Overview.md': {},
	};
	const app = {
		vault: {
			getFiles: () => files,
			cachedRead: async file => readFileSync(join(root, file.path), 'utf8'),
		},
		metadataCache: {
			getFileCache: file => cache[file.path],
			getFirstLinkpathDest(link, source) {
				if (link === 'Overview') {
					assert.equal(source, 'Guides/Start here.md');
					return files.find(file => file.path === 'Guides/Overview.md');
				}
				return files.find(file => file.path === link || file.path === link + '.md') ?? null;
			},
		},
	};
	const graph = await snapshotVault(app);
	assert.deepEqual(graph.notes.map(n => n.path), Object.keys(cache).sort());
	for (const note of graph.notes) {
		assert.equal(note.markdown, before.get(note.path).toString());
		assert.equal(graph.outputs.get(note.path), 'pages/' + note.path.slice(0, -3) + '.html');
	}
	assert.deepEqual(graph.attachments, ['assets/data.csv', 'assets/plot.svg']);
	assert.equal(graph.outputs.size, 6);
	assert.deepEqual(graph.warnings, [{ sourcePath: 'Home.md', link: 'Missing' }]);
	assert.deepEqual(graph.uncached, []);
	assert.deepEqual([...graph.backlinks.get('Home.md')], ['Guides/Start here.md', 'Reference/Overview.md']);
	assert.deepEqual([...graph.backlinks.get('Guides/Overview.md')], ['Guides/Start here.md']);
	assert.deepEqual([...graph.backlinks.get('Reference/Overview.md')], ['Home.md']);
	assert.deepEqual([...graph.backlinks.get('Guides/Start here.md')], ['Home.md']);
	const pages = new Map([...renderPages(graph)].map(page => [page.path, page.html]));
	assert.equal(pages.size, 5);
	assert.match(pages.get('index.html'), /<details open><summary>Guides<\/summary>/);
	const home = pages.get('pages/Home.html');
	assert.ok(home.includes('href="Guides/Start%20here.html#section-setup">Guide'));
	assert.ok(home.includes('href="Reference/Overview.html"'));
	assert.ok(home.includes('src="../assets/assets/plot.svg"'));
	assert.ok(home.includes('href="../assets/assets/data.csv" download'));
	assert.ok(home.includes('<span>Missing</span>'));
	assert.ok(home.includes('<h2>Backlinks</h2>'));
	assert.ok(home.includes('>Guides/Start here</a>'));
	assert.ok(home.includes('>Reference/Overview</a>'));
	const guide = pages.get('pages/Guides/Start here.html');
	assert.ok(guide.includes('id="section-setup"'));
	assert.ok(guide.includes('href="Overview.html">Overview'));
	assert.ok(guide.includes('<table>'));
	assert.ok(guide.includes('<code class="language-ts">'));
	assert.ok(guide.includes('&lt;script&gt;'));
	assert.ok(guide.includes('language-mermaid'));
	const resources = new Set(['wiki.css', ...graph.outputs.values(), 'index.html']);
	for (const [path, html] of pages) {
		for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
			const url = new URL(link, 'file:///fixture/' + path);
			assert.equal(url.protocol, 'file:');
			assert.ok(url.pathname.startsWith('/fixture/'));
			const target = decodeURIComponent(url.pathname.slice('/fixture/'.length));
			assert.ok(resources.has(target), path + ' -> ' + link);
			if (url.hash) assert.ok(pages.get(target).includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'));
		}
	}
	assert.deepEqual(contents(), before);
});

test('an uncached note survives and unreferenced files are included', async () => {
	const graph = await snapshotVault({
		vault: { configDir:'CustomConfig', getFiles: () => [{ path: 'CustomConfig/private.md' }, { path: 'A.MD' }, { path: 'unused.txt' }], cachedRead: async () => 'text' },
		metadataCache: { getFileCache: () => null, getFirstLinkpathDest: () => assert.fail() },
	});
	assert.deepEqual(graph.uncached, ['A.MD']);
	assert.deepEqual([...graph.outputs], [['A.MD', 'pages/A.html'], ['unused.txt','assets/unused.txt']]);
	assert.deepEqual(graph.attachments, ['unused.txt']);
});
