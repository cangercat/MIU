import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

// Fail closed before loading Electron. No local or self-hosted capture tests.
const env=process.env;
if(process.platform!=='win32'||process.arch!=='x64'||env.GITHUB_ACTIONS!=='true'||
   env.RUNNER_ENVIRONMENT!=='github-hosted'||env.RUNNER_OS!=='Windows'||env.RUNNER_ARCH!=='X64')
  throw Error('Requires a GitHub-hosted Windows x64 runner');

const {createCanvas,loadImage}=await import('@napi-rs/canvas');
const title='MIU-fixture-'+randomUUID();
const area={x:222,y:138,width:196,height:124};
const childEnv={...env,MIU_TEST_WINDOW:title};
for(const k of Object.keys(childEnv))if(/^(ELECTRON_RUN_AS_NODE|NODE_OPTIONS|MIU_FIXTURE_OWNER)$/i.test(k))delete childEnv[k];
const child=spawn(createRequire(import.meta.url)('electron'),[resolve('tests/window-fixture.mjs')],{
  env:childEnv,stdio:['pipe','pipe','inherit'],windowsHide:true
});
const closed=once(child,'close');
let stage='starting the isolated fixture';
const deadline=setTimeout(()=>{console.error('Window test timeout while '+stage);child.kill()},90000);
const chunks=child.stdout[Symbol.asyncIterator]();
let pending=Buffer.alloc(0);
async function read(n){
  const bytes=Buffer.alloc(n);
  for(let pos=0;pos<n;){
    if(!pending.length){
      const {done,value}=await chunks.next();
      if(done)throw Error('Fixture disconnected while '+stage);
      pending=value;
    }
    const count=pending.copy(bytes,pos,0,Math.min(n-pos,pending.length));
    pending=pending.subarray(count);pos+=count;
  }
  return bytes;
}
let serial=0;
async function capture(label,expected,name=title){
  stage=label;
  const packet=Buffer.from(JSON.stringify({v:1,id:++serial,op:'capture',title:name,mode:'fixed',areas:[area],length:0}));
  const prefix=Buffer.alloc(4);prefix.writeUInt32BE(packet.length);
  child.stdin.write(Buffer.concat([prefix,packet]));
  const length=(await read(4)).readUInt32BE();
  assert.ok(length>0&&length<=65536,'Invalid reply header');
  const r=JSON.parse(await read(length));
  assert.equal(r.id,serial);assert.equal(r.v,1);
  if(expected){
    assert.equal(r.status,'error',label);assert.equal(r.code,expected,label);assert.equal(r.length,0);
    console.log('PASS '+label+' ('+expected+', no pixels)');
    return;
  }
  assert.equal(r.status,'masked',label+' failed: '+(r.code||r.status));
  assert.equal(r.type,'image/png');assert.equal(r.masks,1);assert.equal(r.mode,'fixed');
  assert.deepEqual(r.boxes,[{...area,kind:'fixed'}]);
  assert.ok(Number.isSafeInteger(r.length)&&r.length>24&&r.length<4*1024*1024);
  const bytes=await read(r.length);
  assert.equal(bytes.readUInt32BE(0),0x89504e47);
  // Capturers may include the normal Windows title bar and resize borders.
  assert.ok(r.width>=632&&r.width<=664&&r.height>=392&&r.height<=464,'Expected the fixture, never a full screen');
  const image=await loadImage(bytes);
  assert.equal(image.width,r.width);assert.equal(image.height,r.height);
  const ctx=createCanvas(r.width,r.height).getContext('2d');
  ctx.drawImage(image,0,0);
  const pixel=(x,y)=>ctx.getImageData(x,y,1,1).data;
  const blue=pixel(80,80),gold=pixel(560,300);
  assert.ok(blue[2]>155&&blue[0]<85&&gold[0]>190&&gold[2]<115,'Fixture markers missing (black or wrong frame)');
  const redacted=ctx.getImageData(area.x,area.y,area.width,area.height).data;
  assert.ok(redacted.every((value,i)=>value===(i%4===3?255:0)),'UID area must be opaque black');
  console.log('PASS '+label+' (window markers, PNG dimensions and every masked pixel verified)');
}
try{
  let hello=await read(5);
  if(hello[0]===13&&hello[1]===10)hello=Buffer.concat([hello.subarray(2),await read(2)]);
  assert.equal(hello.toString(),'MIU1\n');
  await capture('no partial title match','WINDOW_UNAVAILABLE',title.slice(0,-1));
  await capture('duplicate source entry (injected)','AMBIGUOUS_WINDOW');
  await capture('explicit refusal','WINDOW_DENIED');
  await capture('explicit approval');
  await capture('repeat with cached approval');
  stage='checking prompt and media grant counts';
  child.stdin.end();
  const [code,signal]=await closed;
  assert.equal(signal,null);assert.equal(code,0,'Fixture rejected the media request or approval count');
  console.log('PASS two prompts (deny then allow), two window-only grants, no desktop or audio');
}finally{
  clearTimeout(deadline);
  if(child.exitCode===null&&!child.killed)child.kill();
}
