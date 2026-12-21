import {createCanvas} from '@napi-rs/canvas';
import {landscape} from '../src/demo.mjs';
import {createScanner} from '../src/engine.mjs';
import {createRequire} from 'node:module';
import {readFileSync as read,writeFileSync,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const ocr=await createScanner(require('tesseract.js-core/tesseract-core-lstm.js'),
  read(require.resolve('tesseract.js-core/tesseract-core-lstm.wasm')),
  gunzipSync(read(require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'))));
const stats=[];
for(const width of [1920,3840]){
 const height=width*9/16;
 const c=createCanvas(width,height);landscape(c,false,true);
 const pixels=c.getContext('2d').getImageData(0,0,width,height);
 for(const scope of ['full','corner']){
  const times=[];
  for(let i=0;i<4;i++){
   const start=performance.now();
   const report=ocr.scan(pixels,{scope});
   const ms=Math.round(performance.now()-start);
   assert(report.boxes.some(b=>b.x<width*.94&&b.x+b.width>width*.98&&b.y<height*.97&&b.y+b.height>height*.97));
   if(i)times.push(ms);
  }
  stats.push({width,scope,times,medianMs:[...times].sort((a,b)=>a-b)[1]});
  console.log(stats.at(-1));
 }
}
ocr.close();
mkdirSync('.qa',{recursive:true});
writeFileSync('.qa/benchmark.json',JSON.stringify(stats,null,2));
