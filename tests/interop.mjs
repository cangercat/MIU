import {chromium} from 'playwright-core';
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {handoff} from '../src/open.mjs';
import assert from 'node:assert/strict';

const roster=JSON.parse(readFileSync('docs/ranking.json','utf8'));
const path=process.env.CHROME_BIN||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/chromium');
const browser=await chromium.launch({headless:true,executablePath:path});
mkdirSync('.qa/interop',{recursive:true});
try{
  const page=await browser.newPage({offline:true});
  await page.addScriptTag({path:resolve('dist/miu.js')});
  const animation=await page.evaluate(()=>{
    const b={x:10,y:15,width:30,height:10};
    const moving=MIU.place(b,2,{...b,x:90});
    return MIU.frameBoxes([moving],1,180,90);
  });
  assert.deepEqual(animation,[{x:47,y:12,width:36,height:16}]);
  await page.evaluate(()=>{window.client=MIU.createClient()});
  const results=[];
  for(let i=0;i<roster.length;i++){
    const row=roster[i];
    // A named test card, explicitly not a screenshot from the upstream binary.
    const file='.qa/interop/'+row.code+' 输入 '+(i+1)+'.png';
    const [w,h]=[[960,540],[1024,576],[1440,900],[1280,720],[1680,720],[900,1200]][i%6];
    await page.setViewportSize({width:w,height:h});
    await page.evaluate(({name,code,i})=>{
      document.body.style.cssText='margin:0; background:hsl('+(i*11%360)+' 45% 23%);color:#fff;padding:50px;font:normal 26px Arial';
      document.body.textContent='MIU  /  '+code+'  /  synthetic test  ·  '+name;
      const uid=document.createElement('span');
      uid.style.cssText='position:fixed;bottom:12px;right:16px;font:bold '+(17+i%6)+'px/1.1 Arial;color:white;';
      uid.id='uid';uid.textContent='UID: '+(800000000+7919*i);
      document.body.append(uid);
    },{name:row.name,code:row.code,i});
    const area=await page.locator('#uid').boundingBox();
    const buffer=await page.screenshot({type:'png',path:file});
    const out=await page.evaluate(async ({data,area})=>{
      const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob());
      const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0);image.close();
      const src=ctx.getImageData(0,0,c.width,c.height);
      const found=await window.client.scan(src,{scope:'corner'});
      if(!found.boxes.length)return {count:0,passed:false};
      const flat=MIU.redact(src,found.boxes);
      let pixels=0,misses=0;
      for(let y=Math.floor(area.y);y<area.y+area.height;y++)for(let x=Math.floor(area.x);x<area.x+area.width;x++){
        const p=(y*c.width+x)*4;
        if(src.data[p]>160){pixels++;if(flat.data[p]||flat.data[p+1]||flat.data[p+2]||flat.data[p+3]!==255)misses++}
      }
      return {count:found.boxes.length,passed:pixels>0&&!misses,misses};
    },{data:buffer.toString('base64'),area});
    const session=await handoff([file],{timeout:12000});
    try{
      const response=await fetch(session.url);
      const text=await response.text();
      const payload=JSON.parse(text.match(/<template id="incoming">(.+?)<\/template>/)[1]);
      assert(response.ok && payload.length===1 && Buffer.from(payload[0].contents,'base64').equals(buffer));
    }finally{session.close()}
    results.push({code:row.code,w,h,handoff:true,...out});
    if(!out.passed||i%10===0)console.log(row.code,JSON.stringify(out));
    writeFileSync('.qa/interop.json',JSON.stringify(results,null,2));
  }
  await page.evaluate(()=>window.client.close());
  console.log(results.length,'handoffs,',results.filter(r=>r.passed).length,'synthetic UIDs covered');
  assert(results.every(r=>r.passed));
}finally{await browser.close()}
