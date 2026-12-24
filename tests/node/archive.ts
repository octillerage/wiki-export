// Node-only regression harness for the previous filesystem exporter.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat, link, mkdtemp, open, readFile, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { win32 } from 'node:path';
import { ZipFile } from 'yazl';
import { Readable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { assertSeparatePaths, inspectPath, resolveCandidate, sourceFile } from './destination.ts';
import type { Snapshot, RichContent } from '../../src/markdown.ts';
import { outputPath } from '../../src/paths.ts';
import { StorageReport } from '../../src/storage.ts';
import type { PackingMeter } from '../../src/progress.ts';
import { pack } from '../../src/pack.ts';
export { needsDownloadCopy } from '../../src/pack.ts';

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

async function buildZip(path: string, vault: string, snapshot: Snapshot, name: string, css: string, signal: AbortSignal, rich?: RichContent, meter?: PackingMeter) {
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

	const storage=new StorageReport();
	async function add(entry: string, content: string | Uint8Array | AsyncIterable<Uint8Array>, compress = true, owner = '', extra = false) {
		signal.throwIfAborted();
		if (failure) throw failure;
		outputPath(entry);
		const key = entry.normalize().toLowerCase();
		if (seen.has(key) || Buffer.byteLength(entry) > 65535) throw new Error('Invalid ZIP entry: ' + entry);
		seen.add(key);
		const source=typeof content === 'string' || content instanceof Uint8Array ? [Buffer.from(content)] : content;
		let bytes=0;
		async function* measured() {
			for await (const chunk of source) {
				bytes+=chunk.length;
				yield chunk;
			}
		}
		const input=Readable.from(measured(), { objectMode:false });
		active = input;
		try {
			zip.addReadStream(input, entry, {compressionLevel: compress ? 3 : 0});
			await finished(input, { cleanup: true });
			storage.record(entry,owner,bytes,extra);
			meter?.entry(entry,destination.bytesWritten,entry.startsWith('pages/'));
		} finally {
			active = undefined;
			input.destroy();
		}
	}
	try {
		await pack({resolve:path=>sourceFile(vault,path),stat,read:path=>readFile(path),stream:path=>createReadStream(path)},add,storage,destination,snapshot,name,css,signal,rich,meter);
		// Reserve the comment before hashing so previous ZIP32 exports stay compatible.
		zip.end({ forceZip64Format: false, comment: '0'.repeat(64) });
		await writing;
		if (failure) throw failure;
		const file = await open(path, 'r+');
		try {
			const offset = (await file.stat()).size - 64;
			let checked=0;
			meter?.check(offset+64,checked);
			const hash = fingerprint(vault);
			for await (const chunk of file.createReadStream({ end: offset - 1, autoClose: false })) {
				signal.throwIfAborted();
				hash.update(chunk as Buffer);
				checked+=(chunk as Buffer).length;
				meter?.check(offset+64,checked);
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

// Capture the exact regular file accepted by the native Save dialog before reading the vault.
export async function selectedZip(target:string) {
	const file=await inspectPath(target);
	if (file && (!file.isFile() || file.isSymbolicLink() || file.nlink!==1)) {
		throw new Error('Choose a ZIP filename without links or shortcuts.');
	}
	return { target, identity:file ? [file.dev,file.ino,file.birthtimeMs,file.ctimeMs,file.mtimeMs,file.size].join(':') : null };
}
export async function exportZip(vault: string, destination: string, snapshot: Snapshot, name: string, css = '', signal = new AbortController().signal, rich?: RichContent, meter?: PackingMeter, selection?: Awaited<ReturnType<typeof selectedZip>>) {
	signal.throwIfAborted();
	if (snapshot.uncached.length) throw new Error('Wait for indexing to finish: ' + snapshot.uncached[0]);
	const source = await realpath(vault);
	const target = await zipTarget(source, destination);
	const identify = async () => selection ? (await selectedZip(target)).identity : previousZip(target,source,signal);
	const previous=await identify();
	if (selection && (selection.target!==target || selection.identity!==previous)) throw new Error('Destination changed after selection. Please save again.');
	const work = await mkdtemp(win32.join(win32.dirname(target), '.wiki-export-'));
	const staged = win32.join(work, 'new.zip');
	try {
		await buildZip(staged, source, snapshot, name, css, signal, rich, meter);
		meter?.save();
		if (await zipTarget(source, destination) !== target || await identify() !== previous) {
			throw new Error('Destination changed during export.');
		}
		signal.throwIfAborted();
		try {
			if (previous) await rename(staged, target);
			else await link(staged, target);
		} catch (error) {
			if (error instanceof Error && 'code' in error && ['EPERM','EBUSY','EACCES'].includes(String(error.code))) {
				throw new Error('Windows could not save the ZIP. Close any app using it, check folder permissions or choose a new filename.');
			}
			throw error;
		}
		return target;
	} finally {
		await unlink(staged).catch(() => undefined);
		await rmdir(work).catch(() => undefined);
	}
}
