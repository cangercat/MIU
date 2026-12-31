import assert from 'node:assert/strict';
import {existsSync,readFileSync as read,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {unzipSync} from 'fflate';
import {gunzipSync} from 'node:zlib';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {handoff} from '../src/open.mjs';

mkdirSync('.qa',{recursive:true});
if(existsSync('.qa/pw'))process.env.PLAYWRIGHT_BROWSERS_PATH=resolve('.qa/pw');
const {chromium,webkit}=await import('playwright-core');
const engine=process.argv[2]||'chromium';
const local=process.env.CHROME_BIN||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/chromium');
const browser=await(engine==='webkit'?webkit:chromium).launch({headless:true,...(engine==='webkit'?{}:{executablePath:local}),timeout:30000});
const app=pathToFileURL(resolve('dist/MIU.html')).href;
const fixture=createCanvas(1280,720),ct=fixture.getContext('2d');
ct.fillStyle='#285478';ct.fillRect(0,0,1280,720);
const empty=fixture.toBuffer('image/png');
// Keep the same glyphs on runners with different font installations.
const png=read('tests/fixtures/batch.png');
ct.drawImage(await loadImage(png),0,0);
assert(ct.getImageData(1080,680,195,30).data.some((v,i)=>i%4===0&&v===255));
const test={name:'图 <a> 002.png',mimeType:'image/png',buffer:png};
const second={name:'secure.jpg',mimeType:'image/jpeg',buffer:fixture.toBuffer('image/jpeg')};
const errors=[];
async function check(p){
 p.setDefaultTimeout(18000);
 p.on('pageerror',e=>errors.push(String(e).slice(0,200)));
 p.on('console',msg=>{if(msg.type()==='error')console.log('console',msg.text().slice(0,170))});
 p.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith('http://127.0.0.1:'))errors.push('Network attempted')});
 p.on('dialog',d=>d.accept());
}
async function waitScan(p){
 await p.waitForFunction(()=>!document.querySelector('#studio').hidden&&document.querySelector('#loading').hidden&&document.querySelector('#corner').disabled===false,null,{timeout:80000});
 assert(!/失败|未完成|failed/i.test(await p.innerText('#notice')),await p.innerText('#notice'));
}
async function download(p,id){
 const [d]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
 return [d.suggestedFilename(),read(await d.path())];
}
async function checkPng(bytes,w,h){
 const img=await loadImage(bytes);assert.equal(img.width,w);assert.equal(img.height,h);
 const c=createCanvas(w,h),x=c.getContext('2d');x.drawImage(img,0,0);
 assert.deepEqual([...x.getImageData(1100,690,1,1).data],[0,0,0,255]);
 assert(!bytes.includes(Buffer.from('800123456')));
}
try{
 const p=await browser.newPage({offline:engine!=='webkit',acceptDownloads:true,viewport:{width:1376,height:860}});
 await p.route(/^https?:/,route=>route.abort());
 await check(p);
 await p.goto(app);
 await p.click('#lang');assert.equal(await p.locator('html').getAttribute('lang'),'en');
 await p.click('#lang');await p.click('#help');await p.click('#close');
 await p.screenshot({path:'.qa/'+engine+'-home.png'});
 await p.click('#demo');await waitScan(p);
 assert.equal(await p.locator('.box').count(),1);
 assert(await p.isDisabled('#copy'));
 await p.locator('#peek').hover();await p.mouse.down();assert(await p.isHidden('#overlays'));await p.mouse.up();
 assert(await p.isVisible('#overlays'));
 const pos=await p.locator('#picture').boundingBox();
 await p.mouse.move(pos.x+70,pos.y+90);await p.mouse.down();await p.mouse.move(pos.x+180,pos.y+140,{steps:6});await p.mouse.up();
 assert.equal(await p.locator('.box').count(),2);
 await p.click('#undo');assert.equal(await p.locator('.box').count(),1);
 await p.click('#redo');assert.equal(await p.locator('.box').count(),2);
 await p.check('#review');assert(await p.isEnabled('#save'));
 await p.click('#corner');assert(await p.isDisabled('#save'));
 await p.click('#undo');await p.click('#undo');
 await p.click('.toBox');await p.click('#fit');
 await p.screenshot({path:'.qa/'+engine+'-work.png'});
 await p.click('#clear');await p.setInputFiles('#files',[test,second]);
 await waitScan(p);
 await p.waitForFunction(()=>document.querySelectorAll('#strip button').length===2);
 // Verify both freshly decoded and reselected PNG/JPEG previews. A box alone
 // does not prove the image behind it was painted.
 for(let visit=0;visit<6;visit++){
   const index=visit%2;
   if(visit){await p.click('#next');await waitScan(p)}
   const {preview,band,inlineCount,...snapshot}=await p.evaluate(()=>{
     const picture=document.querySelector('#picture');
     const raw=picture.getContext('2d').getImageData(1060,680,220,30).data;
     return {
       ready:!document.querySelector('#review').disabled,
       count:document.querySelectorAll('.box').length,
       status:document.querySelector('#notice').textContent,
       inlineCount:raw.reduce((n,v,i)=>n+Number(i%4===0&&v>=200),0),
       band:Array.from(raw),
       preview:picture.toDataURL('image/png')
     };
   });
   // Count the original readback and independently decode the displayed
   // preview in Node. Either view losing the UID must fail the check.
   const visible=await loadImage(Buffer.from(preview.split(',')[1],'base64'));
   assert.deepEqual([visible.width,visible.height],[1280,720]);
   const view=createCanvas(1280,720).getContext('2d');
   view.drawImage(visible,0,0);
   const countInk=rgba=>{
     let sum=0;
     for(let i=0;i<rgba.length;i+=4)if(rgba[i]>=200&&rgba[i+3]===255)sum++;
     return sum;
   };
   snapshot.background=[...view.getImageData(10,10,1,1).data];
   snapshot.glyphPixels=countInk(band);
   snapshot.previewPixels=countInk(view.getImageData(1060,680,220,30).data);
   console.log('preview',index,visit,inlineCount,snapshot.glyphPixels,snapshot.previewPixels);
   assert(snapshot.background[3]===255&&snapshot.glyphPixels>100&&snapshot.previewPixels>100&&snapshot.ready&&snapshot.count===1,
     'batch item '+index+' visit '+visit+' '+JSON.stringify(snapshot));
   await p.check('#review');
 }
 const [name,bytes]=await download(p,'save');await checkPng(bytes,1280,720);assert(name.startsWith('redacted-'));
 const [zname,zip]=await download(p,'all');const files=unzipSync(zip);
 assert.equal(Object.keys(files).length,2);
 for(const bytes of Object.values(files))await checkPng(Buffer.from(bytes),1280,720);
 await p.click('#clear');
 await p.setInputFiles('#files',{name:'no.png',mimeType:'image/png',buffer:empty});
 await waitScan(p);assert(await p.isDisabled('#review'));await p.click('#corner');await p.check('#review');assert(await p.isEnabled('#save'));
 await p.click('#clear');
 await p.setInputFiles('#files',{name:'x.png',mimeType:'image/png',buffer:Buffer.from('<script>throw 1</script>')});
 // The home screen remains visible until validation finishes. Wait for the
 // rejection so the paste below cannot race the pending File.arrayBuffer().
 await p.waitForFunction(()=>!document.querySelector('#toast').hidden&&document.querySelector('#toast').textContent.includes('文件无法读取'));
 assert(await p.isVisible('#home'));
 await p.evaluate(async b64=>{
   const f=new File([Uint8Array.from(atob(b64),s=>s.charCodeAt(0))],'test.png',{type:'image/png'});
   const e=new Event('paste',{bubbles:true});Object.defineProperty(e,'clipboardData',{value:{files:[f]}});document.dispatchEvent(e)
 },png.toString('base64'));await waitScan(p);
 // Exercise clipboard generation without reading or replacing the system clipboard.
 await p.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async ([item])=>{window.clip=(await item.getType('image/png')).size}}})});
 await p.check('#review');await p.click('#copy');
 await p.waitForFunction(()=>window.clip>50);
 for(const width of [1440,1024,880,810,390,320]){
  await p.setViewportSize({width,height:800});
  const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert(overflow<=1,'overflow '+width+' '+overflow);
 }
 await p.setViewportSize({width:1350,height:840});
 await p.click('#clear');
 // Two synthetic UIDs, one in a menu and one in the bottom right.
 // Use fixed fixtures so a clean runner checks all formats.
 const extras=['avif','jxl','bmp'];
 await p.setInputFiles('#files',[{name:'w.webp',mimeType:'image/webp',buffer:fixture.toBuffer('image/webp')}]);
 await waitScan(p);assert(await p.isEnabled('#review'));
 for(const ext of extras){
   const name='uid.'+ext;
   const buffer=ext==='bmp'?gunzipSync(read('tests/fixtures/'+name+'.gz')):read('tests/fixtures/'+name);
   await p.click('#clear');await p.setInputFiles('#files',{name,mimeType:'image/'+ext,buffer});await waitScan(p);
   assert.equal(await p.locator('.box').count(),2,'both UIDs '+name);
   await p.check('#review');
   const [,bytes]=await download(p,'save');
   const img=await loadImage(bytes);assert.equal(img.width,1920);assert.equal(img.height,1080);
   const g=createCanvas(1920,1080).getContext('2d');g.drawImage(img,0,0);
   for(const [x,y] of [[220,190],[1750,1053]]){
     assert.deepEqual([...g.getImageData(x,y,1,1).data],[0,0,0,255],name);
   }
 }
 await p.click('#clear');await p.check('#fast');
 await p.setInputFiles('#files',test);await waitScan(p);
 assert.equal(await p.locator('.box').count(),1);
 assert.match(await p.innerText('#notice'),/仅检查了右下角/);
 await p.click('#clear');assert(!(await p.isChecked('#fast')));
 await p.check('#auto');
 const [automatic]=await Promise.all([p.waitForEvent('download'),p.setInputFiles('#files',test)]);
 await checkPng(read(await automatic.path()),1280,720);
 assert.equal(await p.isVisible('#home'),true);
 await p.uncheck('#auto');
 await p.close();
 console.log(engine,'offline UI + full PNG + ZIP + paste/copy adapter + formats OK',extras);
 const q=await browser.newPage();
 await check(q);
 const {writeFileSync}=await import('node:fs');
 const input='.qa/integration 图片 1.png';writeFileSync(input,png);
 const job=await handoff([input]);
 try{
   const miss=await fetch(job.url+'wrong');assert.equal(miss.status,404);
   await q.goto(job.url);await waitScan(q);
   assert((await q.textContent('#filename')).includes('integration 图片'));
   assert.equal(await q.locator('.box').count(),1);
   const again=await fetch(job.url).catch(()=>null);
   assert(!again||again.status!==200);
 }finally{job.close()}
 assert.deepEqual(errors,[]);
 console.log(engine,'single-use local handoff OK');
}finally{await browser.close()}
