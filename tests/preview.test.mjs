import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile,readFile,realpath,unlink} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {runInNewContext} from 'node:vm';
import {EventEmitter} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {RecentPhoto,imageObserver} from '../desktop/preview.mjs';
import {Inbox,loadJSON,saveJSON,directory} from '../desktop/watch.mjs';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yMvcAAAAASUVORK5CYII=','base64');
async function until(check){
  for(let i=0;i<250;i++){if(check())return;await delay(20)}
  throw Error('timeout');
}
async function fixture(t){
  await mkdir('.qa',{recursive:true});
  const root=await realpath(await mkdtemp(resolve('.qa/preview-'))),dir=join(root,'shots');
  await mkdir(dir);
  const options={enabled:true,mode:'auto',clipboard:false,folders:[{dir,since:0}]};
  const preview=new RecentPhoto(),events=[],writes=[];
  const write=b=>{writes.push(b);return true};
  const run=async({name})=>{
    if(name==='missing.jpg')throw Error('NO_UID');
    if(name==='broken.jpg')throw Error('BAD_FILE');
    return {size:png.length,chunks:[png.subarray(0,8),png.subarray(8)],ext:name==='video.mp4'?'mp4':'png',
      masks:name==='none.png'?0:1,review:name==='uncertain.jpg'};
  };
  const box=new Inbox({preview,run,delay:10,history:join(root,'seen.json'),notify:r=>events.push(r)});
  t.after(()=>box.stop());
  await box.init();await box.configure(options);
  const queue=async name=>{
    await writeFile(join(dir,name),'original');await box.scan();
  };
  const finish=async(name,state='saved')=>{
    await queue(name);
    await until(()=>events.some(e=>e.name===name&&e.state===state)&&!box.running);
  };
  await finish('a.jpg');
  assert.ok(preview.id);
  return {preview,writes,write,box,events,dir,options,queue,finish};
}

test('only the actual Auto PNG is offered, after preview and one explicit confirmation',async t=>{
  const {preview,write,writes,dir,events}=await fixture(t);
  assert.equal(await preview.show(join(dir,'a.jpg')),null);
  assert.equal(await preview.confirm(preview.id,write),false);
  const view=await preview.show(preview.id);
  assert.deepEqual(Object.keys(view).sort(),['bytes','name','ticket']);
  assert.match(view.name,/^a-MIU-[a-f0-9-]+\.png$/);
  assert.deepEqual(view.bytes,png);
  assert.equal(writes.length,0);
  assert.ok(!JSON.stringify(events).includes(dir));
  view.bytes[0]=0;
  assert.deepEqual(await Promise.all([preview.confirm(view.ticket,write),preview.confirm(view.ticket,write)]),[true,false]);
  assert.deepEqual(writes,[png]);
  assert.equal(await readFile(join(dir,'a.jpg'),'utf8'),'original');
  const second=await preview.show(preview.id);
  const pending=preview.confirm(second.ticket,write);
  preview.cancel();
  assert.equal(await pending,false);
  assert.equal(await preview.confirm(second.ticket,write),false);
  assert.equal(writes.length,1);
});

test('new arrival revokes a visible preview right away, even if pixels are identical',async t=>{
  const {preview,write,writes,box,queue,options}=await fixture(t);
  const id=preview.id,first=await preview.show(id);
  await queue('b.jpg');
  assert.notEqual(preview.id,id);
  assert.equal(await preview.confirm(first.ticket,write),false);
  await until(()=>preview.id);
  assert.equal(await preview.show(id),null);
  const next=await preview.show(preview.id);
  assert.match(next.name,/^b-MIU-/);
  await box.configure({...options,folders:[]});
  assert.ok(!preview.id);
  assert.equal(await preview.confirm(next.ticket,write),false);
  assert.equal(writes.length,0);
});

test('Review, no UID, failure, unmasked output, video or review-only mode never fall back to a previous success',async t=>{
  const {preview,finish,write,writes,box,options}=await fixture(t);
  for(const [name,state] of [['uncertain.jpg','review'],['missing.jpg','miss'],['broken.jpg','error'],['none.png','saved'],['video.mp4','saved']]){
    const {ticket}=await preview.show(preview.id);
    await finish(name,state);
    assert.ok(!preview.id,name);
    assert.equal(await preview.confirm(ticket,write),false);
    await finish('next-'+name+'.jpg');assert.ok(preview.id);
  }
  await box.configure({...options,mode:'review'});
  await finish('manual.jpg','review');
  assert.ok(!preview.id);
  assert.equal(writes.length,0);
});

for(const target of ['source','path']){
  test('changing or removing the '+target+' invalidates the ticket and original preview',async t=>{
    const {preview,write,writes,finish}=await fixture(t);
    const show=await preview.show(preview.id);
    const other=Buffer.from(png);other[other.length-1]^=1;
    await writeFile(preview.photo[target],other);
    assert.equal(await preview.confirm(show.ticket,write),false);
    assert.ok(!preview.id);
    await finish('replace.jpg');
    const id=preview.id;
    await unlink(preview.photo[target]);
    assert.equal(await preview.show(id),null);
    assert.ok(!preview.id);
    assert.equal(writes.length,0);
  });
}

test('stale async reads, invalid bytes and mismatched hashes never reach the writer',async t=>{
  const {preview,write,writes}=await fixture(t);
  const record=preview.photo,stale=preview.show(preview.id);
  preview.set(record);
  assert.equal(await stale,null);
  const {ticket}=await preview.show(preview.id);
  record.hash='bad';
  assert.equal(await preview.confirm(ticket,write),false);
  assert.ok(!preview.id);assert.equal(writes.length,0);
});

test('an opt-in listener ignores initial and self-copied pixels even after re-encoding',async t=>{
  const {preview,box,events,options}=await fixture(t),inputs=[];
  const image=(pixels,encoding)=>({toBitmap:()=>Buffer.from(pixels),toPNG:()=>Buffer.from(encoding)});
  const observer=imageObserver(bytes=>{inputs.push(bytes.toString());box.clipboard(bytes)});
  observer.observe(image('initial','png0'));
  assert.equal(inputs.length,0);
  const {ticket}=await preview.show(preview.id);
  assert.ok(await preview.confirm(ticket,()=>{
    observer.written(image('masked','png1'));return true;
  }));
  observer.observe(image('masked','png2'));observer.observe(image('masked','png3'));
  assert.equal(inputs.length,0);assert.ok(preview.id);
  box.clipboard(png);assert.ok(preview.id); // clipboard source is disabled
  await box.configure({...options,clipboard:true});
  observer.observe(image('new','png4'));
  await until(()=>preview.id);
  assert.deepEqual(inputs,['png4']);
  assert.equal(events.filter(e=>e.name==='Clipboard.png'&&e.state==='saved').length,1);
  const view=await preview.show(preview.id);
  assert.match(view.name,/^Clipboard-MIU-/);
  box.stop();
  assert.equal(await preview.confirm(view.ticket,()=>true),false);
});

test('settings IPC checks the sender, window state and ticket without enabling clipboard reads',async t=>{
  await mkdir('.qa',{recursive:true});
  const root=await realpath(await mkdtemp(resolve('.qa/preview-ipc-'))),dir=join(root,'shots');
  await mkdir(dir);
  await saveJSON(join(root,'settings.json'),{enabled:true,folders:[{dir,since:0}],language:'zh',mode:'auto',clipboard:false});
  let visible=false,focused=false,state,actions,request,reads=0,tick,processed=0;
  const writes=[],handlers={};
  const sender={mainFrame:{},send:(key,data)=>{
    if(key==='state')state=data;
    if(key==='preview-request')request=data;
  }};
  const settings=Object.assign(new EventEmitter(),{
    webContents:sender,show:()=>{visible=true},focus:()=>{focused=true},isDestroyed:()=>false,
    isVisible:()=>visible,isFocused:()=>focused,loadFile:async()=>{}
  });
  const app=Object.assign(new EventEmitter(),{
    setName(){},requestSingleInstanceLock:()=>true,whenReady:()=>Promise.resolve(),
    getPath:()=>root,getLocale:()=>'zh',exit:()=>assert.fail('Desktop startup failed')
  });
  t.after(()=>app.emit('before-quit'));
  class Tray extends EventEmitter{setToolTip(){}setContextMenu(items){actions=items}}
  class QuickInbox extends Inbox{constructor(options){super({...options,delay:10,recheck:150})}}
  const processor=()=>async()=>{processed++;return {ext:'png',size:png.length,chunks:[png],review:false,masks:1}};
  const image=bytes=>({bytes,isEmpty:()=>false,getSize:()=>({width:1,height:1}),toBitmap:()=>bytes,toPNG:()=>bytes});
  const clipboard={
    availableFormats:()=>{reads++;return ['image/png']},
    readImage:()=>writes.at(-1)||image(Buffer.from('old')),
    writeImage:value=>writes.push(value)
  };
  // Run the main-process handlers with isolated bindings. No Electron import,
  // real clipboard, user settings or renderer process exists in this context.
  const code=(await readFile('desktop/main.mjs','utf8')).replace(/^import .*;$/gm,'').replace('import.meta.url','"file:///preview/"');
  runInNewContext(code,{
    app,Tray,Menu:{buildFromTemplate:items=>items},ipcMain:{handle:(channel,fn)=>{handlers[channel]=fn}},
    nativeImage:{createFromPath:()=>({resize:()=>({})}),createFromBuffer:image},clipboard,
    setInterval:fn=>(tick=fn),clearInterval:()=>{tick=undefined},localWindow:()=>settings,processor,
    URL,fileURLToPath:()=>root,join,basename,process:{env:{},platform:'win32',argv:[]},structuredClone,
    Inbox:QuickInbox,loadJSON,saveJSON,directory,RecentPhoto,imageObserver
  });
  await until(()=>state&&visible);
  const e={sender,senderFrame:sender.mainFrame};
  const call=(action,id)=>handlers.preview(e,action,id);
  assert.equal(actions[1].enabled,false);assert.equal(reads,0);
  await writeFile(join(dir,'first.jpg'),'source');
  await until(()=>state.photo);
  actions[1].click();assert.equal(request,state.photo);assert.equal(writes.length,0);
  assert.equal(await handlers.preview({...e,senderFrame:{}},'show',request),false);
  assert.equal(await call('confirm',request),false);
  const first=await call('show',request);
  focused=false;assert.equal(await call('confirm',first.ticket),false);focused=true;
  assert.equal(await call('confirm',first.ticket),false);
  const second=await call('show',request);
  settings.emit('hide');assert.equal(request,null);
  assert.equal(await call('confirm',second.ticket),false);
  const third=await call('show',state.photo);
  assert.equal(await call('confirm',third.ticket),true);
  assert.equal(reads,0);assert.deepEqual(writes.map(v=>v.bytes),[png]);
  assert.equal(await handlers.settings(e,'clipboard',true),true);
  assert.ok(!state.photo);assert.equal(reads,1);
  await writeFile(join(dir,'second.jpg'),'source');
  await until(()=>state.photo);
  const fourth=await call('show',state.photo);
  assert.equal(await call('confirm',fourth.ticket),true);
  assert.equal(reads,1);tick();tick();
  assert.equal(processed,2);assert.equal(writes.length,2);assert.ok(state.photo);
  assert.equal(await handlers.settings(e,'remove',0),true);
  assert.ok(!state.photo);assert.equal(tick,undefined);
});
