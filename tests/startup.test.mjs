import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {loadProcessor,timedRequest} from '../desktop/startup.mjs';
import {replyError} from '../desktop/wire.mjs';

const clock=t=>t.mock.timers.enable({apis:['setTimeout']});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('a slow first page load leaves the entire operation budget available',async t=>{
  clock(t);
  let discards=0,scans=0;
  const first=timedRequest(async(signal,ready)=>{
    await loadProcessor({loadFile:()=>delay(274359)},'processor.html',signal,()=>discards++);
    ready();scans++;
    await delay(69_999);signal.throwIfAborted();
    return 'ready';
  });
  t.mock.timers.tick(274359);await flush();
  assert.equal(scans,1);
  t.mock.timers.tick(69_999);
  assert.equal(await first,'ready');
  t.mock.timers.tick(420_000);
  assert.equal(discards,0);
});

test('a hung page is discarded, replies with no bytes and cannot finish a later request',async t=>{
  clock(t);
  let resume,discards=0,scans=0;
  const stalled=timedRequest(async(signal,ready)=>{
    await loadProcessor({loadFile:()=>new Promise(resolve=>{resume=resolve})},'page',signal,()=>discards++);
    ready();scans++;
  });
  t.mock.timers.tick(300_000);
  await assert.rejects(stalled,{message:'STARTUP_TIMEOUT'});
  assert.equal(discards,1);
  assert.deepEqual(replyError(1,'STARTUP_TIMEOUT'),{v:1,id:1,status:'error',code:'STARTUP_TIMEOUT',length:0});
  assert.equal(await timedRequest(async(_,ready)=>{ready();return 'new'}),'new');
  resume();await flush();
  assert.equal(scans,0);assert.equal(discards,1);
});

test('warm jobs do not get an extra startup grace period or reset on a second ready signal',async t=>{
  clock(t);
  let aborts=0;
  const stalled=timedRequest(async(signal,ready)=>{
    ready();
    signal.addEventListener('abort',()=>aborts++);
    await delay(10_000);ready();await delay(100_000);
  });
  t.mock.timers.tick(10_000);await flush();
  t.mock.timers.tick(59_999);assert.equal(aborts,0);
  t.mock.timers.tick(1);
  await assert.rejects(stalled,{message:'PROCESSING_TIMEOUT'});
  assert.equal(aborts,1);assert.equal(replyError(2,'PROCESSING_TIMEOUT').length,0);
});

test('a rejected page load and user cancellation clean up the affected page only',async()=>{
  const controller=new AbortController();
  let discards=0;
  await assert.rejects(loadProcessor({loadFile:async()=>{throw Error('offline')}},'page',controller.signal,()=>discards++),/offline/);
  const active=loadProcessor({loadFile:async()=>{controller.abort()}},'page',controller.signal,()=>discards++);
  await assert.rejects(active,/CANCELLED/);
  assert.equal(discards,2);
});
import {directInput} from '../desktop/pixels.mjs';
import {appendDetections} from '../src/screenshot.mjs';

test('preparation and in-memory pixels bypass the browser, window capture always requests it',()=>{
  assert(directInput({op:'prepare'},Buffer.alloc(0)));
  for(const format of ['rgba','bgra'])assert(directInput({op:'mask',format},Buffer.alloc(4)));
  assert(!directInput({op:'capture'},Buffer.alloc(0)));
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4H8DwHwAF8AJPyBbvuwAAAABJRU5ErkJggg==','base64');
  const handles=b=>directInput({op:'mask',format:'encoded'},b);
  assert(handles(png));
  for(const type of ['acTL','eXIf','iCCP','tRNS','IHDR']){
    const extra=Buffer.alloc(12);extra.write(type,4);
    assert(!handles(Buffer.concat([png.subarray(0,33),extra,png.subarray(33)])));
  }
  assert(!handles(png.subarray(0,-1)));
  png[28]=1;assert(!handles(png));
});

test('both screenshot paths withhold image data when recognition is uncertain',()=>{
  assert.throws(()=>appendDetections([{kind:'fixed'}],{boxes:[]}),/NO_UID/);
  assert.throws(()=>appendDetections([],{boxes:[{kind:'partial'}]}),/REVIEW_REQUIRED/);
  assert.throws(()=>appendDetections([],{boxes:[{kind:'hud'}],truncated:true}),/REVIEW_REQUIRED/);
});
