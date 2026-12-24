import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { browserZip } from '../src/browser-zip.ts';
import { snapshot } from './export-fixture.mjs';

const graph=snapshot(['Home'],['video.mp4','diagram.png']);
const data=new Uint8Array(640000).fill(82);
const adapter={stat:async()=>({type:'file',size:data.length,mtime:1}),readBinary:async()=>data.slice().buffer};
function verify(bytes) {
	const files=unzipSync(bytes);
	assert.ok(files['Open Wiki.html'] && files['About.html'] && files['reader.js']);
	assert.deepEqual(files['assets/video.mp4'],data);
	assert.deepEqual(files['assets/diagram.png'],data);
	assert.ok(files['downloads/0.html']);
	for (const page of ['Open Wiki.html','Search.html','pages/Home.html','About.html']) {
		const html=new TextDecoder().decode(files[page]);
		assert.match(html,/<template id="wiki-parts">/);
		assert.match(html,/<svg xmlns="http:\/\/www.w3.org\/2000\/svg">/);
	}
	for (const script of ['reader.js','search.js']) {
		const js=new TextDecoder().decode(files[script]);
		assert.match(js,/importNode/);
		assert.doesNotMatch(js,/document\.createElement|require\(/);
	}
}
test('browser ZIP preserves notes and media without a native picker',async()=>{
	const result=await browserZip(adapter,undefined,graph,'Sample','',new AbortController().signal);
	assert.equal(result.blob.size,result.bytes);
	verify(new Uint8Array(await result.blob.arrayBuffer()));
});
test('browser ZIP writes to the chosen handle and aborts incomplete writes',async()=>{
	const chunks=[];
	let closed=0,aborted=0;
	const file={name:'Test.zip',createWritable:async()=>({
		write:async chunk=>{chunks.push(chunk);},close:async()=>{closed++;},abort:async()=>{aborted++;},
	})};
	const control=new AbortController();
	const result=await browserZip(adapter,file,graph,'Sample','',control.signal);
	assert.equal(result.blob,undefined);
	assert.equal(closed,1);
	verify(new Uint8Array(await new Blob(chunks).arrayBuffer()));
	await assert.rejects(browserZip({...adapter,readBinary:async()=>{control.abort();return data.buffer;}},file,graph,'Sample','',control.signal));
	assert.equal(aborted,1);
	assert.equal(closed,1);
});
