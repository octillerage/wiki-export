import assert from 'node:assert/strict';
import test from 'node:test';
import { assertSeparatePaths } from '../tests/node/destination.ts';

test('assertSeparatePaths', async (t) => {
	await t.test('allows separate paths on different drives', () => {
		assertSeparatePaths('C:\\Vault', 'D:\\Dest');
	});

	await t.test('allows separate paths on the same drive', () => {
		assertSeparatePaths('C:\\Vault', 'C:\\Other');
	});

	await t.test('rejects equal paths', () => {
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'C:\\Vault'), /cannot be the same/i);
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'c:\\vault'), /cannot be the same/i);
	});

	await t.test('rejects destination at a drive root', () => {
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'C:\\'), /cannot be a drive root/i);
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'D:\\'), /cannot be a drive root/i);
	});

	await t.test('rejects destination inside the vault', () => {
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'C:\\Vault\\Sub'), /is inside the vault/i);
	});

	await t.test('rejects vault inside the destination', () => {
		assert.throws(() => assertSeparatePaths('C:\\Vault\\Sub', 'C:\\Vault'), /is inside the destination/i);
	});

	await t.test('handles mixed separators and case sensitivity', () => {
		assertSeparatePaths('C:/Vault', 'C:\\Other');
		assertSeparatePaths('C:\\Vault', 'c:/other');
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'C:/vault/sub'), /is inside the vault/i);
	});

	await t.test('handles .. segments', () => {
		// C:\Vault\..\Other -> C:\Other
		assertSeparatePaths('C:\\Vault', 'C:\\Vault\\..\\Other');
		// C:\Vault\Sub\..\.. -> C:\
		assert.throws(() => assertSeparatePaths('C:\\Vault', 'C:\\Vault\\Sub\\..\\..'), /cannot be a drive root/i);
	});

	await t.test('regression: rejects invalid/relative-looking paths when paired with absolute paths', () => {
		const absolute = 'C:\\Other';
		const invalidPaths = ['out', 'D:out', '/out', '//server/share/out', ''];
		for (const p of invalidPaths) {
			assert.throws(() => assertSeparatePaths(absolute, p), /must be an absolute path/i);
			if (p==='//server/share/out') assert.doesNotThrow(()=>assertSeparatePaths(p,absolute));
			else assert.throws(() => assertSeparatePaths(p, absolute), /must be an absolute path/i);
		}
	});

	await t.test('regression: rejects vault/destination relationship with ..backup', () => {
		assert.throws(() => assertSeparatePaths('C:/Vault', 'C:/Vault/..backup'), /is inside the vault/i);
		assert.throws(() => assertSeparatePaths('C:/Vault/..backup', 'C:/Vault'), /is inside the destination/i);
	});

	await t.test('regression: accepts sibling paths', () => {
		assertSeparatePaths('C:/Vault', 'C:/Vault-copy');
		assertSeparatePaths('C:/Vault-copy', 'C:/Vault');
	});
});

test('UNC vault paths support local exports while device paths and network destinations stay blocked',()=>{
	for (const path of ['//netapp/team/notes','\\\\netapp\\shared docs\\Vault']) assert.doesNotThrow(()=>assertSeparatePaths(path,'C:/Downloads/test.zip'));
	for (const path of ['//netapp','//./pipe/test','//?/C:/notes','//?/UNC/netapp/share']) assert.throws(()=>assertSeparatePaths(path,'C:/Downloads/test.zip'));
	assert.throws(()=>assertSeparatePaths('C:/notes','//netapp/share/out.zip'));
});
