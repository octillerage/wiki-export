import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { exportZip } from '../tests/node/archive.ts';
import { retromaCss } from '../src/retroma.ts';
import { fixture, snapshot } from './export-fixture.mjs';

test('Retroma carries the configured folder palette and PDF tools only into opted-in ZIPs', async t => {
	const { root, vault } = await fixture(t);
	const css = retromaCss((key, fallback) => key === '--rtm-folder-color-1' ? '#fedcba' : fallback);
	for (const themed of [false, true]) {
		const file = join(root, themed ? 'Retroma.zip' : 'Plain.zip');
		await exportZip(vault, file, snapshot(), 'Example', themed ? css : '');
		const files = unzipSync(await readFile(file));
		const style = Buffer.from(files['wiki.css']).toString();
		const reader = Buffer.from(files['reader.js']).toString();
		assert.equal(style.includes('--folder:#fedcba'), themed);
		assert.equal(style.includes('15n+15'), themed);
		assert.equal(reader.includes('rt-tools'), themed);
		assert.equal(reader.includes('Next page'), themed);
	}
});
