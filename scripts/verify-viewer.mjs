import {chromium} from 'playwright';
import {snapshot} from '../tests/export-fixture.mjs';
import {exportZip} from '../tests/node/archive.ts';
import {retromaCss} from '../src/retroma.ts';
import {unzipSync} from 'fflate';
import {rmSync,mkdtempSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'wiki-viewer-'));
const vault=join(dir,'vault');
mkdirSync(vault);
const s=snapshot([],['Plan.excalidraw','Photo.png','Book.pdf']);
writeFileSync(join(vault,'Plan.excalidraw'),JSON.stringify({type:'excalidraw',elements:[{type:'rectangle',x:-400,y:50,width:18000,height:5000}]}));
writeFileSync(join(vault,'Photo.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=','base64'));
writeFileSync(join(vault,'Book.pdf'),'%PDF-1.7');
const zip=join(dir,'out.zip');
await exportZip(vault,zip,s,'Testing',retromaCss((k,f)=>f));
for(const [name,content] of Object.entries(unzipSync(readFileSync(zip)))){
 const file=join(dir,name);
 mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content);
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
try{
 const p=await browser.newPage({offline:true});
 const errors=[];
 p.setDefaultTimeout(3000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
 const go=name=>p.goto(pathToFileURL(join(dir,name)).href);
 await go('Open Wiki.html');
 const viewer=p.locator('dialog.wiki-viewer');
 const img=viewer.locator('img');
 const transform=()=>img.evaluate(el=>getComputedStyle(el).transform);
 assert.equal(await p.locator('main a[data-view-image]').count(),2);
 assert.equal(await p.locator('main a[href="assets/Book.pdf"]:not([download])').count(),1);
 await p.setViewportSize({width:320,height:640});
 const thumbnail=p.locator('main a[data-view-image]').first();
 const original=await thumbnail.textContent();
 await thumbnail.evaluate(el=>{el.textContent='Long diagram name '.repeat(20)+'.png';});
 await thumbnail.focus();await thumbnail.press('Enter');
 await img.evaluate(el=>el.decode());
 const closeBox=await viewer.getByRole('button',{name:'Close viewer'}).boundingBox();
 assert(closeBox.x>=0 && closeBox.x+closeBox.width<=320);
 assert(await viewer.evaluate(el=>el.scrollWidth<=el.clientWidth));
 const initial=await transform();
 await viewer.getByRole('button',{name:'Zoom in'}).click();
 assert.notEqual(initial,await transform());
 await viewer.getByRole('button',{name:'Fit image'}).click();
 assert.equal(initial,await transform());
 await p.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
 assert(await thumbnail.evaluate(el=>document.activeElement===el));
 await thumbnail.evaluate((el,name)=>{el.textContent=name;},original);
 await p.setViewportSize({width:1280,height:720});
 for(const name of ['Plan.excalidraw','Photo.png']){
  await p.getByText(name,{exact:true}).first().click();
  await img.evaluate(el=>el.decode());
  const before=await transform();
  await viewer.getByRole('button',{name:'Zoom in'}).click();
  const enlarged=await transform();
  assert.notEqual(before,enlarged);
  await p.mouse.move(460,330);await p.mouse.down();await p.mouse.move(580,370,{steps:5});await p.mouse.up();
  assert.notEqual(await transform(),enlarged);
  await viewer.getByRole('button',{name:'Fit image'}).click();
  assert.equal(await transform(),before);
  await p.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
 }
 await p.locator('nav').getByText('Browse files',{exact:true}).click();
 await p.waitForURL('**/Files.html');
 assert.equal(await p.locator('main a[data-view-image]').count(),2);
 const notes=snapshot(['Home','Map.excalidraw'],['Photo.png']);
 notes.notes[0].markdown='![[Photo.png]]';
 notes.notes[0].references=[{link:'Photo.png',target:'Photo.png',embedded:true}];
 notes.notes[1].markdown='---\nexcalidraw-plugin: parsed\n---\n## Drawing\n~~~json\n'+readFileSync(join(vault,'Plan.excalidraw'),'utf8')+'\n~~~';
 const second=join(dir,'notes.zip');
 await exportZip(vault,second,notes,'Notes');
 for(const [name,data] of Object.entries(unzipSync(readFileSync(second)))){
  const file=join(dir,'notes',name);
  mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);
 }
 for (const path of ['Home','Map.excalidraw']){
  await go('notes/pages/'+path+'.html');
  await p.locator('main img').first().click();
  await img.evaluate(el=>el.decode());
  const before=await transform();
  await p.mouse.move(450,350);await p.mouse.wheel(0,-100);
  await p.waitForFunction(value=>getComputedStyle(document.querySelector('dialog img')).transform!==value,before);
  await viewer.getByRole('button',{name:'Close viewer'}).click();
  assert(await viewer.isHidden());
 }
 const {buildSync}=await import('esbuild');
 const native=buildSync({entryPoints:['src/excalidraw.ts'],bundle:true,write:false,format:'iife',globalName:'rendering',minify:true});
 const probe=await browser.newPage({offline:true});
 await probe.addScriptTag({content:native.outputFiles[0].text});
 const result=await probe.evaluate(async()=>{
  let cleaned=false;
  const factory={getAPI:()=>({
   createSVG:async(path,fonts)=>{
    if(path!=='Board.excalidraw'||!fonts)throw Error('wrong parameters');
    return new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 100"><script>bad()</script><a href="https://example.invalid"><path d="M1 2L3 4" onclick="bad()"/></a><image href="https://example.invalid/logo.png"/><text x="5" y="50">Diagram</text></svg>','image/svg+xml').documentElement;
   },destroy:()=>{cleaned=true;}
  })};
  const svg=await window.rendering.nativeExporter({plugins:{plugins:{'obsidian-excalidraw-plugin':{ea:factory}}}})('Board.excalidraw');
  const picture=new Image();
  picture.src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  await picture.decode();
  return {svg,cleaned};
 });
 assert(result.cleaned);
 assert.match(result.svg,/Diagram/);
 assert.match(result.svg,/M1 2L3 4/);
 assert.doesNotMatch(result.svg,/bad\(\)|example.invalid|<script|onclick/);
 await probe.close();
 assert.deepEqual(errors,[]);
} finally {await browser.close();rmSync(dir,{recursive:true,force:true});}
