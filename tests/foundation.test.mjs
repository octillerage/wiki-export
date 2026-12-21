import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('release metadata agrees', () => {
	const manifest = JSON.parse(read('../manifest.json'));
	assert.equal(manifest.version, JSON.parse(read('../package.json')).version);
	assert.equal(JSON.parse(read('../versions.json'))[manifest.version], manifest.minAppVersion);
	assert.equal(manifest.isDesktopOnly, true);
});

test('fixture retains duplicate names, search pair and local resources', () => {
	const paths = readdirSync(new URL('./vault/', import.meta.url), { recursive: true });
	assert.equal(paths.filter(path => path.endsWith('.md')).length, 4);
	for (const folder of ['Guides', 'Reference']) {
		assert.match(read('./vault/' + folder + '/Overview.md'), /zephyr/i);
	}
	const home = read('./vault/Home.md');
	for (const file of ['plot.svg', 'data.csv']) {
		assert.ok(home.includes('assets/' + file));
		assert.ok(read('./vault/assets/' + file).length);
	}
});
