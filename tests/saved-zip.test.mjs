import {test} from 'node:test';
import assert from 'node:assert/strict';
import {archiveName,windowsSize} from '../src/saved-zip.ts';
test('timestamped name',async()=>{
	const name=archiveName('Vault',new Date(2026,11,25,9,8,7));
	assert.equal(name,'Vault-Wiki-2026-12-25_09-08-07.zip');
});

test('Windows size display matches Explorer and Properties',()=>{
	assert.deepEqual(windowsSize(10196996186,'en-US'),{label:'9.49 GB',explorer:'9,958,005 KB',properties:'10,196,996,186 bytes'});
	assert.equal(windowsSize(1024).explorer,'1 KB');
	assert.equal(windowsSize(1025).explorer,'2 KB');
});
