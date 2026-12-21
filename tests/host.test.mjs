import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverFiles, readNote, resolveTarget, collectReferences } from '../src/host.ts';

test('discoverFiles', async (t) => {
	await t.test('handles empty input', () => {
		let callCount = 0;
		const vault = {
			getFiles: () => {
				callCount++;
				return [];
			},
		};
		const result = discoverFiles(vault);
		assert.deepEqual(result, { notes: [], attachments: [] });
		assert.equal(callCount, 1);
	});

	await t.test('handles mixed fake list', () => {
		let callCount = 0;
		const files = Object.freeze([
			{ path: 'Guides/Overview.md' },
			{ path: 'assets/x.png' },
			{ path: 'Reference/Overview.MD' },
			{ path: 'Home.md' },
			{ path: 'LICENSE' },
			{ path: 'draft.md.bak' },
		].map(file => Object.freeze(file)));
		const vault = {
			getFiles: () => {
				callCount++;
				return files;
			},
		};
		const result = discoverFiles(vault);

		const expectedNotes = ['Guides/Overview.md', 'Reference/Overview.MD', 'Home.md'];
		const expectedAttachments = ['assets/x.png', 'LICENSE', 'draft.md.bak'];

		assert.deepEqual(result.notes, expectedNotes);
		assert.deepEqual(result.attachments, expectedAttachments);
		// Check that input was not mutated
		assert.deepEqual(files, [
			{ path: 'Guides/Overview.md' },
			{ path: 'assets/x.png' },
			{ path: 'Reference/Overview.MD' },
			{ path: 'Home.md' },
			{ path: 'LICENSE' },
			{ path: 'draft.md.bak' },
		]);

		assert.equal(callCount, 1);
	});
});

test('readNote', async (t) => {
	await t.test('returns correct data', async () => {
		const file = { path: 'test.md' };
		const app = {
			vault: {
				cachedRead: async (f) => 'hello world',
			},
			metadataCache: {
				getFileCache: (f) => ({ some: 'metadata' }),
			},
		};

		const result = await readNote(app, file);

		assert.strictEqual(result.path, 'test.md');
		assert.strictEqual(result.markdown, 'hello world');
		assert.deepEqual(result.metadata, { some: 'metadata' });
	});

	await t.test('handles null metadata', async () => {
		const file = { path: 'test.md' };
		const app = {
			vault: {
				cachedRead: async (f) => 'hello world',
			},
			metadataCache: {
				getFileCache: (f) => null,
			},
		};

		const result = await readNote(app, file);

		assert.strictEqual(result.path, 'test.md');
		assert.strictEqual(result.markdown, 'hello world');
		assert.strictEqual(result.metadata, null);
	});

	await t.test('metadata is a clone', async () => {
		const metadata = { links: [{ link: 'Home' }] };
		const file = { path: 'test.md' };
		const app = {
			vault: {
				cachedRead: async (f) => 'hello world',
			},
			metadataCache: {
				getFileCache: (f) => metadata,
			},
		};

		const result = await readNote(app, file);

		assert.notStrictEqual(result.metadata, metadata);
		metadata.links[0].link = 'Changed';
		assert.deepEqual(result.metadata, { links: [{ link: 'Home' }] });
	});

	await t.test('propagates read errors', async () => {
		const file = { path: 'error.md' };
		const app = {
			vault: {
				cachedRead: async (f) => {
					throw new Error('Read failed');
				},
			},
			metadataCache: {
				getFileCache: (f) => ({}),
			},
		};

		await assert.rejects(readNote(app, file), {
			message: 'Read failed',
		});
	});

	await t.test('verifies call counts and file identity', async () => {
		const file = { path: 'identity.md' };
		let vaultCalls = 0;
		let cacheCalls = 0;
		const app = {
			vault: {
				cachedRead: async (f) => {
					vaultCalls++;
					assert.strictEqual(f, file);
					return 'content';
				},
			},
			metadataCache: {
				getFileCache: (f) => {
					cacheCalls++;
					assert.strictEqual(f, file);
					return null;
				},
			},
		};

		await readNote(app, file);
		assert.strictEqual(vaultCalls, 1);
		assert.strictEqual(cacheCalls, 1);
	});
});

test('resolveTarget', async (t) => {
	await t.test('returns null for empty link', () => {
		const cache = { getFirstLinkpathDest: () => assert.fail('Unexpected lookup for an empty link') };
		assert.strictEqual(resolveTarget(cache, 'source.md', ''), null);
	});

	await t.test('returns sourcePath for fragment-only target', () => {
		const cache = { getFirstLinkpathDest: () => { throw new Error('Should not be called'); } };
		assert.strictEqual(resolveTarget(cache, 'source.md', '#Setup'), 'source.md');
	});

	await t.test('looks up Overview from Overview#Setup', () => {
		let calls = 0;
		const cache = {
			getFirstLinkpathDest: (linkpath, sourcePath) => {
				calls++;
				assert.strictEqual(linkpath, 'Overview');
				assert.strictEqual(sourcePath, 'Guides/Start here.md');
				return { path: 'Guides/Overview.md' };
			}
		};
		const result = resolveTarget(cache, 'Guides/Start here.md', 'Overview#Setup');
		assert.strictEqual(result, 'Guides/Overview.md');
		assert.strictEqual(calls, 1);
	});

	await t.test('returns null for missing target', () => {
		let calls = 0;
		const cache = {
			getFirstLinkpathDest: (linkpath, sourcePath) => {
				calls++;
				assert.strictEqual(linkpath, 'Missing');
				assert.strictEqual(sourcePath, 'source.md');
				return null;
			}
		};
		assert.strictEqual(resolveTarget(cache, 'source.md', 'Missing'), null);
		assert.strictEqual(calls, 1);
	});

	await t.test('handles assets/plot.svg correctly', () => {
		let calls = 0;
		const cache = {
			getFirstLinkpathDest: (linkpath, sourcePath) => {
				calls++;
				assert.strictEqual(linkpath, 'assets/plot.svg');
				assert.strictEqual(sourcePath, 'source.md');
				return { path: 'assets/plot.svg' };
			}
		};
		const result = resolveTarget(cache, 'source.md', 'assets/plot.svg');
		assert.strictEqual(result, 'assets/plot.svg');
		assert.strictEqual(calls, 1);
	});
});

test('collectReferences', async (t) => {
	await t.test('returns empty for null metadata', () => {
		const cache = { getFirstLinkpathDest: () => null };
		const result = collectReferences(cache, 'source.md', null);
		assert.deepEqual(result, { references: [], warnings: [] });
	});

	await t.test('collects links and embeds with various scenarios', () => {
		let resolveCalls = 0;
		const cache = {
			getFirstLinkpathDest: (linkpath, sourcePath) => {
				resolveCalls++;
				assert.strictEqual(sourcePath, 'source.md');
				if (linkpath === 'Overview') return { path: 'Guides/Overview.md' };
				if (linkpath === 'assets/plot.svg') return { path: 'assets/plot.svg' };
				return null;
			}
		};

		const metadata = {
			links: [
				{ link: 'Overview#Setup' }, // Found
				{ link: '#Local' },         // Fragment only -> returns sourcePath
				{ link: 'Missing' },        // Missing -> null
				{ link: 'https://google.com' }, // External -> skipped
				{ link: '//example.com' },  // External -> skipped
			],
			embeds: [
				{ link: 'assets/plot.svg' }, // Found
				{ link: 'missing_embed' },   // Missing -> null
			]
		};

		const result = collectReferences(cache, 'source.md', metadata);

		assert.strictEqual(result.references.length, 5);
		assert.deepEqual(result.references[0], { link: 'Overview#Setup', embedded: false, target: 'Guides/Overview.md' });
		assert.deepEqual(result.references[1], { link: '#Local', embedded: false, target: 'source.md' });
		assert.deepEqual(result.references[2], { link: 'Missing', embedded: false, target: null });
		assert.deepEqual(result.references[3], { link: 'assets/plot.svg', embedded: true, target: 'assets/plot.svg' });
		assert.deepEqual(result.references[4], { link: 'missing_embed', embedded: true, target: null });

		assert.strictEqual(result.warnings.length, 2);
		assert.deepEqual(result.warnings[0], { sourcePath: 'source.md', link: 'Missing' });
		assert.deepEqual(result.warnings[1], { sourcePath: 'source.md', link: 'missing_embed' });

		assert.strictEqual(resolveCalls, 4);
	});
});

test('external schemes and network paths never reach vault lookup', () => {
	const cache = { getFirstLinkpathDest: () => assert.fail('Unexpected lookup') };
	const entries = ['HTTPS://example.org', 'ftp://host', 'obsidian://open', 'web+app.v2-x:abc',
		'mailto:a@example.org', 'data:text/plain,abc', '//host/image'].map(link => ({ link }));
	for (const metadata of [{}, { links: entries }, { embeds: entries }]) {
		assert.deepEqual(collectReferences(cache, 'Home.md', metadata), { references: [], warnings: [] });
	}
});

test('preserves repeated unresolved targets and their fragments without mutating metadata', () => {
	const link = 'Missing#Section';
	const entry = Object.freeze({ link });
	const metadata = Object.freeze({ links: Object.freeze([entry, entry]), embeds: Object.freeze([entry]) });
	const cache = { getFirstLinkpathDest: () => null };
	const sourcePath = 'Home.md';
	assert.deepEqual(collectReferences(cache, sourcePath, metadata), {
		references: [false, false, true].map(embedded => ({ link, embedded, target: null })),
		warnings: Array.from({ length: 3 }, () => ({ sourcePath, link })),
	});
});
