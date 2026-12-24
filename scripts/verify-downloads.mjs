import { strict as assert } from 'node:assert';
import { mkdtemp, writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { chromium, firefox } from 'playwright';
import { unzipSync } from 'fflate';
import { snapshot } from '../tests/export-fixture.mjs';
import { exportZip } from '../tests/node/archive.ts';

const channels=process.argv.slice(2);
if (!channels.length) channels.push('msedge','chrome','firefox');
const root=await mkdtemp(join(tmpdir(),'wiki files # '));
try {
	const vault=join(root,'vault');
	const output=join(root,'reader');
	const zip=join(root,'wiki.zip');
	await mkdir(join(vault,'Folder'),{recursive:true});
	const names=['Map #1 & 旧.pdf','chart.png','empty.xlsx','data.zip','photo.gif','Draft.html'];
	const files=names.map(n=>'Folder/'+n);
	const graph=snapshot(['Home','Diagram.excalidraw'],files);
	for (const note of graph.notes) await writeFile(join(vault,note.path),note.markdown);
	for (const [i,f] of files.entries()) {
		const data=[Buffer.from('%PDF-1.7\n'),Buffer.from([0,255,12]),Buffer.alloc(0),Buffer.alloc(16*1024**2+5,177),Buffer.from('GIF89a'),Buffer.from('<script>throw Error("executed")</script>')][i];
		await writeFile(join(vault,f),data);
	}
	await exportZip(vault,zip,graph,'Download test');
	for (const [path,bytes] of Object.entries(unzipSync(await readFile(zip)))) {
		const target=join(output,path);
		await mkdir(dirname(target),{recursive:true});
		await writeFile(target,bytes);
	}
	for (const channel of channels) {
		const browser=await (channel==='firefox'?firefox.launch():chromium.launch({channel}));
		try {
			const page=await browser.newPage({offline:true,acceptDownloads:true});
			page.setDefaultTimeout(7000);
			const errors=[];
			page.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url());});
			page.on('pageerror',e=>errors.push(e.message));
			page.on('console',m=>{if (m.type()==='error') errors.push(m.text().slice(0,140));});
			async function verify(locator,name,source) {
				const [save]=await Promise.all([page.waitForEvent('download'),locator.click()]);
				assert.equal(save.suggestedFilename(),name);
				assert.ok((await readFile(await save.path())).equals(await readFile(join(vault,source))));
				await page.locator('a[aria-busy=true]').first().waitFor({state:'detached'});
				process.stdout.write(channel+' '+name+' OK\n');
			}
			await page.goto(pathToFileURL(join(output,'Files.html')).href);
			for (const i of [0,0,1,2,3,4,5]) {
				await verify(page.locator('li').filter({hasText:names[i]}).locator('a[download]').first(),names[i],files[i]);
			}
			await page.goto(pathToFileURL(join(output,'pages/Diagram.excalidraw.html')).href);
			await verify(page.locator('main a[download]').first(),'Diagram.excalidraw.md','Diagram.excalidraw.md');
			assert.deepEqual(errors,[]);
		} finally { await browser.close(); }
	}
} finally { await rm(root,{recursive:true,force:true}); }
