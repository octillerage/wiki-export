import type { App } from 'obsidian';
import { collectReferences, discoverFiles, readNote } from './host.ts';
import { planPaths } from './paths.ts';

type Note = Awaited<ReturnType<typeof readNote>> & Pick<ReturnType<typeof collectReferences>, 'references'> & { created?: number; modified?: number };

export function buildBacklinks(notes: readonly Pick<Note, 'path' | 'references'>[]) {
	const incoming = new Map(notes.map(note => [note.path, new Set<string>()]));
	for (const { path, references } of notes) {
		for (const { target } of references) {
			if (target !== null && target !== path) incoming.get(target)?.add(path);
		}
	}
	return incoming;
}

export async function snapshotVault(app: Pick<App, 'vault' | 'metadataCache'>, checkSource?: (path: string) => Promise<void>, extraMedia: string[] = []) {
	const files = [...app.vault.getFiles()].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
	const paths = discoverFiles({ getFiles: () => files });
	const byPath = new Map(files.map(file => [file.path, file]));
	const candidates = new Set(paths.attachments);
	const assets = new Set(paths.attachments.filter(path => /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|tiff?|heic|pdf|excalidraw)$/i.test(path)));
	const notes: Note[] = [];
	const warnings: ReturnType<typeof collectReferences>['warnings'] = [];
	const uncached: string[] = [];

	for (const path of paths.notes) {
		await checkSource?.(path);
		const file = byPath.get(path)!;
		const note = await readNote(app, file);
		if (note.metadata === null) uncached.push(path);
		const result = collectReferences(app.metadataCache, path, note.metadata);
		for (const { target } of result.references) {
			if (target !== null && candidates.has(target)) assets.add(target);
		}
		notes.push({ ...note, created: file.stat?.ctime, modified: file.stat?.mtime, references: result.references });
		warnings.push(...result.warnings);
	}

	const known=new Set([...assets].map(path=>path.toLowerCase()));
	for (const path of extraMedia) {
		if (!known.has(path.toLowerCase())) assets.add(path);
		known.add(path.toLowerCase());
	}
	const attachments = [...assets].sort();
	return {
		notes, attachments, warnings, uncached,
		backlinks: buildBacklinks(notes),
		outputs: planPaths([...paths.notes, ...attachments]),
	};
}
