import assert from 'node:assert/strict';
import test from 'node:test';
import { renderDocument, renderPages } from '../src/render.ts';
import { renderArticle } from '../src/markdown.ts';
import { wikiCss } from '../src/styles.ts';
import { planPaths } from '../src/paths.ts';

function article(markdown, targets = {}) {
	const references = Object.entries(targets).map(([link, target]) => ({ link, target }));
	const outputs = planPaths([...new Set(['Home.md', ...Object.values(targets).filter(Boolean)])]);
	return renderArticle({ path: 'Home.md', markdown, references }, outputs);
}

test('shell escapes untrusted titles and loads only local styles', () => {
	const html = renderDocument('星 <x> & " \'', '<p>Trusted body</p>');
	assert.match(html, /^<!doctype html>\s*<html lang="en">/);
	assert.match(html, /<meta charset="utf-8">/);
	assert.match(html, /name="viewport"/);
	assert.match(html, /<title>星 &lt;x&gt; &amp; &quot; &#39;<\/title>/);
	assert.match(html, /<main><h1 [^>]*>星 &lt;x&gt; &amp; &quot; &#39;<\/h1><p>Trusted body<\/p>/);
	assert.equal(html.split('<p>Trusted body</p>').length, 2);
	for (const directive of ['default-src', 'connect-src', 'script-src', 'object-src', 'base-uri']) {
		assert.ok(html.includes(directive + " 'none'"));
	}
	assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('rel="stylesheet"'));
	assert.doesNotMatch(wikiCss, /@import|url\(/i);
});

test('heading fragments, escaped aliases, encoded relative Markdown links and literal code', () => {
	const body = article([
		'## Setup here', '## Setup here', '[[#Setup here|Jump]]',
		'[[Guides/Intro#First steps|Read <now>]]',
		'[Guide](Guides/Start%20here.md#Setup)',
		'`[[Guides/Intro#First steps]]`', '', '~~~js', '[[Home]]', '~~~',
	].join('\n'), {
		'Guides/Intro#First steps': 'Guides/Intro.md',
		'Guides/Start here.md#Setup': 'Guides/Start here.md',
	});
	assert.match(body, /id="section-setup-here"/);
	assert.match(body, /id="section-setup-here-2"/);
	assert.ok(body.includes('href="Home.html#section-setup-here">Jump'));
	assert.ok(body.includes('href="Guides/Intro.html#section-first-steps">Read &lt;now&gt;'));
	assert.ok(body.includes('href="Guides/Start%20here.html#section-setup">Guide'));
	assert.ok(body.includes('<code>[[Guides/Intro#First steps]]</code>'));
	assert.ok(body.includes('<code class="language-js">[[Home]]'));
});

test('images, downloads and note embeds use only mapped local destinations', () => {
	const body = article('![[a.png|Plot]] ![Photo](a.png) [[data.csv|Data]] ![[Home]]', {
		'a.png': 'assets/a.png', 'data.csv': 'assets/data.csv', Home: 'Home.md',
	});
	assert.equal(body.split('src="../assets/assets/a.png"').length, 3);
	assert.ok(body.includes('alt="Plot"'));
	assert.ok(body.includes('href="../assets/assets/data.csv" download'));
	assert.ok(body.includes('href="Home.html">Home'));
});

test('remote resources, raw HTML, unsafe URLs and unplanned paths remain inert', () => {
	const body = article([
		'<script>alert(1)</script>', '<iframe src="https://example.org"></iframe>',
		'![](https://example.org/load)', '![x](data:image/png;base64,AAAA)',
		'[[Unknown|<img onerror=alert(1)>]]', '[remote](//example.org)',
		'[unsafe](javascript:alert(1))', '[outside](../../outside.md)',
		'![[file:///C:/private.png]]', '[[Missing]]',
	].join('\n'));
	assert.doesNotMatch(body, /<(?:script|iframe|img|object)\b|\s(?:href|src)=["'](?!&)/i);
	assert.ok(body.includes('Missing'));
	assert.ok(body.includes('&lt;script&gt;'));
});

test('all planned outputs are checked before use as URLs', () => {
	const note = { path: 'Home.md', markdown: '[[X]]', references: [{ link: 'X', target: 'X.md' }] };
	assert.doesNotMatch(renderArticle(note, new Map([['X.md', '../../outside']])), /href=/);
});

test('folder labels are escaped and an empty vault still opens', () => {
	const paths = ['A & B/B.md', 'A & B/C/D.md'];
	const graph = {
		outputs: planPaths(paths), backlinks: new Map(),
		notes: paths.map(path => ({ path, markdown: '', references: [] })),
	};
	const pages = [...renderPages(graph)];
	assert.match(pages[0].html, /<summary>A &amp; B<\/summary>/);
	assert.ok(pages[2].html.includes('href="../../../wiki.css"'));
	assert.ok(pages[2].html.includes('aria-current="page"'));
	assert.equal([...renderPages({ notes: [] })].length, 1);
});
