import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { fixture, snapshot, contents } from './export-fixture.mjs';

import { unzipSync } from 'fflate';
import { exportZip, zipTarget } from '../src/archive.ts';
import { lookup, makeIndex, readerScript } from '../src/reader.ts';
import { safeStyle } from '../src/theme.ts';
import { Script } from 'node:vm';

test('ZIP is self-contained, cleanly replaced, and preserves source and prior bytes on failure', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root, 'My Wiki.zip');
	const source = await contents(vault);
	const first = snapshot(['A & B/旧', 'Removed'], ['diagram.png']);
	await exportZip(vault, path, first, 'My Wiki');
	const before = await readFile(path);
	const entries = unzipSync(before);
	assert.deepEqual(Object.keys(entries).sort(), ['About.html','Files.html','Open Wiki.html','Search.html','assets/diagram.png','downloads/0.html','file-pages/diagram.png.html','pages/A & B/旧.html','pages/Removed.html','reader.js','search.js','wiki.css']);
	const deep = Buffer.from(entries['pages/A & B/旧.html']).toString();
	assert.match(deep, /\.\.\/\.\.\/Open%20Wiki.html/);
	assert.match(deep, /script-src 'nonce-/);
	assert.match(deep, /\.\.\/\.\.\/reader.js/);
	assert.doesNotMatch(deep, /Removed/);
	assert.deepEqual([...entries['assets/diagram.png']], [1,2,3]);
	await assert.rejects(exportZip(vault, path, snapshot(['New'], ['missing.png']), 'New'));
	const control = new AbortController();
	control.abort();
	await assert.rejects(exportZip(vault, path, first, 'My Wiki', '', control.signal));
	assert.deepEqual(await readFile(path), before);
	await exportZip(vault, path, snapshot(['New']), 'New');
	const updated = unzipSync(await readFile(path));
	assert.ok(updated['pages/New.html']);
	assert.ok(!updated['pages/Removed.html']);
	assert.doesNotMatch(Buffer.from(updated['reader.js']).toString(), /Removed/);
	assert.deepEqual(await contents(vault), source);
	assert.deepEqual((await readdir(root)).sort(), ['My Wiki.zip','Vault']);
});

test('ZIP rejects unrelated files, edited archives, overlaps, junctions and invalid entries', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root, 'Example.zip');
	await writeFile(path, 'private');
	await assert.rejects(exportZip(vault, path, snapshot(), 'Demo'));
	assert.equal(await readFile(path, 'utf8'), 'private');
	await assert.rejects(zipTarget(vault, join(vault, 'test.zip')));
	await assert.rejects(zipTarget(vault, join(root, 'test.txt')));
	await symlink(vault, join(root, 'alias'), 'junction');
	await assert.rejects(zipTarget(vault, join(root, 'alias/out.zip')));
	const out = join(root, 'next.zip');
	await assert.rejects(exportZip(vault, out, { ...snapshot(), attachments: ['../Example.zip'] }, 'Demo'));
	await exportZip(vault, out, snapshot(), 'Demo');
	const edited = await readFile(out);
	edited[0] = 0;
	await writeFile(out, edited);
	await assert.rejects(exportZip(vault, out, snapshot(), 'Demo'), /modified/);
	assert.deepEqual(await readFile(out), edited);
});

test('reader ranks, autocompletes, searches Unicode and keeps user data inert', () => {
	const notes = snapshot(['Guides/Overview','Reference/Overview','Flux','A #']).notes;
	notes[0].markdown = 'zephyr flux Δοκιμή';
	notes[1].markdown = 'zephyr zephyr zephyr';
	const [,urls,terms] = makeIndex(notes);
	assert.deepEqual(lookup(terms, 'zep').suggestions, ['zephyr']);
	assert.deepEqual(lookup(terms, 'zephyr').ids, [1,0]);
	assert.deepEqual(lookup(terms, 'flux').ids, [2,0]);
	assert.deepEqual(lookup(terms, 'flux Δοκιμή').ids, [0]);
	assert.deepEqual(lookup(terms, 'nonsense').ids, []);
	assert.match(urls[3], /A%20%23/);
	const code = readerScript(notes);
	new Script(code);
	assert.doesNotMatch(code, /fetch\(|require\(|innerHTML/);
	for (const css of ['url(https://x)', 'uRl(foo)', 'red;display:none', '@import', 'image(foo)', 'var(--x)']) assert.equal(safeStyle(css), false);
	assert.ok(safeStyle('rgb(1, 2, 3)'));
});

test('cancellation during staging leaves the last ZIP intact and no temporary files', async t => {
	const { root, vault } = await fixture(t);
	const path = join(root, 'Wiki.zip');
	await exportZip(vault, path, snapshot(), 'Original');
	const before = await readFile(path);
	const control = new AbortController();
	const next = snapshot(['Updated'], ['diagram.png']);
	next.attachments[Symbol.iterator] = () => {
		control.abort();
		return [][Symbol.iterator]();
	};
	await assert.rejects(exportZip(vault, path, next, 'Updated', '', control.signal), { name: 'AbortError' });
	assert.deepEqual(await readFile(path), before);
	assert.deepEqual((await readdir(root)).sort(), ['Vault', 'Wiki.zip']);
});

test('interrupted ZIP staging preserves the previous export and allows retry', async t => {
	const { vault, root } = await fixture(t);
	const path = join(root, 'Wiki.zip');
	await exportZip(vault, path, snapshot(), 'Original');
	const original = await readFile(path);
	await writeFile(join(vault, 'test.pdf'), 'fixture');
	const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
		import { snapshot } from './tests/export-fixture.mjs';
		import { exportZip } from './src/archive.ts';
		import { readdir, stat } from 'node:fs/promises';
		import { dirname, join } from 'node:path';
		const next = snapshot(['Changed'], ['diagram.png']);
		next.notes[0].references.push({ embedded: true, target: 'test.pdf' });
		next.attachments.push('test.pdf');
		const root = dirname(process.argv[2]);
		async function* pdf() {
			const folder = (await readdir(root)).find(n => n.startsWith('.wiki-export-'));
			while (!(await stat(join(root, folder, 'new.zip'))).size) await new Promise(resolve => setTimeout(resolve, 5));
			process.exit(42);
		}
		await exportZip(process.argv[1], process.argv[2], next, 'Changed', '', undefined, { diagrams: new Map(), pdf });
	`, vault, path], { encoding: 'utf8', timeout: 10000 });
	assert.equal(child.status, 42, child.stderr);
	assert.deepEqual(await readFile(path), original);
	const orphan = (await readdir(root)).find(entry => entry.startsWith('.wiki-export-'));
	assert.ok(orphan);
	const partial = join(root, orphan, 'new.zip');
	const bytes = await readFile(partial);
	assert.ok(bytes.length);
	await exportZip(vault, path, snapshot(['Recovered']), 'Recovered');
	assert.ok(unzipSync(await readFile(path))['pages/Recovered.html']);
	assert.deepEqual(await readFile(partial), bytes);
});

test('progress counts sources once, reports real ZIP bytes and reconciles extracted storage',async t=>{
	const {root,vault}=await fixture(t);
	const {packingMeter}=await import('../src/progress.ts');
	const updates=[];
	const path=join(root,'Test.zip');
	const meter=packingMeter(new Map([['pages/Home.html',2000],['assets/diagram.png',6]]),u=>updates.push(u));
	await exportZip(vault,path,snapshot(['Home'],['diagram.png']),'Test','',undefined,undefined,meter);
	const zip=await readFile(path);
	const entries=unzipSync(zip);
	const total=Object.values(entries).reduce((sum,data)=>sum+data.length,0);
	const about=Buffer.from(entries['About.html']).toString();
	assert(about.includes(total.toLocaleString('en-US')+' bytes'));
	assert.match(about,/Offline download copies/);
	assert.match(about,/diagram\.png<\/td><td>3 B/);
	assert.equal(updates.at(-1).bytes,zip.length);
	assert.equal(updates.at(-1).completed,2);
	assert.equal(updates.at(-1).phase,'saving');
	assert(updates.every((u,i)=>u.completed<=2&&u.fraction>=(updates[i-1]?.fraction??0)));
});

test('cancel from live progress leaves the existing archive untouched',async t=>{
	const {root,vault}=await fixture(t);
	const {packingMeter}=await import('../src/progress.ts');
	const path=join(root,'Test.zip');
	await exportZip(vault,path,snapshot(),'Original');
	const before=await readFile(path);
	const abort=new AbortController();
	const meter=packingMeter(new Map([['pages/Home.html',2000]]),u=>{if(u.completed)abort.abort();});
	await assert.rejects(exportZip(vault,path,snapshot(),'Next','',abort.signal,undefined,meter),{name:'AbortError'});
	assert.deepEqual(await readFile(path),before);
	assert.deepEqual((await readdir(root)).sort(),['Test.zip','Vault']);
});

test('a confirmed native Save may replace an older ZIP but cannot overwrite later edits',async t=>{
	const {root,vault}=await fixture(t);
	const {selectedZip}=await import('../src/archive.ts');
	const path=join(root,'Downloads.zip');
	await writeFile(path,'prior archive');
	const selection=await selectedZip(path);
	await assert.rejects(exportZip(vault,path,snapshot(),'Test'),/new ZIP filename/);
	await exportZip(vault,path,snapshot(),'Test','',undefined,undefined,undefined,selection);
	assert(unzipSync(await readFile(path))['Open Wiki.html']);
	const changed=await selectedZip(path);
	await writeFile(path,'updated externally');
	await assert.rejects(exportZip(vault,path,snapshot(),'Test','',undefined,undefined,undefined,changed),/changed after selection/);
	assert.equal(await readFile(path,'utf8'),'updated externally');
});

test('attachments alone produce a browsable home with image, PDF and drawing links',async t=>{
	const {root,vault}=await fixture(t);
	const path=join(root,'Media.zip');
	await writeFile(join(vault,'Plan.excalidraw'),JSON.stringify({elements:[{type:'rectangle',width:42,height:24,x:0,y:0}]}));
	await writeFile(join(vault,'Book.pdf'),'%PDF');
	await exportZip(vault,path,snapshot([],['Plan.excalidraw','Book.pdf','diagram.png']),'Test');
	const zip=unzipSync(await readFile(path));
	for(const html of ['Open Wiki.html','Files.html']){
		const text=Buffer.from(zip[html]).toString();
		assert.match(text,/data-view-image href="drawings\/Plan.excalidraw.svg"/);
		assert.match(text,/data-view-image href="assets\/diagram.png"/);
		assert.match(text,/<a target="_blank" rel="noopener noreferrer" href="assets\/Book.pdf">Book.pdf/);
	}
});

test('video keeps its original bytes without a duplicate download script', async t => {
	const { root, vault } = await fixture(t);
	const target = join(root, 'Video.zip');
	const original = Buffer.from([1, 23, 42, 255]);
	await writeFile(join(vault, 'Movie.MP4'), original);
	await exportZip(vault, target, snapshot(['Home'], ['Movie.MP4']), 'Video');
	const entries = unzipSync(await readFile(target));
	assert.match(Buffer.from(entries['Files.html']).toString(), /Files in the vault that no note links to or embeds/);
	assert.match(Buffer.from(entries['file-pages/Movie.MP4.html']).toString(), /<video controls.*assets\/Movie\.MP4/);
	assert.deepEqual(Buffer.from(entries['assets/Movie.MP4']), original);
	assert.equal(Object.keys(entries).some(path => path.startsWith('downloads/')), false);
});

test('both searches navigate to the same nested attachment pages without changing note IDs', async () => {
	const { searchRows } = await import('../src/search.ts');
	const { notes, attachments } = snapshot(['Home'], ['A/Clip #1.mp4','B/Clip #1.mp4']);
	const [names,urls,terms] = makeIndex(notes,attachments);
	assert.deepEqual(names,['Home', ...attachments]);
	assert.deepEqual(lookup(terms,'clip mp4').ids.sort(),[1,2]);
	assert.deepEqual(urls.slice(1),['file-pages/A/Clip%20%231.mp4.html','file-pages/B/Clip%20%231.mp4.html']);
	assert.deepEqual(searchRows(notes,attachments).map(row=>row.url),urls);
});

test('page controls are scoped to notes and their shared search follows both buttons',async t=>{
	const {root,vault}=await fixture(t);
	const target=join(root,'Panels.zip');
	await exportZip(vault,target,snapshot(['Home'],['diagram.png']),'Panels');
	const zip=unzipSync(await readFile(target));
	const text=path=>Buffer.from(zip[path]).toString();
	assert.match(text('pages/Home.html'),/<\/main><aside id="page-panel" data-note="Home"[\s\S]*id="page-contents" aria-pressed="true"[\s\S]*id="page-links" aria-pressed="false"[\s\S]*id="page-filter"[\s\S]*id="page-results"/);
	for (const path of ['Files.html','About.html','Search.html','file-pages/diagram.png.html']) assert.doesNotMatch(text(path),/id="page-panel"/);
	new Script(text('reader.js'));
});

test('large originals and playable media avoid a duplicate ZIP payload',async ()=>{
	const {needsDownloadCopy}=await import('../src/archive.ts');
	assert.equal(needsDownloadCopy('notes.pdf',100*1024**2),true);
	assert.equal(needsDownloadCopy('notes.pdf',100*1024**2+1),false);
	assert.equal(needsDownloadCopy('clip.MP4',10),false);
});

test('Templater covers are local, shared, and placed after clickable properties',async t=>{
	const {root,vault}=await fixture(t);
	const graph=snapshot(['Home','Second']);
	const requests=[];
	const target=join(root,'Covers.zip');
	for(const note of graph.notes){
		note.markdown='![tp.web.random_picture](https://images.unsplash.com/photo-123-abc?w=900&h=300&utm_source=abc)\n\n# [Example](https://example.org/)';
		note.metadata={frontmatter:{url:'https://example.org/'}};
	}
	await exportZip(vault,target,graph,'Covers','',undefined,{diagrams:new Map(),loadCover:async url=>{requests.push(url);return Buffer.from([255,216,255,217]);}});
	const zip=unzipSync(await readFile(target));
	assert.equal(requests.length,1);
	assert.doesNotMatch(requests[0],/utm_source/);
	assert.ok(zip['covers/1.jpg']);
	const html=Buffer.from(zip['pages/Home.html']).toString();
	assert.match(html,/<dd><a href="https:\/\/example.org\/"/);
	assert.match(html,/<\/details><img class="note-cover" src="\.\.\/covers\/1.jpg"/);
	assert.doesNotMatch(html,/images.unsplash.com/);
	assert.doesNotMatch(Buffer.from(zip['About.html']).toString(),/Skipped online images/);
	const skippedCovers=[];
	const offline=join(root,'Offline.zip');
	await exportZip(vault,offline,graph,'Offline','',undefined,{diagrams:new Map(),skippedCovers,loadCover:async()=>{throw Error('offline');}});
	assert.equal(skippedCovers.length,1);
	const report=Buffer.from(unzipSync(await readFile(offline))['About.html']).toString();
	assert.match(report,/Skipped online images · 1/);
	assert.match(report,/Home, Second — <a href="https:\/\/images.unsplash.com\/photo-123-abc/);
});
