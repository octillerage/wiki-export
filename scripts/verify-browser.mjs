import { format } from 'node:util';
import { chromium, firefox } from 'playwright';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';

const [folder, mode] = process.argv.slice(2);
const url = file => pathToFileURL(join(folder, file)).href;
for (const engine of [chromium, firefox]) {
	const browser = await engine.launch(engine === chromium ? { channel: 'msedge' } : {});
	const errors = [];
	try {
		const context = await browser.newContext({offline:true, acceptDownloads:true});
		const page = await context.newPage();
		page.setDefaultTimeout(6000);
		page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
		page.on('pageerror', e => errors.push(e.message));
		page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,180)); });
		const start = performance.now();
		await page.goto(url('Open Wiki.html'));
		const input = page.locator('header input');
		await input.waitFor();
		const cold = performance.now() - start;
		reportLine(engine.name(), browser.version(), 'cold ms', Math.round(cold));
		if (mode === 'bench') {
			const data = await page.evaluate(async () => {
				const input = document.querySelector('header input');
				const group = document.querySelector('details');
				const frame = () => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
				const search = word => {input.value = word;input.dispatchEvent(new Event('input'));};
				const result = {};
				for (const action of ['toggle','suggest','rank']) {
					const times = [];
					search('');
					for (let i=0;i<53;i++) {
						const begin = performance.now();
						if (action === 'toggle') group.querySelector('summary').click();
						else search(action === 'suggest' ? ['ze','zep'][i%2] : ['flux turbine','analysis'][i%2]);
						await frame();
						if (i >= 3) times.push(performance.now()-begin);
						if (action === 'toggle' && group.open && !group.querySelector('a')) throw Error('Missing branch');
						if (action === 'suggest' && document.querySelector('nav button')?.textContent !== 'zephyr') throw Error('No suggestion');
						if (action === 'rank' && !document.querySelector('nav div a')) throw Error('No results');
					}
					result[action] = times.sort((a,b)=>a-b)[47];
				}
				return result;
			});
			reportLine(JSON.stringify(data), 'reader bytes', (await stat(join(folder,'reader.js'))).size);
		} else {
			await page.locator('nav summary').filter({hasText:'Guides'}).click();
			await page.locator('nav a').filter({hasText:'Start here'}).click();
			await input.waitFor();
			assert.equal(await page.locator('math').count(),2);
			assert.equal(await page.locator('.mermaid svg').count(),1);
			assert.equal(await page.locator('table').count(),1);
			await input.fill('zep');
			await input.press('ArrowDown');
			assert.equal(await page.evaluate(()=>document.activeElement.textContent),'zephyr');
			assert.equal(await page.locator('nav div a:visible').first().textContent(),'Reference/Overview');
			await input.fill('zzzzzz');
			assert.equal(await page.locator('[role=status]').textContent(),'No matches');
			await input.press('Escape');
			await input.fill('flux');
			assert.equal(await page.locator('nav div a:visible').first().textContent(),'Guides/Start here');
			await input.press('Escape');
			await page.locator('section a').filter({hasText:'Home'}).first().click();
			await page.locator('main a').filter({hasText:'Guide'}).first().click();
			await page.waitForURL('**#section-setup');
			await page.goto(url('pages/Media check/Examples.html'));
			assert.ok(await page.locator('img.drawing').evaluate(img=>img.naturalWidth>0));
			assert.equal(await page.locator('input[type=checkbox]:disabled').count(),2);
			await page.goto(url('pages/Media check/Manual.html'));
			const pages=page.locator('.pdf-pages');
			assert.equal(await pages.locator('img').count(),3);
			assert.ok(await pages.evaluate(panel=>panel.scrollTop>0));
			for(const [label,name] of [['Download PDF','Field Manual.pdf'],['Download image','Unlinked picture.png']]) {
				const download = page.waitForEvent('download');
				await page.getByText(label,{exact:true}).click();
				const saved = await download;
				assert.equal(saved.suggestedFilename(),name);
				assert.deepEqual(await readFile(await saved.path()),await readFile(join(folder,'assets','Media check',name)));
			}
		}
		assert.deepEqual(errors,[]);
		reportLine('PASS');
	} finally {
		if(errors.length)reportLine(errors.slice(0,4));
		await browser.close();
	}
}

function reportLine(...args) {
	process.stdout.write(format(...args) + '\n');
}
