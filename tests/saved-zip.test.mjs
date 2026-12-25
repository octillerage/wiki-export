import {test} from 'node:test';
import assert from 'node:assert/strict';
import {archiveName,checkSavedZip} from '../src/saved-zip.ts';
import {zipSync} from 'fflate';
test('timestamped name and saved download check',async()=>{
	const name=archiveName('Vault',new Date(2026,11,25,9,8,7));
	assert.equal(name,'Vault-Wiki-2026-12-25_09-08-07.zip');
	const bytes=zipSync({'sample.mp4':new Uint8Array(100000)},{level:0});
	const original=new Blob([bytes]);
	assert.equal(await checkSavedZip(new File([bytes],name),original),'');
	assert.ok(await checkSavedZip(new File([bytes],name+'.tmp'),original));
	assert.ok(await checkSavedZip(new File([bytes.slice(0,-20)],name),original));
	bytes[bytes.length-30]^=1;
	assert.ok(await checkSavedZip(new File([bytes],name),original));
});
