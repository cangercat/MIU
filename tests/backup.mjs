import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
await mkdir('.qa',{recursive:true});
const tmp=await mkdtemp(resolve('.qa/check-backup-'));
const root=resolve(tmp,'origin'),copy=resolve(tmp,'backup');
await mkdir(root);await mkdir(copy);
for(const [dir,entries] of [[root,{a:'same',b:'moved',c:'missing',d:'changed',e:'moved',empty:''}],[copy,{a:'same',x:'moved',d:'old'}]]){
  for(const [file,content] of Object.entries(entries))await writeFile(resolve(dir,file),content);
}
const executablePath=process.env.CHROME_BIN||process.env.CHROME_PATH||[
 'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/chromium','/usr/bin/google-chrome'
].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking']});
const page=await browser.newPage({viewport:{width:690,height:770},offline:true});
try{
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')});
 page.setDefaultTimeout(12000);
 const compare=async(first,second)=>{
   for(const [idx,folder] of [first,second].entries()){
     const [f]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-side="'+idx+'"]')]);
     await f.setFiles(folder);
   }
   assert(await page.isDisabled('[data-check]'));
   await page.check('[data-distinct]');await page.click('[data-check]');
   await page.waitForFunction(()=>document.querySelector('[data-result]').textContent.includes('原路径一致'));
 };
 const checked=page.locator('[data-include]:checked');
 const select=name=>page.locator('[data-files] li').filter({hasText:name}).locator('[data-include]');
 const bytes=u=>new TextDecoder().decode(u);
 let downloads=0;
 page.on('download',()=>downloads++);
 async function save(){
   const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-export]')]);
   assert.match(download.suggestedFilename(),/^MIU-backup-[0-9TZ]+\.zip$/);
   return unzipSync(await readFile(await download.path()));
 }
 // Substitute test-only File instances for filesystem paths forbidden on Windows.
 async function fakeFiles(entries){
   await page.evaluate(entries=>{
     const original=HTMLInputElement.prototype.click;
     HTMLInputElement.prototype.click=function(){
       if(this.type!=='file')return original.call(this);
       HTMLInputElement.prototype.click=original;
       const files=entries.map(path=>{
         const item=new File(['item-'+path],path.split('/').at(-1));
         Object.defineProperty(item,'webkitRelativePath',{value:'fixture/'+path});
         return item;
       });
       window.fixtureFiles=files;
       Object.defineProperty(this,'files',{value:files});
       this.dispatchEvent(new Event('change'));
     };
   },entries);
   await page.click('[data-side="0"]');
   await page.check('[data-distinct]');await page.click('[data-check]');
   await page.waitForFunction(()=>document.querySelector('[data-result]').textContent.includes('原路径一致'));
 }
 for(const view of ['dist/MIU-Check.html','dist/desktop/settings.html']){
   if(view.includes('desktop'))await page.addInitScript(()=>{window.desktop={listen:()=>{},send:()=>true}});
   await page.goto(pathToFileURL(resolve(view)).href);
   if(view.includes('desktop'))await page.locator('#backup summary').click();
   await compare(root,copy);
   const report=await page.textContent('[data-result]');console.log(view,report);
   assert.match(report,/原路径一致 1 · 其他路径匹配 1 · 内容不同 1 · 未找到副本 2 · 未能核对 1/);
   assert.equal(await page.locator('[data-files] li').count(),5);
   assert.equal(await page.locator('[data-include]').count(),3);
   assert.equal(await checked.count(),0);
   assert(await page.isDisabled('[data-export]'));assert(await page.isDisabled('[data-consent]'));
   assert.match(await page.textContent('[data-private]'),/未加密/);
   await select('未找到副本 · c').check();
   assert(await page.isDisabled('[data-export]'));
   await page.check('[data-consent]');assert(await page.isEnabled('[data-export]'));
   await select('内容不同 · d').check();
   assert(!await page.isChecked('[data-consent]'));assert(await page.isDisabled('[data-export]'));
   await page.check('[data-consent]');
   const first=await save();
   assert.deepEqual(Object.keys(first).sort(),['c','d']);
   assert.equal(bytes(first.c),'missing');assert.equal(bytes(first.d),'changed');
   assert(await page.isDisabled('[data-export]'));assert(!await page.isChecked('[data-consent]'));
   assert.equal(await readFile(resolve(root,'d'),'utf8'),'changed');
   assert.equal(await readFile(resolve(copy,'d'),'utf8'),'old');
   if(!view.includes('desktop'))await page.screenshot({path:'.qa/backup-result.png'});
   await page.uncheck('[data-distinct]');assert.equal(await checked.count(),0);
   assert(await page.isDisabled('[data-export]'));
   await page.click('[data-clear]');assert(await page.isDisabled('[data-check]'));assert.equal(await page.textContent('[data-result]'),'');
   const group=resolve(tmp,view.includes('desktop')?'desktop-files':'page-files');
   await mkdir(resolve(group,'原神 1'),{recursive:true});
   const nested=resolve(group,'原神 1','记录.json');
   await writeFile(nested,'{"pulls":12}');
   const large=Buffer.alloc(4*1024*1024+123,3);
   large[0]=24;large[large.length-1]=255;
   await writeFile(resolve(group,'save.dat'),large);
   await writeFile(resolve(group,'not-selected.png'),'PRIVATE SENTINEL');
   await compare(group,copy);
   await select('记录.json').check();await select('save.dat').check();await page.check('[data-consent]');
   await page.evaluate(()=>document.querySelector('[data-export]').click());
   assert(await page.isEnabled('[data-export]'));
   const extra=await save();
   assert.deepEqual(Object.keys(extra).sort(),['save.dat','原神 1/记录.json']);
   assert(Buffer.from(extra['save.dat']).equals(large));
   assert.equal(bytes(extra['原神 1/记录.json']),'{"pulls":12}');
   assert.equal(await readFile(nested,'utf8'),'{"pulls":12}');
   // Same byte count, different data between approval and the second read.
   const earlier=downloads;
   await page.check('[data-consent]');
   await page.evaluate(()=>{
     const read=File.prototype.arrayBuffer;
     File.prototype.arrayBuffer=function(){
       File.prototype.arrayBuffer=read;
       return Promise.resolve(new TextEncoder().encode('{"pulls":34}').buffer);
     };
   });
   await page.click('[data-export]');
   await page.waitForFunction(()=>document.querySelector('[data-result]').textContent.includes('未导出'));
   assert.equal(downloads,earlier);
   assert.equal(await checked.count(),0);
   await fakeFiles(['../unsafe.txt','ok/../unsafe.txt','C:/unsafe.txt','trailing.','com1.log','bad\\slash','__proto__','good.txt','GOOD.TXT','test','test/save.json']);
   assert.equal(await page.locator('[data-include]').count(),4);
   assert.equal(await page.locator('[data-files] li').filter({hasText:'路径不适合打包'}).count(),7);
   await select(/ · good\.txt$/).check();await select(/ · GOOD\.TXT$/).check();
   assert.match(await page.textContent('[data-total]'),/路径冲突/);
   assert(await page.isDisabled('[data-consent]'));
   await fakeFiles(['ok.png','last.png']);
   // Exercise the batch size guard without allocating a 128 MiB fixture.
   await page.evaluate(()=>Object.defineProperty(window.fixtureFiles[0],'size',{value:128*1024*1024}));
   await select('ok.png').check();await select('last.png').check();
   assert(await page.isDisabled('[data-consent]'));assert.match(await page.textContent('[data-total]'),/128 MiB/);
   await fakeFiles(['ok.png','last.png']);
   await select('ok.png').check();await page.check('[data-consent]');
   await page.evaluate(()=>{
     const read=File.prototype.arrayBuffer;
     File.prototype.arrayBuffer=function(){
       File.prototype.arrayBuffer=read;
       return new Promise(resolve=>{window.resumeRead=()=>resolve(read.call(this))});
     };
   });
   await page.click('[data-export]');await page.waitForFunction(()=>!!window.resumeRead);
   await page.click('[data-clear]');await page.evaluate(()=>window.resumeRead());
   await page.waitForTimeout(75);
   assert.equal(downloads,earlier);assert.equal(await page.textContent('[data-result]'),'');
   if(!view.includes('desktop')){
     await compare(group,copy);
     await fakeFiles(Array.from({length:513},(_,i)=>'shot-'+i+'.png'));
     await page.evaluate(()=>{
       const items=document.querySelectorAll('[data-include]');
       for(const item of items)item.checked=true;
       items[0].dispatchEvent(new Event('change'));
     });
     assert(await page.isDisabled('[data-export]'));assert.match(await page.textContent('[data-total]'),/512/);
     await page.click('#en');assert.equal(await page.textContent('[data-check]'),'Compare files');
     assert.equal(await page.textContent('[data-export]'),'Export incremental ZIP');
     assert.match(await page.textContent('[data-private]'),/unencrypted/);
     await page.setViewportSize({width:360,height:800});
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await page.setViewportSize({width:690,height:770});
   }
 }
 assert.equal(downloads,4);
 assert.deepEqual(errors,[]);console.log('PASS · offline comparison, explicit incremental ZIP, source recheck, private selection, unsafe paths, limits and cancellation');
} finally {await browser.close()}
