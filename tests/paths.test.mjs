import assert from 'node:assert/strict';
import test from 'node:test';
import { outputPath, relativeHref, planPaths } from '../src/paths.ts';

test('outputPath', async (t) => {
	await t.test('maps standard paths correctly', () => {
		assert.equal(outputPath('Home.md'), 'pages/Home.html');
		assert.equal(outputPath('Guides/Start here.MD'), 'pages/Guides/Start here.html');
		assert.equal(outputPath('assets/A.MD'), 'pages/assets/A.html');
		assert.equal(outputPath('Pics/x.png'), 'assets/Pics/x.png');
		assert.equal(outputPath('dir.v1/LICENSE'), 'assets/dir.v1/LICENSE');
		assert.equal(outputPath('assets/data.csv'), 'assets/assets/data.csv');
		assert.equal(outputPath('Notes/A #%.md'), 'pages/Notes/A #%.html');
		assert.equal(outputPath('COM10.md'), 'pages/COM10.html');
		assert.equal(outputPath(' NUL.md'), 'pages/ NUL.html');
	});

	await t.test('rejects invalid paths', () => {
		const invalidPaths = [
			'', // empty
			'/absolute/path.md', // absolute
			'C:/drive/path.md', // drive
			'path\\with\\backslashes.md', // backslashes
			'path//double//slash.md', // empty segments
			'..', // dot segments
			'.', // dot segments
			'path/with/forbidden/char?.md', // Windows forbidden characters
			'path/with/control\x00char.md', // control characters
			'CON.md', // reserved device names
			'PRN.md', // reserved device names
			'AUX.md', // reserved device names
			'NUL.md', // reserved device names
			'COM1.md', // reserved device names
			'LPT1.md', // reserved device names
			'path/trailing-dot.', // trailing dots
			'path/trailing-space ', // trailing spaces
			'LPT2.txt', // reserved device names
			'NUL .md', // trailing space in segment
			'con/something.txt', // nested reserved name
			'COM\u00B9.md',
			'LPT\u00B2.txt',
			'dir/com\u00B3.txt',
			'nested/con.txt',
		];

		for (const p of invalidPaths) {
			assert.throws(() => outputPath(p), { message: p }, `Failed to reject: ${p}`);
		}
	});

	await t.test('handles non-breaking spaces in reserved names', () => {
		assert.equal(outputPath('NUL\u00A0.md'), 'pages/NUL\u00A0.html');
	});

	await t.test('rejects reserved names with trailing ordinary spaces', () => {
		assert.throws(() => outputPath('NUL  .md'), { message: 'NUL  .md' });
	});
});

test('relativeHref', async (t) => {
	await t.test('calculates correct relative paths', () => {
		assert.equal(relativeHref('pages/Guides/Start here.html', 'pages/Home.html'), '../Home.html');
		assert.equal(relativeHref('index.html', 'pages/A #%.html'), 'pages/A%20%23%25.html');
		assert.equal(relativeHref('pages/A.html', 'pages/B.html'), 'B.html');
		assert.equal(relativeHref('pages/A.html', 'pages/A.html'), 'A.html');
		assert.equal(relativeHref('pages/A.html', 'pages/⭐.html'), '%E2%AD%90.html');
		assert.equal(relativeHref('pages/A%20B.html', 'pages/C.html'), 'C.html');
		assert.equal(relativeHref('pages/One/A.html', 'pages/Two/B.html'), '../Two/B.html');
		assert.equal(relativeHref('pages/A.html', 'pages/C%20D.html'), 'C%2520D.html');
	});
});

test('planPaths', async (t) => {
	await t.test('maps sources to output paths and preserves order', () => {
		const sources = Object.freeze(['Home.md', 'Guides/Start here.MD', 'assets/data.csv']);
		const plan = planPaths(sources);
		assert.equal(plan.size, 3);
		assert.equal(plan.get('Home.md'), 'pages/Home.html');
		assert.equal(plan.get('Guides/Start here.MD'), 'pages/Guides/Start here.html');
		assert.equal(plan.get('assets/data.csv'), 'assets/assets/data.csv');

		const keys = Array.from(plan.keys());
		assert.deepEqual(keys, sources);
	});

	await t.test('accepts overlapping directory structures', () => {
		const sources = ['A.md', 'A/B.md', 'Guides/Overview.md', 'Reference/Overview.md', 'x.png', 'x.pdf'];
		const plan = planPaths(sources);
		assert.equal(plan.size, 6);
		assert.equal(plan.get('A.md'), 'pages/A.html');
		assert.equal(plan.get('A/B.md'), 'pages/A/B.html');
		assert.equal(plan.get('Guides/Overview.md'), 'pages/Guides/Overview.html');
		assert.equal(plan.get('Reference/Overview.md'), 'pages/Reference/Overview.html');
		assert.equal(plan.get('x.png'), 'assets/x.png');
		assert.equal(plan.get('x.pdf'), 'assets/x.pdf');
	});

	await t.test('accepts separate page and asset roots', () => {
		const sources = ['A.md', 'A.HTML'];
		const plan = planPaths(sources);
		assert.equal(plan.get('A.md'), 'pages/A.html');
		assert.equal(plan.get('A.HTML'), 'assets/A.HTML');
	});

	await t.test('rejects duplicates and conflicts', () => {
		const duplicates = [
			['Home.md', 'Home.md'],
			['Home.md', 'home.md'],
			['Home.md', 'home.MD'],
			['Caf\u00e9.md', 'Cafe\u0301.md'],
		];

		const conflicts = [
			['img.png', 'IMG.png/icons/x.svg'],
			['A.md', 'a.HTML/sub/B.md'],
		];

		for (const [a, b] of duplicates) {
			for (const [p1, p2] of [[a, b], [b, a]]) {
				assert.throws(() => planPaths([p1, p2]), (err) => {
					return /duplicate/i.test(err.message) && err.message.includes(p1) && err.message.includes(p2);
				}, `Failed duplicate check: ${p1} vs ${p2}`);
			}
		}

		for (const [a, b] of conflicts) {
			for (const [p1, p2] of [[a, b], [b, a]]) {
				assert.throws(() => planPaths([p1, p2]), (err) => {
					return /conflict/i.test(err.message) && err.message.includes(p1) && err.message.includes(p2);
				}, `Failed conflict check: ${p1} vs ${p2}`);
			}
		}
	});
});
