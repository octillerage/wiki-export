// Node-only regression harness for the previous filesystem exporter.
import { readFile, stat } from 'node:fs/promises';
import { renderPdf,type PdfLibrary } from '../../src/page-images.ts';
export * from '../../src/page-images.ts';
export async function* rasterize(lib:PdfLibrary,file:string,signal:AbortSignal,onlyPage?:number) {
	if ((await stat(file)).size > 128 * 1024 * 1024) return;
	yield* renderPdf(lib,()=>readFile(file,{signal}),signal,onlyPage);
}
