import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,mkdir,writeFile,readFile,realpath,symlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {Inbox,writeCopy} from '../desktop/watch.mjs';

const fixture=async()=>{
  await mkdir('.qa',{recursive:true});
  const root=await realpath(await mkdtemp(resolve('.qa/watch-')));
  const dir=join(root,'shots');
  await mkdir(dir);
  return {root,dir,options:{enabled:true,mode:'auto',folders:[{dir,since:0}]}};
};
const mock=()=>({chunks:[Buffer.from('masked')],size:6,ext:'png'});
async function until(ok){
  for(let i=0;i<180;i++){if(await ok())return;await wait(50)}
  throw Error('watch timeout');
}

test('new files only, stable writes, no duplicates on restart or recursive output',async t=>{
  const {root,dir,options}=await fixture(),file=join(dir,'测试.png');
  await writeFile(join(dir,'before.png'),'existing');
  await wait(35);options.folders[0].since=Date.now();
  const history=join(root,'done.json'),events=[];
  const run=async entry=>{assert.equal((await readFile(entry.path,'utf8')),'complete');return mock()};
  let watcher;
  t.after(()=>watcher.stop());
  const start=async()=>{
    watcher=new Inbox({run,delay:100,history,notify:r=>events.push(r.state)});
    await watcher.init();await watcher.configure(options);
  };
  await start();
  await writeFile(file,'part');await watcher.scan();
  await writeFile(file,'complete');await watcher.scan();
  await until(()=>events.includes('saved'));watcher.stop();
  await start();await wait(360);
  assert.equal(events.filter(s=>s==='working').length,1);
  assert.deepEqual(await readFile(file,'utf8'),'complete');
  assert.equal((await readdir(join(dir,'MIU/Auto'))).length,1);
});
test('pause discards in-flight work, resume puts uncertain copies in Review',async t=>{
  const {root,dir,options}=await fixture(),states=[];
  options.mode='review';
  let release;
  const hold=new Promise(r=>release=r);
  const box=new Inbox({history:join(root,'done.json'),delay:30,run:async()=>{await hold;return mock()},notify:r=>states.push(r.state)});
  t.after(()=>box.stop());
  await writeFile(join(dir,'clip.mp4'),'example');
  await box.init();await box.configure(options);await until(()=>states.includes('working'));
  box.stop();release();await until(()=>!box.running);
  assert(!states.includes('review'));
  await box.configure(options);await until(()=>states.includes('review'));
  assert.equal((await readdir(join(dir,'MIU/Review'))).length,1);
});
test('no unmasked fallback, no overwrites, no short writes',async()=>{
  const {dir}=await fixture(),entry={dir,key:'q',rev:'t',name:'demo.jpg'};
  await assert.rejects(writeCopy(entry,{...mock(),size:7},()=>true),/SHORT_WRITE/);
  await writeCopy(entry,mock(),()=>true);
  await assert.rejects(writeCopy(entry,mock(),()=>true),/EXISTS/);
  const out=join(dir,'MIU/Auto'),files=await readdir(out);
  assert.equal(files.length,1);
  assert.equal(await readFile(join(out,files[0]),'utf8'),'masked');
});
test('never write through an output junction',async t=>{
  const {dir,root}=await fixture();
  try{await symlink(root,join(dir,'MIU'),process.platform==='win32'?'junction':'dir')}
  catch(e){if(e.code==='EPERM')return t.skip('Cannot create a junction');throw e}
  await assert.rejects(writeCopy({dir,key:'0',rev:'1',name:'a.png'},mock(),()=>true));
  assert.deepEqual(await readdir(root),['shots']);
});
