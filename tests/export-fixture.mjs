import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildBacklinks } from '../src/plan.ts';
import { planPaths } from '../src/paths.ts';

export async function fixture(t) {
	const root = await mkdtemp(join(tmpdir(), 'wiki-test-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	const vault = join(root, 'Vault');
	const target = join(root, 'Offline Wiki');
	await mkdir(vault);
	await writeFile(join(vault, 'Home.md'), 'Original');
	await writeFile(join(vault, 'diagram.png'), Buffer.from([1, 2, 3]));
	return { root, vault, target };
}

export function snapshot(names = ['Home'], attachments = []) {
	const notes = names.map(name => ({ path: name + '.md', markdown: name, references: [] }));
	return {
		notes, attachments, uncached: [], warnings: [], backlinks: buildBacklinks(notes),
		outputs: planPaths([...notes.map(n => n.path), ...attachments]),
	};
}

export async function contents(folder) {
	const result = {};
	for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile()) continue;
		const file = join(entry.parentPath, entry.name);
		result[file.slice(folder.length + 1)] = await readFile(file);
	}
	return result;
}
