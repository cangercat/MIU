import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';

await mkdir('.qa',{recursive:true});
const executablePath=process.env.CHROME_BIN||process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/chromium');
const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking']});
try{
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:818},offline:true});
  const events=[];
  page.on('pageerror',err=>events.push(err.message));
  page.on('download',()=>events.push('unexpected download'));
  page.on('request',req=>{if(/^https?:/.test(req.url()))events.push('network')});
  await page.addInitScript(()=>{
    // Only generated video frames reach the picker in this test.
    window.kind='window';
    window.copies=[];
    Object.defineProperty(navigator,'clipboard',{value:{async write(items){
      const png=await items[0].getType('image/png');
      const image=await createImageBitmap(png);
      const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
      window.copies.push([c.width,c.height,...ctx.getImageData(c.width-90,c.height-26,1,1).data]);
      image.close();
    }}});
    Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async opts=>{
      if(opts.audio!==false||opts.video.displaySurface!=='window')throw Error('wrong constraints');
      if(window.kind==='cancel')throw new DOMException('cancel','NotAllowedError');
      const c=document.createElement('canvas');c.width=1280;c.height=720;
      const ctx=c.getContext('2d');ctx.fillStyle='#172655';ctx.fillRect(0,0,c.width,c.height);
      if(window.kind!=='blank'){
        ctx.font='bold 19px Arial';ctx.fillStyle='white';ctx.fillText('UID 800123456',1112,707);
      }
      const stream=c.captureStream(30),track=stream.getVideoTracks()[0];
      const interval=setInterval(()=>{
        if(track.readyState==='ended'){clearInterval(interval);return}
        ctx.fillStyle='red';ctx.fillRect(1,1,2,2);
      },32);
      const settings=track.getSettings.bind(track);
      track.getSettings=()=>({...settings(),displaySurface:window.kind==='screen'?'monitor':'window'});
      window.testTrack=track;
      return stream;
    }});
  });
  await page.goto(pathToFileURL(resolve('dist/MIU-Capture.html')).href);
  await page.locator('#shot').waitFor();
  await page.screenshot({path:'.qa/capture-home.png',fullPage:true});
  const finished=()=>page.waitForFunction(()=>!document.querySelector('#shot').disabled,null,{timeout:45000});
  const pick=async kind=>{
    await page.evaluate(k=>window.kind=k,kind);await page.locator('#pick').click();
    await page.waitForFunction(()=>!document.querySelector('#pick').disabled);
  };
  const status=()=>page.locator('#status').innerText();
  await page.locator('#shot').click();await finished();
  assert(await page.locator('#copy').isEnabled(),await status());
  await page.locator('#copy').click();await page.waitForFunction(()=>window.copies.length===1);
  assert.deepEqual(await page.evaluate(()=>window.copies[0]),[1600,900,0,0,0,255]);
  await page.screenshot({path:'.qa/capture-result.png',fullPage:true});
  await page.locator('#profile').selectOption('right');
  assert(await page.locator('#copy').isDisabled());
  await pick('window');await page.locator('#shot').click();await finished();
  assert(await page.locator('#copy').isEnabled(),await status());
  await page.locator('#copy').click();await page.waitForFunction(()=>window.copies.length===2);
  assert.deepEqual(await page.evaluate(()=>window.copies[1]),[1280,720,0,0,0,255]);
  await page.locator('#mask').uncheck();
  assert(await page.locator('#copy').isDisabled()&&await page.locator('#shot').isDisabled());
  assert.equal(await page.evaluate(()=>window.testTrack.readyState),'ended');
  await page.locator('#mask').check();
  await pick('blank');await page.locator('#shot').click();await finished();
  assert.match(await status(),/没有找到 UID/);
  assert(await page.locator('#copy').isDisabled());
  await pick('screen');assert.match(await status(),/单个窗口/);
  assert.equal(await page.evaluate(()=>window.testTrack.readyState),'ended');
  await pick('cancel');assert.match(await status(),/取消/);
  await pick('window');
  await page.evaluate(()=>window.testTrack.dispatchEvent(new Event('ended')));
  assert(await page.locator('#shot').isDisabled());
  await page.locator('#stop').click();await page.locator('#language').click();
  assert.equal(await page.locator('#run').textContent(),'Try sample');
  for(const width of [390,320,768,900,1280]){
    await page.setViewportSize({width,height:835});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(width===390)await page.screenshot({path:'.qa/capture-phone.png',fullPage:true});
  }
  assert.equal(await page.evaluate(()=>window.copies.length),2);
  assert.deepEqual(events,[]);
  console.log('Capture verified: offline, English/Chinese, 320–1280 px, masked clipboard mock, ended, denied, blank, wrong surface, reset');
}finally{await browser.close()}
