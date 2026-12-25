import {chromium} from 'playwright-core';
import {createCanvas} from '@napi-rs/canvas';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {landscape} from '../src/demo.mjs';

mkdirSync('.qa',{recursive:true});
const w=Number(process.env.MIU_TEST_WIDTH||960),h=w*9/16,s=w/960;
const webm=process.env.MIU_TEST_FORMAT==='webm',rate=Number(process.env.MIU_TEST_RATE||30),n=rate*5;
const scene=process.env.MIU_TEST_SCENE,cut=scene==='cut';
const id=w+'-'+rate+(webm?'-vp9':'')+(scene?'-'+scene:''),file='.qa/motion-'+id+(webm?'.webm':'.mp4'),output='.qa/output-'+id;
const codecs=webm?['-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','8','-c:a','libopus']:['-c:v','libx264','-preset','ultrafast','-c:a','aac','-movflags','+faststart'];
const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',w+'x'+h,'-framerate',String(rate),'-i','pipe:0',
 '-f','lavfi','-i','sine=frequency=440:sample_rate=48000',...codecs,'-pix_fmt','yuv420p','-shortest',file],
 {stdio:['pipe','ignore','inherit'],windowsHide:true});
const c=createCanvas(w,h),ctx=c.getContext('2d');
const pos=i=>({x:80+Math.round(90*i/rate)+(cut&&i>=n/2?172:0),y:158+Math.round(46*Math.sin(i*30/rate/32))+(cut&&i>=n/2?176:0)});
const art=[false,true].map(night=>{const bg=createCanvas(w,h);landscape(bg,night);return bg});
ctx.scale(s,s);
for(let i=0;i<n;i++){
 const {x,y}=pos(i);
 ctx.fillStyle='#235571';ctx.fillRect(0,0,960,540);
 ctx.fillStyle='#264865';ctx.fillRect(0,385,960,155);
 if(scene){
  ctx.drawImage(art[cut&&i>=n/2?1:0],-110*i/n,0,1070,580);
  ctx.fillStyle='#132235';
  ctx.fillRect(x,y,202,44);ctx.fillRect(761,490,181,39);
 }
 ctx.fillStyle='#8ad8e2';ctx.fillRect(40,46,90,4);
 ctx.font='bold 18px Arial';ctx.fillStyle='white';ctx.fillText('MIU    /    MOTION TEST',40,82);
 ctx.font='bold 24px Arial';ctx.fillText('UID 800123456',x+10,y+30);
 ctx.font='bold 20px Arial';ctx.fillText('UID 800112233',772,518);
 if(!ff.stdin.write(Buffer.from(ctx.getImageData(0,0,w,h).data.buffer)))await once(ff.stdin,'drain');
}
ff.stdin.end();assert.equal((await once(ff,'exit'))[0],0);
const local=process.env.CHROME_BIN||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/chromium');
const browser=await chromium.launch({headless:true,executablePath:local});
const errors=[];
try{
 const p=await browser.newPage({offline:true,viewport:{width:1440,height:880}});
 p.on('pageerror',e=>{console.log('pageerror',e.message.slice(0,100));errors.push(e.message)});
 p.on('dialog',d=>d.accept());
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,155))});
 p.setDefaultTimeout(30000);
 await p.goto(pathToFileURL(resolve('dist/MIU.html')).href);
 const wait=()=>p.waitForFunction(()=>!document.querySelector('#timeline').hidden&&document.querySelector('#job').hidden&&document.querySelector('#movie').readyState>=2);
 const seek=async time=>{
  await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},time);
  await p.waitForFunction(()=>!document.querySelector('#movie').seeking);
 };
 const toast=()=>p.textContent('#toast');
 await p.setInputFiles('#files',file);await wait();
 assert(await p.isDisabled('#render'));
 const loc=await p.locator('#movie').boundingBox(),a=loc.width/960;
 async function draw(x,y,x2,y2){
   await p.mouse.move(loc.x+x*a,loc.y+y*a);await p.mouse.down();
   await p.mouse.move(loc.x+x2*a,loc.y+y2*a,{steps:6});await p.mouse.up();
 }
 assert.equal(await p.locator('.box').count(),1,'corner auto detection');
 await draw(80,158,282,202);
 await seek(2);await draw(120,174,300,218);
 assert.match(await p.innerText('#keycount'),/^2 /);
 await p.click('#unkey');assert.match(await p.innerText('#keycount'),/^1 /);
 await p.click('#undo');await p.click('#undo');
 await seek(0);
 await p.locator('.toBox').last().click();
 const start=performance.now();
 await p.click('#follow');await wait();
 const trackMs=Math.round(performance.now()-start);
 console.log(w,'tracking ms',trackMs,await p.innerText('#keycount'),await toast());
 if(cut){
   assert(await p.isVisible('#locateLost'),'tracking must stop at the cut');
   await p.click('#locateLost');
   const lost=await p.locator('#movie').evaluate(el=>el.currentTime);
   console.log('found cut at',lost);
   assert(Math.abs(lost-2.5)<.01,'lost timestamp');
   const prev=await p.locator('.box.selected').boundingBox(),dest=pos(n/2);
   await draw((prev.x-loc.x)/a+33,(prev.y-loc.y)/a+15,dest.x+33,dest.y+15);
   assert.equal(await p.getAttribute('#cut','aria-pressed'),'true');
   await p.click('#follow');await wait();
   assert(await p.isHidden('#locateLost'));
   await seek(0);
 }
 assert(parseInt(await p.innerText('#keycount'))>=27);
 await p.click('#nextKey');await p.waitForFunction(()=>document.querySelector('#movie').currentTime>.1);
 await p.click('#prevKey');await p.waitForFunction(()=>document.querySelector('#movie').currentTime<.01);
 await seek(4);
 const box=await p.locator('.box.selected').boundingBox();
 assert(Math.abs((box.x-loc.x)/a-pos(4*rate).x)<5,'moving position');
 await p.click('#play');await p.waitForFunction(()=>document.querySelector('#movie').currentTime>4.04);await p.click('#play');
 await seek(1.8);await p.check('#review');
 await p.mouse.move(10,10);
 await p.waitForFunction(()=>document.querySelector('#toast').hidden);
 await p.screenshot({path:'.qa/preview-video-'+id+'.png'});
 await p.click('#render');await p.click('#abort');await wait();
 assert(await p.isEnabled('#render'));
 const t=performance.now();
 const result=p.waitForEvent('download',{timeout:90000}).catch(()=>null);
 await p.click('#render');await wait();
 console.log('render state',await toast());
 const d=await Promise.race([result,new Promise(r=>setTimeout(()=>r(null),2000))]);
 assert(d,'missing download');
 const ms=Math.round(performance.now()-t);
 const dst=output+'.'+d.suggestedFilename().split('.').pop();
 await d.saveAs(dst);
 const probe=path=>JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_entries','stream=codec_name,codec_type,width,height,duration,nb_frames',path],{encoding:'utf8'})).streams;
 const info=probe(dst);console.log('export ms',ms,info);
 assert(info.some(t=>t.codec_type==='audio'));
 assert(info.some(t=>t.width===w&&t.height===h));
 const proc=spawn('ffmpeg',['-v','error','-i',dst,'-vf','scale=960:540','-pix_fmt','gray','-f','rawvideo','pipe:1'],{stdio:['ignore','pipe','inherit'],windowsHide:true});
 const chunks=[];for await(const buf of proc.stdout)chunks.push(buf);
 const pixels=Buffer.concat(chunks);
 assert.equal(pixels.length,n*960*540);
 let maxPixel=0;
 for(let i=0;i<n;i++){
   const offset=i*960*540,point=pos(i);
   assert(pixels[offset+120*960+120]>18,'background lost');
   for(const [x,y,ww,hh] of [[point.x+8,point.y+10,177,23],[774,504,140,14]]){
    for(let row=y;row<y+hh;row++)for(let col=x;col<x+ww;col++)maxPixel=Math.max(maxPixel,pixels[offset+row*960+col]);
   }
 }
 console.log('verified',n,'frames, max gray',maxPixel);
 assert(maxPixel<55,'uncovered area');
 await p.check('#mute');
 const next=p.waitForEvent('download',{timeout:90000});await p.click('#render');await wait();
 const muted=output+'-mute.'+dst.split('.').pop();
 await (await next).saveAs(muted);assert(!probe(muted).some(t=>t.codec_type==='audio'));
 await p.press('body','ArrowRight');assert(await p.isDisabled('#render'));
 await p.click('#remove');assert(await p.isVisible('#home'));
 if(webm){
   // A first draw can be empty despite HAVE_ENOUGH_DATA. Keep the natural
   // import above and reproduce that one transient read separately.
   await p.evaluate(()=>{
     const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage;
     window.skippedFirstFrame=false;
     proto.drawImage=function(source,...args){
       if(source instanceof HTMLVideoElement){
         proto.drawImage=draw;
         window.skippedFirstFrame=true;
         return;
       }
       return draw.call(this,source,...args);
     };
   });
   await p.setInputFiles('#files',file);await wait();
   assert(await p.evaluate(()=>window.skippedFirstFrame));
   assert.equal(await p.locator('.box').count(),1,'recover a transparent first video frame');
   assert(await p.isDisabled('#render'));
   console.log('Transparent first frame recovered before manual review');
 }
 assert.deepEqual(errors,[]);
 writeFileSync('.qa/video-'+id+'.json',JSON.stringify({w,h,rate,n,trackMs,ms,maxPixel,info}));
 console.log('cancel, mute, edit invalidation and close OK');
}finally{await browser.close()}
