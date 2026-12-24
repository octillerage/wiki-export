import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readdir, readFile, realpath, rename, rm, symlink, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

import { resolveCandidate, safeDestination, sourceFile } from '../tests/node/destination.ts';
import { writeWiki } from '../tests/node/write.ts';
import { fixture, snapshot, contents } from './export-fixture.mjs';

test('resolves absent ancestors without creating anything and rejects files and junctions', async t => {
	const { vault, target, root } = await fixture(t);
	assert.equal(await resolveCandidate(vault), await realpath(vault));
	assert.equal(await resolveCandidate(join(target, 'child')), join(await realpath(root), 'Offline Wiki', 'child'));
	await assert.rejects(access(target), { code: 'ENOENT' });
	await assert.rejects(resolveCandidate(join(vault, 'Home.md')));
	await assert.rejects(resolveCandidate(join(vault, 'Home.md', 'child')));
	await assert.rejects(safeDestination(vault, root));
	await assert.rejects(safeDestination(vault, join(vault, 'out')));
	await symlink(vault, target, 'junction');
	await assert.rejects(safeDestination(vault, join(target, 'out')), /junctions/);
	await assert.rejects(safeDestination(vault, target), /junctions/);
	await assert.rejects(safeDestination(vault, join(root, 'Vault.', 'out')));
	const other = join(root, 'Other');
	await mkdir(other);
	await writeFile(join(other, 'secret.txt'), 'private');
	await symlink(other, join(vault, 'alias'), 'junction');
	await assert.rejects(sourceFile(vault, 'alias/secret.txt'), /outside/);
});

test('fresh and repeated exports converge after edits, additions, deletions and renames', async t => {
	const { vault, target, root } = await fixture(t);
	const before = await contents(vault);
	await mkdir(target);
	await writeWiki(vault, target, snapshot(['Home', 'Old', 'Gone'], ['diagram.png']), 'Demo');
	assert.deepEqual(await readFile(join(target, 'assets/diagram.png')), Buffer.from([1, 2, 3]));
	const updated = snapshot(['Home', 'Renamed', 'Docs/New']);
	updated.notes[0].markdown = 'Updated body';
	await writeWiki(vault, target, updated, 'Demo');
	const fresh = join(root, 'fresh', 'site');
	await writeWiki(vault, fresh, updated, 'Demo');
	assert.deepEqual(await contents(target), await contents(fresh));
	assert.match(await readFile(join(target, 'pages/Home.html'), 'utf8'), /Updated body/);
	assert.deepEqual(await contents(vault), before);
	assert.ok(!(await readdir(root)).some(name => name.startsWith('.wiki-export-')));
});

test('protects unmanaged folders, other vaults, edited files, extra directories and junctions', async t => {
	const { vault, target, root } = await fixture(t);
	const other = join(root, 'Other');
	await mkdir(other);
	await writeFile(join(other, 'keep.txt'), 'private');
	await assert.rejects(writeWiki(vault, other, snapshot(), 'Demo'), /empty folder/);
	await writeWiki(vault, target, snapshot(), 'Demo');
	await assert.rejects(writeWiki(other, target, snapshot(), 'Demo'), /different vault/);
	await mkdir(join(target, 'personal'));
	await assert.rejects(writeWiki(vault, target, snapshot(), 'Demo'), /changed/);
	await rm(join(target, 'personal'), { recursive: true });
	await writeFile(join(target, 'pages/Home.html'), 'personal');
	await assert.rejects(writeWiki(vault, target, snapshot(), 'Demo'), /changed/);
	assert.equal(await readFile(join(target, 'pages/Home.html'), 'utf8'), 'personal');
	await symlink(other, join(target, 'linked'), 'junction');
	await assert.rejects(writeWiki(vault, target, snapshot(), 'Demo'), /Unsafe/);
	assert.equal(await readFile(join(other, 'keep.txt'), 'utf8'), 'private');
});

test('failed staging and publication preserve the last complete export', async t => {
	const { vault, target, root } = await fixture(t);
	await writeWiki(vault, target, snapshot(), 'Demo');
	const before = await contents(target);
	await assert.rejects(writeWiki(vault, target, snapshot(['Next'], ['missing.png']), 'Demo'));
	await assert.rejects(writeWiki(vault, target, { ...snapshot(), uncached: ['Home.md'] }, 'Demo'), /indexing/);
	assert.deepEqual(await contents(target), before);
	let calls = 0;
	await assert.rejects(writeWiki(vault, target, snapshot(['Next']), 'Demo', async (from, to) => {
		if (++calls === 2) throw new Error('Injected swap failure');
		await rename(from, to);
	}), /Injected/);
	assert.equal(calls, 3);
	assert.deepEqual(await contents(target), before);
	assert.ok(!(await readdir(root)).some(name => name.startsWith('.wiki-export-')));
});

test('failed rollback leaves a recoverable previous folder and reports its location', async t => {
	const { vault, target } = await fixture(t);
	await writeWiki(vault, target, snapshot(), 'Demo');
	const before = await contents(target);
	let backup;
	await assert.rejects(writeWiki(vault, target, snapshot(['Next']), 'Demo', async (from, to) => {
		if (backup) throw new Error('Injected failure');
		backup = to;
		await rename(from, to);
	}), error => Boolean(backup && error.message.includes(backup)));
	assert.deepEqual(await contents(backup), before);
});
