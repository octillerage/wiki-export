// Node-only regression harness for the previous filesystem exporter.
import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { win32 } from 'node:path';
import { inspectPath, safeDestination, sourceFile } from './destination.ts';
import type { Snapshot } from '../../src/markdown.ts';
import { outputPath } from '../../src/paths.ts';
import { renderPages } from '../../src/render.ts';
import { wikiCss } from '../../src/styles.ts';

const marker = '.wiki-export.json';

async function digest(path: string) {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
	return hash.digest('hex');
}

// Derive the inventory from disk. Never use paths supplied by a previous manifest for writes.
async function inventory(root: string, owner: string) {
	const files: [string, string][] = [];
	async function visit(folder: string) {
		const names = await readdir(win32.join(root, folder));
		for (const name of names.sort()) {
			const relative = folder ? folder + '/' + name : name;
			const path = win32.join(root, relative);
			const stat = await inspectPath(path);
			if (!stat || stat.isSymbolicLink()) throw new Error('Unsafe or missing export entry: ' + relative);
			if (stat.isDirectory()) {
				files.push([relative + '/', '']);
				await visit(relative);
			} else if (stat.isFile() && stat.nlink === 1) {
				if (relative !== marker) files.push([relative, await digest(path)]);
			} else {
				throw new Error('Unsupported export entry: ' + relative);
			}
		}
	}
	await visit('');
	return JSON.stringify({ format: 'wiki-export-1', owner, files });
}

async function verifyOutput(folder: string, owner: string) {
	const stat = await inspectPath(folder);
	if (!stat) return null;
	if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Unsafe export folder.');
	const names = await readdir(folder);
	if (!names.length) return '';
	const info = await inspectPath(win32.join(folder, marker));
	if (!info?.isFile() || info.isSymbolicLink() || !names.includes('index.html')) {
		throw new Error('Choose an empty folder or an existing Wiki Export folder.');
	}
	const expected = await readFile(win32.join(folder, marker), 'utf8');
	if (expected !== await inventory(folder, owner)) {
		throw new Error('Export contents changed or belong to a different vault. Choose another folder.');
	}
	return expected;
}

async function stageWiki(stage: string, vault: string, snapshot: Snapshot, name: string, owner: string) {
	await mkdir(stage);
	const save = async (relative: string, text: string) => {
		const file = win32.join(stage, relative);
		await mkdir(win32.dirname(file), { recursive: true });
		await writeFile(file, text, { flag: 'wx' });
	};
	await save('wiki.css', wikiCss);
	for (const page of renderPages(snapshot, name)) await save(page.path, page.html);
	for (const asset of snapshot.attachments) {
		const source = await sourceFile(vault, asset);
		const file = win32.join(stage, outputPath(asset));
		await mkdir(win32.dirname(file), { recursive: true });
		await copyFile(source, file, constants.COPYFILE_EXCL);
	}
	await save(marker, await inventory(stage, owner));
}

export async function writeWiki(
	vault: string, destination: string, snapshot: Snapshot, name: string, move = rename,
) {
	if (snapshot.uncached.length) throw new Error('Wait for indexing to finish: ' + snapshot.uncached[0]);
	const source = await realpath(vault);
	const target = await safeDestination(vault, destination);
	const owner = createHash('sha256').update(source.toLowerCase()).digest('hex');
	const previous = await verifyOutput(target, owner);
	const parent = win32.dirname(target);
	await mkdir(parent, { recursive: true });
	if (await safeDestination(vault, destination) !== target) throw new Error('Destination changed.');
	const work = await mkdtemp(win32.join(parent, '.wiki-export-'));
	const stage = win32.join(work, 'new');
	const backup = win32.join(work, 'previous');
	let saved = false;
	try {
		await stageWiki(stage, source, snapshot, name, owner);
		if (await safeDestination(vault, destination) !== target || await verifyOutput(target, owner) !== previous) {
			throw new Error('Destination changed during export.');
		}
		if (previous !== null) {
			await move(target, backup);
			saved = true;
		}
		try {
			if (saved && await verifyOutput(backup, owner) !== previous) throw new Error('Previous export changed.');
			await move(stage, target);
		} catch (error) {
			if (saved) {
				try {
					await move(backup, target);
					saved = false;
				} catch {
					throw new Error('Restore the previous export from ' + backup);
				}
			}
			throw error;
		}
		if (saved) {
			try {
				await rm(backup, { recursive: true });
			} catch {
				return { target, retainedBackup: backup };
			}
		}
		return { target, retainedBackup: null };
	} finally {
		// A failed restore must leave the backup intact.
		await rm(stage, { recursive: true, force: true }).catch(() => undefined);
		await rmdir(work).catch(() => undefined);
	}
}
