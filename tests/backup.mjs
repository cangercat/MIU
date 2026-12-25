import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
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
const executablePath=process.env.CHROME_BIN||process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/chromium');
const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking']});
const page=await browser.newPage({viewport:{width:690,height:770},offline:true});
try{
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')});
 page.setDefaultTimeout(4000);
 for(const view of ['dist/MIU-Check.html','dist/desktop/settings.html']){
   if(view.includes('desktop'))await page.addInitScript(()=>{window.desktop={listen:()=>{},send:()=>true}});
   await page.goto(pathToFileURL(resolve(view)).href);
   if(view.includes('desktop'))await page.locator('#backup summary').click();
   for(const [idx,folder] of [root,copy].entries()){
    const [f]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-side="'+idx+'"]')]);
    await f.setFiles(folder);
   }
   assert(await page.isDisabled('[data-check]'));await page.check('[data-distinct]');await page.click('[data-check]');
   await page.waitForFunction(()=>document.querySelector('[data-result]').textContent.includes('原路径一致'));
   const report=await page.textContent('[data-result]');console.log(view,report);
   assert.match(report,/原路径一致 1 · 其他路径匹配 1 · 内容不同 1 · 未找到副本 2 · 未能核对 1/);
   assert.equal(await page.locator('[data-files] li').count(),5);
   assert.equal(await readFile(resolve(root,'d'),'utf8'),'changed');
   assert.equal(await readFile(resolve(copy,'d'),'utf8'),'old');
   if(!view.includes('desktop'))await page.screenshot({path:'.qa/backup-result.png'});
   await page.click('[data-clear]');assert(await page.isDisabled('[data-check]'));assert.equal(await page.textContent('[data-result]'),'');
   if(!view.includes('desktop')){await page.click('#en');assert.equal(await page.textContent('[data-check]'),'Compare files')}
 }
 assert.deepEqual(errors,[]);console.log('PASS offline backup');
} finally {await browser.close()}
