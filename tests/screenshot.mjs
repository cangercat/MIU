import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {validateRequest,replyError} from '../desktop/wire.mjs';
import {rules} from '../src/screenshot.mjs';
import {findUids,insetGuard} from '../src/locate.mjs';

export async function verifyScreenshot(executable,root,app){
  const request={v:1,id:8,op:'mask',length:1};
  for(const bad of [
    {id:0},{op:'list'},{v:2},{profile:'other'},{title:'window'},{length:2**26},
    {format:'rgba',width:200,height:100},{op:'capture',length:0,title:' '},
    {op:'capture',length:0,title:'game\nbad'},{file:'private'},{mode:'pass'},
  ])assert.throws(()=>validateRequest({...request,...bad}));
  assert.deepEqual(replyError(8,'private'),{v:1,id:8,status:'error',code:'PROCESSING_FAILED',length:0});
  assert.throws(()=>rules({mode:'fixed'},100,100),/BOXES_REQUIRED/);
  assert.throws(()=>rules({areas:[{x:-1,y:2,width:4,height:8}]},100,100),/INVALID_BOX/);
  const c=createCanvas(1280,720),g=c.getContext('2d');
  const strokes=(x,y,span)=>{
    g.fillStyle='white';
    for(let i=0;i<span;i+=3)g.fillRect(x+i,y,1,11);
  };
  const frame=()=>g.getImageData(0,0,1280,720);
  const hits=()=>findUids(frame(),()=>[],()=>[]).boxes;
  strokes(78,652,32);
  assert(!insetGuard(frame()),'an isolated icon must not count as an inset ID');
  strokes(78,652,110);
  assert(insetGuard(frame()));
  assert.deepEqual(hits(),[],'an inset alone cannot authorize output');
  strokes(30,688,106);
  assert(hits().some(b=>b.y<652&&b.y+b.height>663),'protect a shifted ID over the existing HUD');
  g.clearRect(0,0,1280,680);
  strokes(78,616,110);
  assert(hits().every(b=>b.y>640),'a detached menu line must not enlarge a left HUD');
  g.fillStyle='#123456';g.fillRect(0,0,1280,720);
  g.fillStyle='white';g.font='bold 19px Arial';g.fillText('UID 800123456',1112,707);
  const input=c.toBuffer('image/png');
  const profile=join(root,'api-profile');mkdirSync(profile);
  const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
  const {error,status,stdout,stderr}=spawnSync(python,['-B',resolve('tests/screenshot.py'),executable,profile,...(app?[app]:[])],
    {input,windowsHide:true,timeout:960000,maxBuffer:4*1024*1024});
  if(error)throw error;
  assert.equal(status,0,stderr.toString());
  let off=0;
  for(const [width,height,x,y] of [[1280,720,1140,699],[1024,600,10,11],[1024,600,10,11],[1280,720,1140,699]]){
    const n=stdout.readUInt32BE(off);off+=4;
    const png=stdout.subarray(off,off+n);off+=n;
    assert.equal(png.length,n);
    assert(!png.equals(input));
    const image=await loadImage(png);
    assert.deepEqual([image.width,image.height],[width,height]);
    g.drawImage(image,0,0);
    assert.deepEqual([...g.getImageData(x,y,1,1).data],[0,0,0,255]);
    assert.deepEqual([...g.getImageData(30,40,1,1).data],[18,52,86,255]);
  }
  assert.equal(off,stdout.length);
  console.log('MIU screenshot API verified with a real child process: preheat, auto PNG, BGRA/RGBA, repeated calls and refusals');
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  mkdirSync('.qa',{recursive:true});
  const root=mkdtempSync(resolve('.qa/screenshot-'));
  const exe=process.argv[2];
  await verifyScreenshot(exe?resolve(exe):createRequire(import.meta.url)('electron'),root,exe?null:resolve('dist/desktop'));
}
