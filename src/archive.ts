import { graphStyle } from './graph-style.ts';
import { searchScript, searchShortcut } from './search.ts';
import { searchStyle } from './search-style.ts';
import { profileCss, profileReader } from './profile-page.ts';
import { retromaReader } from './retroma.ts';
import { drawingSvg } from './drawing.ts';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat, link, mkdtemp, open, readFile, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { win32 } from 'node:path';
import { ZipFile } from 'yazl';
import { Readable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { assertSeparatePaths, inspectPath, resolveCandidate, sourceFile } from './destination.ts';
import type { Snapshot, RichContent } from './markdown.ts';
import { outputPath, relativeHref } from './paths.ts';
import { readerScript } from './reader.ts';
import { renderPages } from './render.ts';
import { wikiCss } from './styles.ts';

// Edge ignores download on cross-origin file URLs. Load original bytes on demand via a nonce-authorized script.
async function* downloadPayload(source: AsyncIterable<Buffer> | Buffer[]) {
	yield Buffer.from('document.currentScript.deliver([');
	for await (const chunk of source) {
		yield Buffer.from('"' + chunk.toString('base64') + '",');
	}
	yield Buffer.from(']);');
}

function fingerprint(vault: string) {
	return createHash('sha256').update('wiki-export/1\0' + vault.toLowerCase() + '\0');
}

async function previousZip(path: string, vault: string, signal: AbortSignal) {
	const stat = await inspectPath(path);
	if (!stat) return null;
	if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size < 86) {
		throw new Error('Choose a new ZIP filename.');
	}
	const file = await open(path, 'r');
	try {
		const footer = Buffer.alloc(86);
		await file.read(footer, 0, 86, stat.size - 86);
		if (footer.readUInt32LE() === 0x06054b50 && footer.readUInt16LE(20) === 64) {
			const hash = fingerprint(vault);
			for await (const bytes of file.createReadStream({ end: stat.size - 65, autoClose: false })) {
				signal.throwIfAborted();
				hash.update(bytes as Buffer);
			}
			const digest = hash.digest('hex');
			if (footer.toString('ascii', 22) === digest) return digest;
		}
		throw new Error('Unrelated or modified ZIP. Choose a new filename.');
	} finally {
		await file.close();
	}
}

export async function zipTarget(vault: string, destination: string) {
	assertSeparatePaths(vault, destination);
	const name = win32.basename(destination);
	outputPath(name);
	if (!/\.zip$/i.test(name)) throw new Error('Choose a .zip file.');
	const parent = win32.dirname(win32.resolve(destination));
	// Saving beside the vault is valid, even when its parent is a drive root.
	const target = win32.join(await resolveCandidate(parent), name);
	assertSeparatePaths(await realpath(vault), target);
	return target;
}

async function buildZip(path: string, vault: string, snapshot: Snapshot, name: string, css: string, signal: AbortSignal, rich?: RichContent) {
	const zip = new ZipFile();
	const output = zip.outputStream as Readable;
	const seen = new Set<string>();
	const destination = createWriteStream(path, { flags: 'wx' });
	let active: Readable | undefined;
	let failure: Error | undefined;
	zip.on('error', (error: Error) => output.destroy(error));
	const writing = pipeline(output, destination, {signal}).catch((error: Error) => {
		failure = error;
		active?.destroy(error);
	});

	async function add(entry: string, content: string | Uint8Array | AsyncIterable<Buffer>, compress = true) {
		signal.throwIfAborted();
		if (failure) throw failure;
		outputPath(entry);
		const key = entry.normalize().toLowerCase();
		if (seen.has(key) || Buffer.byteLength(entry) > 65535) throw new Error('Invalid ZIP entry: ' + entry);
		seen.add(key);
		const input = Readable.from(typeof content === 'string' || content instanceof Uint8Array ? [Buffer.from(content)] : content, { objectMode: false });
		active = input;
		try {
			zip.addReadStream(input, entry, {compressionLevel: compress ? 3 : 0});
			await finished(input, { cleanup: true });
		} finally {
			active = undefined;
			input.destroy();
		}
	}
	try {
		await add('wiki.css', wikiCss + css + (rich?.profile ? profileCss : '') + searchStyle + graphStyle);
		const drawings = new Map<string, string>();
		const pages: NonNullable<RichContent['pages']> = new Map();
		const embedded = new Set(snapshot.notes.flatMap(n => n.references.filter(ref => ref.embedded).map(ref => ref.target)));
		const render = { ...rich, pages, diagrams: rich?.diagrams ?? new Map<string, string>(), drawings };
		async function preview(path: string, source: string) {
			const svg = drawingSvg(source);
			if (!svg) return;
			const out = 'drawings/' + path + '.svg';
			await add(out, svg);
			drawings.set(path, out);
		}
		for (const note of snapshot.notes) {
			if (!/\.excalidraw\.md$/i.test(note.path) && !/^excalidraw-plugin:/m.test(note.markdown)) continue;
			await add('sources/' + note.path, note.markdown);
			await preview(note.path, note.markdown);
		}
		for (const path of snapshot.attachments) {
			if (rich?.pdf && embedded.has(path) && /\.pdf$/i.test(path)) {
				const file = await sourceFile(vault, path);
				const iterator = rich.pdf(file, signal)[Symbol.asyncIterator]();
				const list: {path: string; width: number; height: number}[] = [];
				pages.set(path, list);
				try {
					while (true) {
						signal.throwIfAborted();
						const page = await iterator.next().catch(() => undefined);
						if (!page || page.done) break;
						const entry = 'pdf/' + pages.size + '/' + (list.length + 1) + '.jpg';
						await add(entry, page.value.bytes);
						list.push({path: entry, width: page.value.width, height: page.value.height});
					}
				} finally {
					await iterator.return?.();
				}
			}
			if (/\.excalidraw$/i.test(path)) await preview(path, await readFile(await sourceFile(vault, path), 'utf8'));
		}
		const nonce = randomBytes(16).toString('base64');

		const downloads: [string, string[]][] = [];
		let part = 0;
		async function downloadable(path: string, source: string | Buffer) {
			const scripts: string[] = [];
			const size = typeof source === 'string' ? (await stat(source)).size : source.length;
			const limit = 16 * 1024 * 1024;
			for (let start = 0; start < size || start === 0; start += limit) {
				const script = 'downloads/' + part++ + '.js';
				const bytes = typeof source === 'string' ? createReadStream(source, {start, end: start + limit - 1}) : [source.subarray(start, start + limit)];
				await add(script, downloadPayload(bytes), size <= limit);
				scripts.push(script);
			}
			downloads.push([relativeHref('Open Wiki.html', path), scripts]);
		}
		for (const asset of snapshot.attachments) {
			const path = await sourceFile(vault, asset);
			await add(outputPath(asset), createReadStream(path), !/\.(?:png|jpe?g|zip|mp4|webp|pdf|avif)$/i.test(asset));
			await downloadable(outputPath(asset), path);
		}
		for (const note of snapshot.notes) {
			if (/\.excalidraw\.md$/i.test(note.path) || /^excalidraw-plugin:/m.test(note.markdown)) {
				await downloadable('sources/' + note.path, Buffer.from(note.markdown));
			}
		}
		const extra = css.includes('--wiki-retroma:1;') ? '\n;(' + retromaReader.toString() + ')();' : '';
		const profileScript = rich?.profile ? '\n;(' + profileReader.toString() + ')();' : '';
		await add('reader.js', readerScript(snapshot.notes, downloads, snapshot.backlinks) + extra + profileScript + '\n;(' + searchShortcut.toString() + ')();');
		await add('search.js', searchScript(snapshot.notes));
		for (const page of renderPages(snapshot, name, nonce, render)) await add(page.path, page.html);

		// Reserve the comment before hashing so previous ZIP32 exports stay compatible.
		zip.end({ forceZip64Format: false, comment: '0'.repeat(64) });
		await writing;
		if (failure) throw failure;
		const file = await open(path, 'r+');
		try {
			const offset = (await file.stat()).size - 64;
			const hash = fingerprint(vault);
			for await (const chunk of file.createReadStream({ end: offset - 1, autoClose: false })) {
				signal.throwIfAborted();
				hash.update(chunk as Buffer);
			}
			const { bytesWritten } = await file.write(hash.digest('hex'), offset, 'ascii');
			if (bytesWritten !== 64) throw new Error('Incomplete ZIP comment.');
			await file.sync();
		} finally {
			await file.close();
		}
	} finally {
		output.destroy();
		await writing;
	}
}

export async function exportZip(vault: string, destination: string, snapshot: Snapshot, name: string, css = '', signal = new AbortController().signal, rich?: RichContent) {
	signal.throwIfAborted();
	if (snapshot.uncached.length) throw new Error('Wait for indexing to finish: ' + snapshot.uncached[0]);
	const source = await realpath(vault);
	const target = await zipTarget(source, destination);
	const previous = await previousZip(target, source, signal);
	const work = await mkdtemp(win32.join(win32.dirname(target), '.wiki-export-'));
	const staged = win32.join(work, 'new.zip');
	try {
		await buildZip(staged, source, snapshot, name, css, signal, rich);
		if (await zipTarget(source, destination) !== target || await previousZip(target, source, signal) !== previous) {
			throw new Error('Destination changed during export.');
		}
		signal.throwIfAborted();
		if (previous) await rename(staged, target);
		else await link(staged, target);
		return target;
	} finally {
		await unlink(staged).catch(() => undefined);
		await rmdir(work).catch(() => undefined);
	}
}
