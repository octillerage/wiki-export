// Node-only regression harness for the previous filesystem exporter.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

export async function diskMedia(root:string, config:string, signal:AbortSignal) {
	const pending=[''];
	const media:string[]=[];
	while (pending.length) {
		signal.throwIfAborted();
		const folder=pending.pop()!;
		for (const item of await readdir(join(root,folder),{withFileTypes:true})) {
			signal.throwIfAborted();
			const path=folder+item.name;
			if (item.name.startsWith('.') || item.isSymbolicLink() || path.toLowerCase()===config.toLowerCase()) continue;
			if (item.isDirectory()) pending.push(path+'/');
			else if (item.isFile() && !item.name.toLowerCase().endsWith('.md')) media.push(path);
		}
	}
	return media;
}
