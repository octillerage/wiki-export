// Node-only regression harness for the previous filesystem exporter.
import { lstat, realpath } from 'node:fs/promises';
import { win32 } from 'node:path';
import { outputPath } from '../../src/paths.ts';

export function assertSeparatePaths(vault: string, destination: string): void {
	const local = /^[a-zA-Z]:[\\/]/;
	const share = /^\\\\(?![.?](?:\\|$))[^\\:]+\\(?!\.{1,2}(?:\\|$))[^\\:]+(?:\\|$)/;
	if ((!local.test(vault) && !share.test(vault.replaceAll('/', '\\'))) || !local.test(destination)) {
		throw new Error('Path must be an absolute path. Save the ZIP on a local Windows drive.');
	}
	const source = win32.resolve(vault);
	const target = win32.resolve(destination);
	if (target === win32.parse(target).root) throw new Error('Destination cannot be a drive root.');
	if (!win32.relative(source, target)) throw new Error('Vault and destination cannot be the same.');
	if (inside(source, target)) throw new Error('Destination is inside the vault.');
	if (inside(target, source)) throw new Error('Vault is inside the destination.');
}

function inside(parent: string, child: string) {
	const rel = win32.relative(parent, child);
	return !win32.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + win32.sep);
}

export async function inspectPath(path: string) {
	try {
		return await lstat(path);
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
		throw error;
	}
}

export async function resolveCandidate(path: string): Promise<string> {
	if (!/^[a-zA-Z]:[\\/]/.test(path)) throw new Error('Choose a local Windows drive path.');
	const absolute = win32.resolve(path);
	const root = win32.parse(absolute).root;
	const suffix = absolute.slice(root.length);
	if (suffix) outputPath(suffix.split(win32.sep).join('/'));
	let current = root;
	let missing = false;
	for (const part of suffix.split(win32.sep).filter(Boolean)) {
		current = win32.join(current, part);
		if (missing) continue;
		const stat = await inspectPath(current);
		if (!stat) {
			current = win32.join(await realpath(win32.dirname(current)), part);
			missing = true;
		} else if (stat.isSymbolicLink() || !stat.isDirectory()) {
			throw new Error('Choose a directory without junctions or links: ' + current);
		}
	}
	return missing ? current : realpath(current);
}

export async function safeDestination(vault: string, destination: string) {
	assertSeparatePaths(vault, destination);
	const source = await realpath(vault);
	const target = await resolveCandidate(destination);
	assertSeparatePaths(source, target);
	return target;
}

export async function sourceFile(root: string, path: string) {
	outputPath(path);
	const file = await realpath(win32.join(root, path));
	if (!inside(root, file) || !(await lstat(file)).isFile()) {
		throw new Error('Source file is outside the vault or unavailable: ' + path);
	}
	return file;
}
