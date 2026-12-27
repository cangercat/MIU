import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,copyFile,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {backupScript} from '../scripts/bundle-backup.mjs';

// Exercise the real renderer and preload, with an in-memory IPC peer. No
// Electron process, system clipboard, network, or built desktop tree involved.
function fakeMain(){
  let pending,lang='zh';
  const handlers={},copies=[];
  window.copies=copies;
  window.tray=id=>handlers['preview-request']({},id);
  window.emit=(state='saved',photo='a',language=lang,mode='auto',queued=0)=>{
    lang=language;
    handlers.state({},{photo,history:[],latest:{state,name:'screenshots.png',queued},
      options:{folders:[{dir:'Screenshots'}],language,mode,profile:'auto',enabled:true,clipboard:false,login:false,mute:false}});
  };
  window.resume=()=>pending();
  window.mockRequire=name=>{
    if(name!=='electron')throw Error('Unexpected import');
    return {
      contextBridge:{exposeInMainWorld:(key,value)=>window[key]=value},
      ipcRenderer:{
        on:(event,fn)=>{handlers[event]=fn},
        invoke:async(channel,action,key)=>{
          if(channel==='settings'&&action==='state'){window.emit();return true}
          if(channel!=='preview')throw Error('Unexpected request');
          if(action==='cancel')return true;
          if(action==='confirm'){copies.push(key);return true}
          if(action!=='show')throw Error('Unexpected action');
          if(key==='slow')await new Promise(resolve=>pending=resolve);
          const c=document.createElement('canvas');
          c.width=1920;c.height=1080;
          const g=c.getContext('2d');
          g.fillStyle='#d0e6f6';g.fillRect(0,0,c.width,c.height);
          g.fillStyle='#36475c';g.font='54px sans-serif';g.fillText('UID',1410,1024);
          g.fillStyle='#10162a';g.fillRect(1530,966,346,70);
          const bytes=Uint8Array.from(atob(c.toDataURL().split(',')[1]),s=>s.charCodeAt(0));
          return {bytes:key==='bad'?[0,1,2]:bytes,ticket:key+'-ticket',name:key+'-MIU.png'};
        }
      }
    };
  };
}
const executablePath=[process.env.CHROME_BIN,process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
await mkdir('.qa',{recursive:true});
const dir=await mkdtemp(resolve('.qa/preview-ui-'));
for(const f of ['settings.html','settings.js','settings.css'])await copyFile(join('desktop',f),join(dir,f));
await writeFile(join(dir,'backup.js'),await backupScript());
await writeFile(join(dir,'mark.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yMvcAAAAASUVORK5CYII=','base64'));
const preload=await readFile('desktop/preload.cjs','utf8');
const browser=await chromium.launch({executablePath,headless:true});
try{
  const page=await browser.newPage({viewport:{width:545,height:570},offline:true});
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript({content:'('+fakeMain.toString()+')();(function(require){'+preload+'})(window.mockRequire);'});
  await page.goto(pathToFileURL(join(dir,'settings.html')).href);
  const dialog=page.locator('#photoDialog'),btn=page.locator('#preview'),confirm=page.locator('#confirmPhoto');
  const ready=()=>page.waitForFunction(()=>document.querySelector('#confirmPhoto:enabled')&&document.querySelector('#photoImage').naturalWidth===1920);
  assert.match(await btn.innerText(),/预览并复制/);
  await btn.click();await ready();
  assert.ok(await dialog.isVisible());
  assert.equal(await page.evaluate(()=>document.activeElement.id),'cancelPhoto');
  assert.ok(await confirm.evaluate(x=>x.getBoundingClientRect().bottom<=innerHeight));
  await page.screenshot({path:join(dir,'zh.png')});
  await page.click('#zoomPhoto');
  assert.equal(await page.getAttribute('#zoomPhoto','aria-pressed'),'true');
  assert.ok(await page.locator('#photoFrame').evaluate(x=>x.scrollLeft>0&&x.scrollTop>0));
  await confirm.evaluate(b=>b.click()); // a scripted click does not confirm
  assert.deepEqual(await page.evaluate(()=>window.copies),[]);
  await page.keyboard.press('Escape');
  assert.ok(await dialog.isHidden());
  await page.evaluate(()=>window.tray('a'));await ready();
  await page.click('#cancelPhoto');
  await page.evaluate(()=>window.tray('a'));await ready();
  await page.evaluate(()=>window.tray(null));
  assert.ok(await dialog.isHidden());
  await page.evaluate(()=>{window.emit('saved','slow');window.tray('slow')});
  assert.ok(await confirm.isDisabled());
  await page.evaluate(()=>{window.emit('saved','b');window.resume()});
  assert.ok(await dialog.isHidden());
  await page.evaluate(()=>window.tray('slow'));
  assert.ok(await dialog.isHidden());
  for(const s of ['review','error','miss','working','offline']){
    await page.evaluate(()=>{window.emit('saved','b');window.tray('b')});await ready();
    await page.evaluate(state=>window.emit(state,'b'),s);
    assert.ok(await dialog.isHidden());assert.ok(await btn.isHidden());
    assert.equal(await page.getAttribute('#photoImage','src'),null);
  }
  await page.evaluate(()=>window.emit('saved','b','en','review'));assert.ok(await btn.isHidden());
  await page.evaluate(()=>window.emit('saved','b','en','auto',1));assert.ok(await btn.isHidden());
  await page.evaluate(()=>{window.emit('saved','bad');window.tray('bad')});
  await page.waitForFunction(()=>document.querySelector('#copyNote').textContent.includes('unavailable'));
  assert.ok(await dialog.isHidden());
  assert.deepEqual(await page.evaluate(()=>window.copies),[]);
  await page.evaluate(()=>window.emit('saved','c','en'));
  assert.match(await btn.innerText(),/Preview and copy/);
  await btn.click();await ready();
  assert.ok(await confirm.evaluate(x=>x.getBoundingClientRect().bottom<=innerHeight));
  await page.screenshot({path:join(dir,'en.png')});
  await confirm.click();
  assert.deepEqual(await page.evaluate(()=>window.copies),['c-ticket']);
  assert.ok(await dialog.isHidden());
  assert.match(await page.innerText('#copyNote'),/Masked image copied/);
  assert.deepEqual(errors,[]);
  console.log('Preview UI passed in zh/en, including stale requests, cancellation, zoom and confirmation. '+dir);
}finally{await browser.close()}
