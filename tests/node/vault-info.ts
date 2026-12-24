// Node-only regression harness for the previous filesystem exporter.
import { readFile, readdir, stat, realpath } from 'node:fs/promises';
import { win32 } from 'node:path';
import { sourceFile } from './destination.ts';
import type { ExportInfo } from '../../src/home.ts';
import { collectProfile } from '../../src/profile-data.ts';
export * from '../../src/profile-data.ts';
export async function vaultProfile(root:string,folder:string,info:ExportInfo,palette:Record<string,string>) {
	const dir=win32.join(root,folder);
	return collectProfile({
		async text(rel) {
			const file=await sourceFile(root,folder+'/'+rel);
			if(file.toLowerCase()!==win32.join(dir,rel).toLowerCase()||(await stat(file)).size>4194304) return null;
			return readFile(file,'utf8');
		},
		async names(rel) {
			const path=win32.join(dir,rel);
			if((await realpath(path)).toLowerCase()!==path.toLowerCase()) return [];
			return readdir(path);
		},
	},info,palette);
}
