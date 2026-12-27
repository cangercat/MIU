import test from 'node:test';
import assert from 'node:assert/strict';
import {redact,corner,clip,candidates,mergeDetections,normalizeFilename} from '../src/core.mjs';
import {at,place,tracker,frameBoxes} from '../src/motion.mjs';
import {createScanner} from '../src/engine.mjs';
import {reviewCorners} from '../src/review.mjs';
import {hudBands} from '../src/locate.mjs';
import {inspect} from '../src/formats.mjs';
import {blobWriter} from '../src/chunks.mjs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {mkdtempSync,readFileSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const img={data:new Uint8ClampedArray(8*4*4).fill(69),width:8,height:4};
const b={x:2,y:1,width:2,height:2};
test('VP9 keeps a full guard band, clips odd frame edges and respects target timing',async()=>{
  const {vp9Boxes,frameBoxes}=await import('../src/motion.mjs');
  const tracks=[{x:25,y:27,width:23,height:14},{x:84,y:42,width:16,height:12,startAt:1}];
  assert.deepEqual(vp9Boxes(tracks,0,101,55),[{x:16,y:16,width:40,height:39}]);
  assert.deepEqual(vp9Boxes(tracks,1,101,55)[1],{x:72,y:32,width:29,height:23});
  assert.deepEqual(frameBoxes(tracks,0,101,55),[{x:22,y:24,width:29,height:20}]);
});
test('a missed OCR read keeps a reviewable HUD mask in batch and quick scans',async()=>{
  // Reproduce the empty recognition result seen in Apple silicon WebKit.
  const scanner=await createScanner(async()=>({
    FS:{writeFile(){}},HEAPU8:new Uint8Array(4096*1024),_malloc:()=>1,_free(){},destroy(){},
    TessBaseAPI:class{
      Init(){return 0} SetVariable(){} SetImage(){} SetSourceResolution(){} SetPageSegMode(){}
      GetTSVText(){return ''} Clear(){} End(){}
    }
  }));
  const w=1280,h=720,c=createCanvas(w,h),g=c.getContext('2d');
  const fixture=await loadImage(readFileSync(new URL('./fixtures/batch.png',import.meta.url)));
  g.drawImage(fixture,0,0);
  try{
    for(const scope of ['full','corner','auto']){
      const px=g.getImageData(0,0,w,h);
      const {boxes,needsReview}=scanner.scan(px,{scope});
      assert.equal(boxes.length,1,scope);
      assert.equal(needsReview,true);
      const out=redact(px,boxes);
      let glyphs=0;
      for(let y=680;y<710;y++)for(let x=1060;x<w;x++){
        const offset=4*(y*w+x);
        if(px.data[offset]<200)continue;
        glyphs++;
        assert.deepEqual([...out.data.subarray(offset,offset+4)],[0,0,0,255]);
      }
      assert(glyphs>100);
    }
    g.fillStyle='#285478';g.fillRect(0,0,w,h);
    for(const scope of ['corner','full','auto'])assert.deepEqual(scanner.scan(g.getImageData(0,0,w,h),{scope}).boxes,[]);
    g.drawImage(fixture,-1060,0);
    assert.deepEqual(scanner.scan(g.getImageData(0,0,w,h),{scope:'corner'}).boxes,[]);
    assert.equal(scanner.scan(g.getImageData(0,0,w,h),{scope:'full'}).boxes.length,1);
  }finally{scanner.close()}
});
test('the editor recovers a visible UID row after an empty worker result',async()=>{
  const w=1280,h=720,canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
  const fixture=await loadImage(readFileSync(new URL('./fixtures/batch.png',import.meta.url)));
  ctx.fillStyle='#285478';ctx.fillRect(0,0,w,h);
  assert.deepEqual(reviewCorners(canvas),[]);
  ctx.drawImage(fixture,0,0);
  for(const quick of [false,true]){
    const boxes=reviewCorners(canvas,quick);
    assert.equal(boxes.length,1);
    const b=boxes[0];
    assert.equal(b.kind,'partial');
    assert(b.x<=1081&&b.y<=685&&b.x+b.width>=1226&&b.y+b.height>=700);
  }
  ctx.fillRect(0,0,w,h);ctx.drawImage(fixture,-1060,0);
  assert.deepEqual(reviewCorners(canvas,true),[]);
  assert.equal(reviewCorners(canvas).length,1);
});
test('a fresh HUD strip recovers a delayed batch read without approving it',async()=>{
  const width=1280,height=720,g=createCanvas(width,height).getContext('2d');
  const example=await loadImage(readFileSync(new URL('./fixtures/batch.png',import.meta.url)));
  const pending={width,height,getContext:()=>({getImageData(x,y,w,h){
    if(w<width)return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};
    assert(y>=height*.9&&h<=height*.1);
    return g.getImageData(x,y,w,h);
  }})};
  assert.deepEqual(reviewCorners(pending),[]);
  g.drawImage(example,0,0);
  for(const quick of [false,true]){
    const boxes=reviewCorners(pending,quick);
    assert.equal(boxes.length,1);
    const [b]=boxes;
    assert.equal(b.kind,'partial');
    assert(b.x<=1081&&b.y<=685&&b.x+b.width>=1226&&b.y+b.height>=700);
  }
  g.clearRect(0,0,width,height);g.drawImage(example,-1060,0);
  assert.deepEqual(reviewCorners(pending,true),[]);
  assert.equal(reviewCorners(pending).length,1);
});
test('a right-side watermark cannot suppress a left UID or an inset phone layout',()=>{
  const w=1600,h=900,ctx=createCanvas(w,h).getContext('2d');
  function example(start,rightY){
    ctx.fillStyle='#20466c';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#eee';
    // Narrow white strokes simulate the row of text, without a game image.
    for(let x=start;x<start+101;x+=6)ctx.fillRect(x,871,2,13);
    for(let x=1405;x<1555;x+=5)ctx.fillRect(x,rightY,2,13);
    return hudBands(ctx.getImageData(0,0,w,h));
  }
  for(const start of [31,134]){
    const boxes=example(start,859);
    assert(boxes.some(b=>b.x<=start&&b.x+b.width>=start+101&&b.y<=871&&b.y+b.height>=884));
    assert(boxes.some(b=>b.x>1200));
  }
  // A strong bottom-aligned number remains distinguishable from the chat prompt.
  assert.equal(example(31,882).length,1);
});
test('outward rounding clips only to visible pixels',()=>{
  assert.deepEqual(clip({x:-.5,y:1.4,width:2.6,height:1.1},8,4),{x:0,y:1,width:3,height:2});
  for(const dims of [[1,1],[1080,1920],[3840,2160]]){
    const box=corner(...dims);assert.equal(box.x+box.width,dims[0]);assert.equal(box.y+box.height,dims[1]);
  }
});
test('opaque mask, independent copy, unchanged neighbours',()=>{
 const out=redact(img,[b]);
 for(let i=0;i<32;i++){
  const black=[10,11,18,19].includes(i);
  assert.deepEqual([...out.data.subarray(4*i,4*i+4)],black?[0,0,0,255]:[69,69,69,69]);
 }
 assert(img.data.every(n=>n===69));
 assert.equal(normalizeFilename(3),'redacted-003.png');
});
test('fail closed on missing masks, malformed images and out-of-bounds input',()=>{
 for(const boxes of [[],[null],[{...b,x:8}],[{...b,x:NaN}],[{...b,width:0}],Array(257).fill(b)])assert.throws(()=>redact(img,boxes));
 for(const width of [0,1.2,0xffffffff,7])assert.throws(()=>redact({...img,width},[b]));
 assert.throws(()=>inspect(Buffer.from('<script>untrusted</script>')));
});
test('animated WebP and APNG are rejected before decoding',()=>{
 const bytes=Buffer.alloc(64);
 bytes.write('RIFF');bytes.write('WEBPVP8X',8);bytes[20]=2;
 assert.throws(()=>inspect(bytes),/ANIMATED/);
 const png=createCanvas(30,30).toBuffer('image/png');png.write('acTL',37);
 assert.throws(()=>inspect(png),/ANIMATED/);
});
test('split labels and digit groups produce only geometry and classification',()=>{
 const tsv=['UID:', '8123','40091'].map((t,i)=>[5,1,1,1,1,i,40+i*40,40,36,13,92,t].join('\t')).join('\n');
 const hits=candidates(tsv,{x:4,y:2},1,280,90);
 assert.equal(hits.length,1);assert.equal(hits[0].kind,'uid');
 assert(!JSON.stringify(hits).includes('8123'));
 assert.equal(mergeDetections([...hits,...hits]).length,1);
});
test('linear interpolation, edge hold, padding and keyframe replacement',()=>{
 const end={...b,x:6};
 const tr=place(b,2,end);
 assert.deepEqual(at(tr,1),{...b,x:4});assert.deepEqual(at(tr,-1),b);
 assert.deepEqual(at(tr,30),end);assert.deepEqual(at(b,3),b);
 const next=place(tr,2,{...b,x:5});assert.equal(next.keys.length,2);assert.equal(at(next,2).x,5);
 assert.equal(at(tr,2).x,6);
 assert.deepEqual(frameBoxes([tr],1,8,4),[{x:1,y:0,width:7,height:4}]);
});
test('tracking detects motion, refuses low detail and stops at a scene cut',()=>{
 function frame(offset){
  const c=createCanvas(220,100),x=c.getContext('2d');x.fillStyle='black';x.fillRect(0,0,220,100);
  if(offset!==undefined){x.fillStyle='white';x.font='bold 19px Arial';x.fillText('UID 800683',offset,52)}
  return x.getImageData(0,0,220,100);
 }
 const area={x:10,y:31,width:122,height:27};
 assert.throws(()=>tracker(frame(),area),/LOW_DETAIL/);
 const search=tracker(frame(10),area);assert.equal(search(frame(22)).x,22);
 assert.equal(search(frame()),null);
});
test('a hard cut holds the preceding mask, then jumps on the first new frame',()=>{
  const track=place({...b,stopped:true,stoppedAt:2},2,{...b,x:5});
  assert.equal(at(track,1.999).x,2);
  assert.equal(at(track,2).x,5);
  assert.equal(at(place(track,2,{...b,x:6}),1.98).x,2);
});
test('chunked output supports container header rewrites, holes and appends',async()=>{
 const a=blobWriter();
 const put=(position,...bytes)=>a.write({position,data:Uint8Array.of(...bytes)});
 put(2,3,4);put(0,1,2);put(4,5);put(3,4,5,6);
 assert.deepEqual([...new Uint8Array(await a.finish('video/mp4').arrayBuffer())],[1,2,3,4,5,6]);
 assert.throws(()=>put(3000000,1));
});
test('CLI binds review to source bytes and never replaces files',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'miu-'));
 const [src,report,out]=['input.png','review.json','output.png'].map(s=>join(dir,s));
 const cmd=(...args)=>spawnSync(process.execPath,['src/cli.mjs',...args],{encoding:'utf8',windowsHide:true});
 try{
  const canvas=createCanvas(640,360),g=canvas.getContext('2d');
  g.fillStyle='#284667';g.fillRect(0,0,640,360);g.fillStyle='white';g.font='bold 19px Arial';g.fillText('UID 812300123',465,350);
  const bytes=canvas.toBuffer('image/png');writeFileSync(src,bytes);
  const result=cmd('scan',src,'--corner');assert.equal(result.status,0,result.stderr);
  const data=JSON.parse(result.stdout);assert(data.needsReview&&data.boxes.length);assert(!result.stdout.includes('812300123'));
  writeFileSync(report,result.stdout);
  assert.notEqual(cmd('apply',src,report,out).status,0);
  const run=()=>cmd('apply',src,report,out,'--reviewed');
  writeFileSync(src,Buffer.concat([bytes,Buffer.from('change')]));
  assert.match(run().stderr,/IMAGE_MISMATCH/);
  writeFileSync(src,bytes);const done=run();assert.equal(done.status,0,done.stderr);
  assert.match(run().stderr,/EEXIST/);
  const file=await loadImage(readFileSync(out));g.drawImage(file,0,0);
  assert.deepEqual([...g.getImageData(510,345,1,1).data],[0,0,0,255]);
  assert(readFileSync(src).equals(bytes));
 }finally{
   for(const f of [src,report,out])try{unlinkSync(f)}catch(e){if(e.code!=='ENOENT')throw e}
   rmdirSync(dir);
 }
});
