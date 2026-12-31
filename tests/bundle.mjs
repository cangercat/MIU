import {readFileSync,copyFileSync,mkdirSync,realpathSync,readdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {strict as assert} from 'node:assert';
import {_electron} from 'playwright-core';
import {backupScript} from '../scripts/bundle-backup.mjs';
import {verifyScreenshot} from './screenshot.mjs';

async function until(label,check){
  for(let i=0;i<600;i++){
    if(await check())return;
    await pause(200);
  }
  throw Error(label);
}

// Exercise the actual archive in a temporary profile. The OS login setting
// is never changed. Capture calls at the Electron API boundary instead.
export async function checkBundle(root){
  const mac=process.platform==='darwin';
  const name='MIU-'+(mac?'macOS':'Windows')+'-'+process.arch;
  const archive=resolve('dist',name+'.zip'),bundle=join(root,'MIU.app');
  if(mac){
    execFileSync('ditto',['-xk',archive,root]);
    execFileSync('codesign',['--verify','--deep',bundle]);
  }else execFileSync('tar.exe',['-xf',archive,'-C',root],{windowsHide:true});
  const exe=mac?join(bundle,'Contents/MacOS/MIU'):join(root,name,'MIU.exe');
  const resources=mac?join(bundle,'Contents/Resources/app'):join(root,name,'resources/app');
  assert(!existsSync(join(resources,'exercise.mjs')));
  assert.equal(readFileSync(join(resources,'backup.js'),'utf8'),await backupScript());
  await verifyScreenshot(exe,root);
  assert(readFileSync(join(resources,'processor-sdk.js')).length<1600000,'The processor must not parse embedded binary assets on startup');
  for(const f of ['MIU.html','miu.js','processor-sdk.js']){
    assert(readFileSync(join(resources,f)).equals(readFileSync(join('dist',f))),f+' differs from build');
  }
  const version=JSON.parse(readFileSync('package.json')).version;
  const dir=join(root,'input'),profile=join(root,'user');
  mkdirSync(dir);mkdirSync(profile);
  const start=()=>_electron.launch({executablePath:exe,args:['--user-data-dir='+profile],timeout:60000});
  const settings=join(profile,'settings.json');
  const app=await start();
  try{
    const p=await app.firstWindow();
    await p.waitForSelector('#headline:not(:empty)');
    const targetCPU=await app.evaluate(()=>process.arch);
    assert.equal(targetCPU,process.arch,'Electron must use the runner architecture');
    await p.waitForSelector('#backup summary:not(:empty)');
    await p.locator('#backup summary').click();
    assert(await p.locator('[data-check]').isDisabled());
    await p.locator('#backup summary').click();
    console.log(name,'native Electron',targetCPU,'backup panel initialized');
    const [packaged,release,user]=await app.evaluate(({app})=>[app.isPackaged,app.getVersion(),app.getPath('userData')]);
    assert(packaged,'The archive opened as a development app');
    assert.equal(release,version);
    assert.equal(realpathSync(user),realpathSync(profile));
    const intercepted=await app.evaluate(({app,dialog},dir)=>{
      dialog.showOpenDialog=async()=>({filePaths:[dir],canceled:false});
      globalThis.startupChanges=[];
      const setter=o=>{globalThis.startupChanges.push(o.openAtLogin)};
      app.setLoginItemSettings=setter;
      app.getLoginItemSettings=()=>({openAtLogin:globalThis.startupChanges.at(-1)??false});
      return app.setLoginItemSettings===setter;
    },dir);
    assert(intercepted);
    for(const on of [true,false]){
      await p.locator('#login').setChecked(on);
      await until('Login setting did not persist',()=>existsSync(settings)&&JSON.parse(readFileSync(settings)).login===on);
      await pause(150);
    }
    assert.deepEqual(await app.evaluate(()=>globalThis.startupChanges),[true,false]);
    console.log(name,release,'packaged app and login settings adapter OK');
    await p.click('#add');await p.waitForSelector('#status.live');
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.isVisible()).close());
    await pause(300);
    assert(!await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isVisible())));
    for(const f of JSON.parse(readFileSync(join(root,'inputs.json'))))copyFileSync(f.path,join(dir,f.name));
    await until('Background work did not finish',async()=>await p.locator('#events li').count()===4);
    assert.deepEqual(readdirSync(dir).sort(),['MIU','late.mp4','move.mp4','negative.png','picture.png']);
    assert.equal(readdirSync(join(dir,'MIU/Auto')).length,2);
    assert.equal(readdirSync(join(dir,'MIU/Review')).length,1);
  }finally{await app.close()}
  const second=await start();
  try{
    const page=await second.firstWindow();await page.waitForSelector('#status.live');
    await pause(3000);assert.equal(await page.locator('#events li').count(),0);
    console.log(name,'background folder and restart deduplication OK');
  }finally{await second.close()}
}
