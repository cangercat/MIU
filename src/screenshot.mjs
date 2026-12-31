// A single trusted host owns a client. Its snapshots never modify the source.
import {size,validate,corner,MAX_BOXES} from './core.mjs';
import {canvas,paint,png,decode} from './images.mjs';
import {createClient} from './browser.mjs';

function fail(code){throw Error(code)}
function check(signal){if(signal?.aborted)fail('CANCELLED')}

async function snapshot(source){
  if(source instanceof Blob||source instanceof ArrayBuffer||source instanceof Uint8Array){
    const file=source instanceof Blob?source:new Blob([source]);
    return decode(file);
  }
  if(!source)fail('NO_FRAME');
  const w=source.videoWidth??source.naturalWidth??source.width,h=source.videoHeight??source.naturalHeight??source.height;
  size(w,h);
  const c=canvas(w,h),g=c.getContext('2d',{willReadFrequently:true});
  if(source.data!=null){
    validate(source);
    if(source.format&&!['rgba','bgra'].includes(source.format))fail('PIXEL_FORMAT');
    const pixels=new Uint8ClampedArray(source.data);
    if(source.format==='bgra'){
      for(let i=0;i<pixels.length;i+=4){
        const red=pixels[i+2];pixels[i+2]=pixels[i];pixels[i]=red;
      }
    }
    g.putImageData(new ImageData(pixels,w,h),0,0);
  }else{
    if(typeof source.readyState==='number'&&source.readyState<2)fail('NO_FRAME');
    g.drawImage(source,0,0);
  }
  return c;
}

export function rules({mode='auto',profile='auto',areas=[]},w,h){
  if(!['auto','fixed'].includes(mode)||!['auto','left','right','both'].includes(profile))fail('OPTIONS');
  if(!Array.isArray(areas)||areas.length>MAX_BOXES)fail('INVALID_BOX');
  const boxes=areas.map(b=>{
    if(!b||![b.x,b.y,b.width,b.height].every(Number.isSafeInteger)||b.x<0||b.y<0||b.width<=0||b.height<=0||
       b.x+b.width>w||b.y+b.height>h)fail('INVALID_BOX');
    return {x:b.x,y:b.y,width:b.width,height:b.height,kind:'fixed'};
  });
  if(profile==='left'||profile==='both')boxes.push({...corner(w,h),x:0});
  if(profile==='right'||profile==='both')boxes.push(corner(w,h));
  if(mode==='fixed'&&!boxes.length)fail('BOXES_REQUIRED');
  if(boxes.length>MAX_BOXES)fail('TOO_MANY');
  return boxes;
}

// Both the browser canvas and desktop pixel worker enforce the same output policy.
export function appendDetections(boxes,report){
  if(report.truncated||report.boxes.some(b=>!['uid','hud'].includes(b.kind)))fail('REVIEW_REQUIRED');
  if(!report.boxes.length)fail('NO_UID');
  if(boxes.length+report.boxes.length>MAX_BOXES)fail('TOO_MANY');
  for(const {x,y,width,height,kind} of report.boxes)boxes.push({x,y,width,height,kind});
}
async function maskSnapshot(source,options,scanner){
  const {signal,mode='auto'}=options;
  check(signal);
  const c=await snapshot(source);
  try{
    check(signal);
    const {width,height}=c;
    const g=c.getContext('2d',{willReadFrequently:true});
    const boxes=rules(options,width,height);
    if(mode==='auto'){
      const image=g.getImageData(0,0,width,height);
      const report=await scanner.scan(image,{scope:'auto',transfer:true});
      check(signal);
      appendDetections(boxes,report);
    }
    if(boxes.length>MAX_BOXES)fail('TOO_MANY');
    paint(g,boxes);
    const blob=await png(c);
    check(signal);
    return {version:1,status:'masked',type:'image/png',width,height,masks:boxes.length,mode,
      boxes:boxes.map(({x,y,width,height,kind})=>({x,y,width,height,kind})),blob};
  }finally{c.width=c.height=0}
}

// Wait for a frame actually delivered after a user-selected track was opened.
async function nextFrame(video,track,signal){
  check(signal);
  if(track.readyState!=='live')fail('SOURCE_ENDED');
  await new Promise((resolve,reject)=>{
    let frame;
    const timeout=setTimeout(()=>finish('CAPTURE_TIMEOUT'),7000);
    const stop=()=>finish('SOURCE_ENDED'),cancel=()=>finish('CANCELLED');
    function finish(reason){
      clearTimeout(timeout);
      if(frame!=null)video.cancelVideoFrameCallback(frame);
      track.removeEventListener('ended',stop);
      signal?.removeEventListener('abort',cancel);
      reason?reject(Error(reason)):resolve();
    }
    track.addEventListener('ended',stop,{once:true});
    signal?.addEventListener('abort',cancel,{once:true});
    frame=video.requestVideoFrameCallback(()=>finish());
    video.play().catch(()=>finish('NO_FRAME'));
  });
  if(track.readyState!=='live'||track.muted)fail('NO_FRAME');
}

// Only this method requests a window. Browser callers must invoke it from a
// click. A caller with its own capture path can pass a frame to mask() instead.
export async function selectWindow(){
  if(!navigator.mediaDevices?.getDisplayMedia)fail('WINDOW_UNAVAILABLE');
  const stream=await navigator.mediaDevices.getDisplayMedia({
    video:{displaySurface:'window'},audio:false,monitorTypeSurfaces:'exclude',
    selfBrowserSurface:'exclude',surfaceSwitching:'exclude'
  });
  const video=document.createElement('video');
  const [track]=stream.getVideoTracks();
  const close=()=>{for(const t of stream.getTracks())t.stop();video.srcObject=null};
  const kind=track?.getSettings().displaySurface;
  if(!track||kind!=='window'){close();fail('WINDOW_REQUIRED')}
  video.muted=true;video.playsInline=true;video.srcObject=stream;
  return {close,onEnd:fn=>track.addEventListener('ended',fn,{once:true}),
    async frame(signal){await nextFrame(video,track,signal);return video},
    get active(){return track.readyState==='live'}};
}

export function createScreenshotClient(){
  const engine=createClient();
  let closed=false,active=false;
  async function capture(getFrame,options={}){
    if(closed)fail('CLOSED');
    if(active)fail('BUSY');
    active=true;
    try{
      check(options.signal);
      const input=typeof getFrame==='function'?await getFrame(options.signal):await getFrame.frame(options.signal);
      if(closed)fail('CLOSED');
      const result=await maskSnapshot(input,options,engine);
      if(closed)fail('CLOSED');
      return result;
    }finally{active=false}
  }
  async function prepare(){
    if(closed)fail('CLOSED');
    if(active)fail('BUSY');
    active=true;
    try{
      await engine.scan(new ImageData(160,90),{scope:'auto',transfer:true});
      if(closed)fail('CLOSED');
    }finally{active=false}
  }
  return {prepare,capture,mask:(source,options)=>capture(()=>source,options),
    close(){closed=true;engine.close()}};
}
