import {Input,BlobSource,ALL_FORMATS,VideoSampleSink} from 'mediabunny';
import {clip,mergeDetections,MAX_BOXES,union,corner} from './core.mjs';
import {decode,canvas,paint,png} from './images.mjs';
import {tracker,rect} from './motion.mjs';
import {isVideo,exportVideo} from './video.mjs';

function guarded(boxes,profile,w,h){
  if(profile==='right'||profile==='both')boxes.push(corner(w,h));
  if(profile==='left'||profile==='both')boxes.push({...corner(w,h),x:0});
  if(boxes.length>MAX_BOXES)throw Error('TOO_MANY');
  return boxes;
}
function padding(box,w,h,n){
  return clip({x:box.x-n,y:box.y-n,width:box.width+2*n,height:box.height+2*n},w,h);
}
function check(signal){if(signal.aborted)throw Error('CANCELLED')}
async function still(file,scanner,profile,signal){
  const c=await decode(file);
  try{
    const g=c.getContext('2d',{willReadFrequently:true});
    const pixels=g.getImageData(0,0,c.width,c.height);
    const result=await scanner.scan(pixels,{scope:'auto',transfer:true});
    check(signal);
    const boxes=guarded(result.boxes,profile,c.width,c.height);
    if(!boxes.length)throw Error('NO_UID');
    paint(g,boxes);
    return {blob:await png(c),ext:'png',masks:boxes.length,boxes,
      review:result.truncated||boxes.some(b=>!['uid','hud','corner'].includes(b.kind))};
  }finally{c.width=c.height=0}
}
function intersect(a,b){
  const x=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
  const y=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
  return x>0&&y>0&&x*y>.3*Math.min(a.width*a.height,b.width*b.height);
}
function change(a,b){
  let diff=0,peak=0,count=0;
  for(let y=0;y<90;y++){
    let row=0;
    for(let x=0,i=640*y+1;x<160;x++,i+=4){
      const delta=Math.abs(a[i]-b[i]);
      diff+=delta;
      if(delta>23)row++;
    }
    count+=row;peak=Math.max(peak,row);
  }
  return {cut:diff>30*160*90,local:peak>=7&&count>=12&&count<1680,peak};
}
function scaled(box,scale,w,h){
  return clip({x:box.x*scale,y:box.y*scale,width:box.width*scale,height:box.height*scale},w,h);
}
// One sequential demux and decode for all masks. OCR is reserved for the
// first frame, scene changes, lost targets and periodic discovery. Track
// motion on the small canvas, never retaining the decoded frames.
export async function discover(file,scanner,{profile='auto',signal=new AbortController().signal,progress=()=>{}}={}){
  if(file.size>250*1024*1024)throw Error('VIDEO_LIMIT');
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
  const small=canvas(1,1),probe=canvas(160,90),sample=canvas(1,1);
  try{
    const track=await input.getPrimaryVideoTrack();
    if(!track)throw Error('NO_VIDEO');
    const duration=await input.computeDuration();
    const w=await track.getDisplayWidth(),h=await track.getDisplayHeight();
    if(!(duration>0&&duration<=300&&w*h>0&&w*h<=9000000&&Math.max(w,h)<=4096))throw Error('VIDEO_LIMIT');
    const k=Math.min(1,896/Math.max(w,h)),s=Math.min(1,1920/Math.max(w,h));
    small.width=Math.round(w*k);small.height=Math.round(h*k);
    sample.width=Math.round(w*s);sample.height=Math.round(h*s);
    const ctx=c=>c.getContext('2d',{willReadFrequently:true,alpha:false});
    const g=ctx(small),p=ctx(probe),q=ctx(sample);
    const fixed=[],moving=[],history=[];
    let previousPeak=0,rewound=0,lastEvent=-1;
    let active=[],previous,seen=0,scans=0,cuts=0,losses=0,review=false,lastScan=-1,lastTime=0;
    const sink=new VideoSampleSink(track);
    for await(const frame of sink.samples()){
      try{
        check(signal);
        const t=Math.max(0,frame.timestamp);
        if(t>301)throw Error('VIDEO_LIMIT');
        frame.draw(p,0,0,160,90);
        const tiny=p.getImageData(0,0,160,90).data;
        const {cut,local,peak}=previous?change(previous,tiny):{peak:0};
        const popup=local&&peak>previousPeak*1.7&&t-lastEvent>.17&&
          (!active.length||peak>=13&&t-lastScan>.26);
        previousPeak=peak;
        if(popup)lastEvent=t;
        if(cut)cuts++;
        previous=tiny;
        const due=!seen||cut||popup||t-lastScan>=.86;
        const keep=!history.length||t-history.at(-1).time>=.077;
        if(!active.length&&!due&&!keep){lastTime=t;seen++;continue}
        frame.draw(g,0,0,small.width,small.height);
        const image=g.getImageData(0,0,small.width,small.height);
        const lost=[];
        for(const obj of active){
          const match=cut?null:obj.match(image);
          if(!match){lost.push(obj);continue}
          const prev=obj.box.keys.at(-1);
          const point=scaled(match,1/k,w,h);
          if(prev.x!==point.x||prev.y!==point.y||t-prev.time>.13){
            if(t-prev.time>.05)obj.box.keys.push({...rect(prev),time:lastTime});
            obj.box.keys.push({...point,time:t});
          }
        }
        active=active.filter(a=>!lost.includes(a));
        if(due||lost.length){
          frame.draw(q,0,0,sample.width,sample.height);
          const report=await scanner.scan(q.getImageData(0,0,sample.width,sample.height),{scope:'auto',transfer:true});
          check(signal);scans++;
          review||=report.truncated;
          const grouped=mergeDetections(report.boxes);
          for(const b of grouped){
            const full=padding(scaled(b,1/s,w,h),w,h,4);
            if(b.kind==='hud'||b.y>=sample.height*.91&&(b.x<sample.width*.18||b.x+b.width>sample.width*.83)){
              const same=fixed.find(f=>intersect(f,full));
              if(same)Object.assign(same,union(same,full));else fixed.push(full);
              continue;
            }
            if(active.some(a=>intersect(a.box.keys.at(-1),full)))continue;
            if(b.kind!=='uid')review=true;
            const old=lost.shift();
            const box=old?.box||{...full,keys:[],startAt:Math.max(0,cut?t:lastScan)};
            if(!old)moving.push(box);
            if(!old&&seen&&!cut&&history.length){
              // Replay only a short, bounded window in reverse. This covers
              // motion between discovery scans without another decoder pass.
              try{
                const rewind=tracker(image,scaled(full,k,small.width,small.height));
                for(let i=history.length-1;i>=0;i--){
                  const prior=history[i],back=rewind(prior.image);
                  if(!back)break;
                  box.keys.unshift({...scaled(back,1/k,w,h),time:prior.time});rewound++;
                }
              }catch{review=true}
            }
            box.keys.push({...full,time:t,cut:!!old||cut||!box.keys.length});
            if(!old&&seen&&!cut)review=true;
            try{
              const match=tracker(image,scaled(full,k,small.width,small.height));
              active.push({box,match});
            }catch{review=true}
          }
          if(lost.length){losses+=lost.length;review=true}
          if(fixed.length+moving.length>MAX_BOXES)throw Error('TOO_MANY');
          lastScan=t;history.length=0;
        }
        if(keep||due){
          history.push({image,time:t});
          if(history.length>12)history.shift();
        }
        if(seen%10===0||due)progress(t/duration);
        seen++;lastTime=t;
      }finally{frame.close()}
    }
    const boxes=guarded([...fixed,...moving],profile,w,h);
    if(!boxes.length||!seen)throw Error('NO_UID');
    return {item:{file,w,h,duration,boxes},review,stats:{seen,scans,cuts,losses,rewound}};
  }finally{small.width=probe.width=sample.width=0;input.dispose()}
}

export async function automatic(file,scanner,options={}){
  const {profile='auto',signal=new AbortController().signal,progress=()=>{},mute=false}=options;
  check(signal);
  if(!isVideo(file))return still(file,scanner,profile,signal);
  const {item,review,stats}=await discover(file,scanner,{profile,signal,progress:p=>progress(p*.58)});
  check(signal);
  const output=await exportVideo(item,mute,signal,p=>progress(.58+.42*p));
  if(output.frames!==stats.seen)throw Error('FRAME_COUNT');
  return {...output,stats,review,masks:item.boxes.length};
}
