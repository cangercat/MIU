import {chromium} from 'playwright-core';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import assert from 'node:assert/strict';
import {inspect} from '../src/formats.mjs';
const cases=JSON.parse(read('docs/samples.json','utf8'));
const bundle=await build({entryPoints:['src/images.mjs'],format:'iife',globalName:'Images',bundle:true,platform:'browser',write:false,define:{'import.meta.url':'"file:///miu/"'}});
const local=process.env.CHROME_BIN||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/chromium');
const browser=await chromium.launch({headless:true,executablePath:local});
const result=[];
try{
 const p=await browser.newPage({offline:true});
 await p.addScriptTag({content:bundle.outputFiles[0].text});
 for(const item of cases){
  const bytes=read('.qa/'+item.code+'.sample');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256,item.code);
  if(item.reject){
   assert.throws(()=>inspect(bytes),/ANIMATED/);
   result.push({code:item.code,rejected:true});continue;
  }
  const type=inspect(bytes).type;
  const checked=await p.evaluate(async({type,b64})=>{
    const src=await(await fetch('data:'+type+';base64,'+b64)).blob();
    const out=await Images.flatten(src,[{x:4,y:4,width:12,height:12}]);
    const c=await Images.decode(out);
    const pixels=c.getContext('2d').getImageData(4,4,12,12).data;
    const passed=pixels.every((v,i)=>v===(i%4===3?255:0));
    const size=[c.width,c.height];c.width=0;
    return {size,passed};
  },{type,b64:bytes.toString('base64')});
  assert(checked.passed,item.code);
  assert.deepEqual(checked.size,[item.width,item.height],item.code);
  result.push({code:item.code,...checked});
 }
 write('.qa/public.json',JSON.stringify(result,null,2));
 console.log(result.length,'public samples,',result.filter(v=>v.passed).length,'PNG round trips,',result.filter(v=>v.rejected).length,'expected animation rejections');
}finally{await browser.close()}
