import { format } from 'node:util';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, open, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { exportZip } from '../tests/node/archive.ts';
import { snapshot } from '../tests/export-fixture.mjs';

const destination = process.argv[2];
if (!destination) throw Error('Supply an existing test directory with 30 GB free.');
const root = await mkdtemp(join(tmpdir(), 'wiki-large-'));
const out = await mkdtemp(join(resolve(destination), 'large-'));
const vault = join(root, 'Fixture');
const zip = join(root, 'Scale.zip');
const name = 'large.mp4';
const payload = join(vault, name);
const count = process.argv.includes('--entries');
const report = { count, root, out };
reportLine(report);
try {
	await mkdir(vault);
	const hash = createHash('sha256');
	if (!count) {
		const data = randomBytes(4 * 1024 * 1024);
		const file = await open(payload, 'wx');
		try {
			for (let i = 0; i < 1226; i++) {
				data.writeUInt32LE(i);
				hash.update(data);
				await file.writeFile(data);
			}
		} finally { await file.close(); }
		report.entryBytes = (await stat(payload)).size;
	}
	const graph = count ? snapshot(Array.from({ length: 65536 }, (_, i) => 'N' + i)) : snapshot(['Start'], [name]);
	const begin = performance.now();
	await exportZip(vault, zip, graph, 'Scale');
	report.exportSeconds = (performance.now() - begin) / 1000;
	report.bytes = (await stat(zip)).size;
	report.peakMiB = process.resourceUsage().maxRSS / 1024;
	reportLine(report);
	const file = await open(zip, 'r');
	const tail = Buffer.alloc(162);
	await file.read(tail, 0, tail.length, report.bytes - tail.length);
	await file.close();
	assert.equal(tail.readUInt32LE(), 0x06064b50);
	report.entries = Number(tail.readBigUInt64LE(32));
	if (count) assert.equal(report.entries, 65539);
	else assert.ok(report.bytes > 11_900_000_000);
	const start = performance.now();
	execFileSync('tar.exe', ['-xf', zip, '-C', out, ...(count ? ['pages/N65535.html','Open Wiki.html'] : [])]);
	report.extractionSeconds = (performance.now() - start) / 1000;
	await stat(join(out, 'Open Wiki.html'));
	if (count) await stat(join(out, 'pages/N65535.html'));
	else {
		const result = createHash('sha256');
		for await (const data of createReadStream(join(out,'assets',name))) result.update(data);
		assert.equal(hash.digest('hex'), result.digest('hex'));
	}
	reportLine('Verified', JSON.stringify(report));
} finally {
	await rm(root, { recursive: true, force: true });
	await rm(out, { recursive: true, force: true });
}

function reportLine(...args) {
	process.stdout.write(format(...args) + '\n');
}
