import {readFileSync as read,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createCanvas} from '@napi-rs/canvas';
import {gunzipSync} from 'node:zlib';
import {createScanner} from '../src/engine.mjs';
import {redact} from '../src/core.mjs';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const sdk=await createScanner(require('tesseract.js-core/tesseract-core-lstm.js'),
 read(require.resolve('tesseract.js-core/tesseract-core-lstm.wasm')),
 gunzipSync(read(require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'))));
const cases=[];
for(const [w,h] of [[1280,720],[1366,768],[1600,900],[1920,1080],[2560,1440],[3440,1440],[3840,2160],[1080,1920],[1920,1200],[1440,900]]){
 for(const test of ['corner','menu','dark','two','bare','none']){
  const c=createCanvas(w,h),ctx=c.getContext('2d');
  const g=ctx.createLinearGradient(0,0,w,h);
  g.addColorStop(0,'#132237');g.addColorStop(.54,'#577985');g.addColorStop(1,'#24405b');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const expected=[];
  function text(str,right,bottom,size,isDark){
    const px=Math.floor(size);
    ctx.font='bold '+px+'px Arial';ctx.textAlign='right';
    const width=ctx.measureText(str).width;
    ctx.fillStyle=isDark?'#eeeeef':'#223344';
    if(isDark)ctx.fillRect(right-width-15,bottom-size*1.4,width+30,size*2);
    ctx.fillStyle=isDark?'#111222':'#f8f9ff';
    ctx.fillText(str,right,bottom);
    expected.push({l:Math.ceil(right-width)+1,t:Math.ceil(bottom-.69*px),r:right-1,b:bottom-1});
  }
  const s=Math.max(14,Math.floor(Math.min(h,w*.8)*.0195));
  if(['corner','two','bare'].includes(test))text(test==='bare'?'812340097':'UID: 812340097',w-12,h-10,s,false);
  if(['menu','two','dark'].includes(test))text('UID 723458120',Math.ceil(w*.54),Math.ceil(h*.38),s*1.35,test==='dark');
  const input=ctx.getImageData(0,0,w,h);
  const result=sdk.scan(input);
  const passed=expected.length?expected.every(e=>result.boxes.some(b=>b.x<=e.l&&b.x+b.width>=e.r&&b.y<=e.t&&b.y+b.height>=e.b)):result.boxes.length===0;
  if(result.boxes.length){
    const out=redact(input,result.boxes);
    assert.notEqual(out.data.buffer,input.data.buffer);
  }
  if(!passed)console.log('miss',w,h,test,JSON.stringify(result.boxes));
  cases.push({w,h,test,passed});
  c.width=1;
 }
}
sdk.close();
mkdirSync('.qa',{recursive:true});
writeFileSync('.qa/ocr-results.json',JSON.stringify(cases,null,2));
const n=cases.filter(c=>c.passed).length;
console.log('Synthetic coverage: '+n+'/'+cases.length);
if(n!==cases.length)process.exitCode=1;
