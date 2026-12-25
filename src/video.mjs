import {Input,BlobSource,Output,StreamTarget,Conversion,WebMOutputFormat,Mp4OutputFormat,VideoSampleSink,ALL_FORMATS,QUALITY_HIGH} from 'mediabunny';
import {blobWriter} from './chunks.mjs';
import {frameBoxes,vp9Boxes,tracker,rect,at,place} from './motion.mjs';
import {canvas,paint} from './images.mjs';
export const isVideo=f=>/^video\//.test(f.type)||/\.(mov|webm|mp4|m4v)$/i.test(f.name);
const inputFor=file=>new Input({source:new BlobSource(file),formats:ALL_FORMATS});
export const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t)%60).padStart(2,'0')+'.'+String(Math.floor(t*10)%10);
export async function follow(item,index,signal,progress,start=0){
  const src=inputFor(item.file),trackBox=item.boxes[index],target=at(trackBox,start);
  const factor=Math.min(1,768/Math.max(item.w,item.h));
  const c=canvas(Math.round(item.w*factor),Math.round(item.h*factor));
  const g=c.getContext('2d',{willReadFrequently:true});
  const keys=place(trackBox,start,target).keys.filter(k=>k.time<=start);
  const initial=keys.length;
  let next=start,matcher,stopped=false,stoppedAt;
  try{
    const track=await src.getPrimaryVideoTrack();
    if(!track)throw Error('NO_VIDEO');
    const sink=new VideoSampleSink(track);
    for await(const frame of sink.samples(start)){
      try{
        if(signal.aborted)throw Error('CANCELLED');
        const t=Math.max(0,frame.timestamp);
        if(t+.0001<next)continue;
        next=t+.15;
        frame.draw(g,0,0,c.width,c.height);
        const image=g.getImageData(0,0,c.width,c.height);
        if(!matcher){
          const box=rect(target);
          for(const k in box)box[k]*=factor;
          matcher=tracker(image,box);
        }else{
          const loc=matcher(image);
          if(!loc){stopped=true;stoppedAt=t;break}
          keys.push({time:t,x:Math.max(0,Math.min(item.w-target.width,Math.round(loc.x/factor))),
            y:Math.max(0,Math.min(item.h-target.height,Math.round(loc.y/factor))),width:target.width,height:target.height});
        }
        progress((t-start)/Math.max(.001,item.duration-start));
      }finally{frame.close()}
    }
    if(keys.length===initial)throw Error('LOW_DETAIL');
    return {keys,stopped,stoppedAt};
  }finally{src.dispose();c.width=0}
}
export async function exportVideo(item,mute,signal,progress){
  const input=inputFor(item.file);
  let conversion,output,ext,writer,frames=0;
  const c=canvas(item.w,item.h),g=c.getContext('2d',{alpha:false});
  const cancel=()=>{conversion?.cancel().catch(()=>{})};
  try{
    const audio=await input.getPrimaryAudioTrack();
    if(!await input.getPrimaryVideoTrack())throw Error('NO_VIDEO');
    for(const type of (/\.webm$/i.test(item.file.name)?['webm','mp4']:['mp4','webm'])){
      const mp4=type==='mp4';
      writer=blobWriter();
      const target=new StreamTarget(new WritableStream({write:writer.write}),{chunked:true,chunkSize:2**21});
      output=new Output({target,format:mp4?new Mp4OutputFormat({fastStart:false}):new WebMOutputFormat()});
      try{
        conversion=await Conversion.init({
          input,output,tracks:'primary',tags:{},trim:{start:0},showWarnings:false,
          video:{forceTranscode:true,allowTransformationMetadata:false,
            codec:mp4?'avc':'vp9',quality:QUALITY_HIGH,
            processedWidth:item.w,processedHeight:item.h,
            process(frame){
              if(signal.aborted)throw Error('CANCELLED');
              frame.draw(g,0,0,item.w,item.h);
              const boxes=(mp4?frameBoxes:vp9Boxes)(item.boxes,Math.max(0,frame.timestamp),item.w,item.h);
              if(boxes.length)paint(g,boxes);
              frames++;
              return c;
            }},
          audio:mute?{discard:true}:{}
        });
        const discarded=conversion.discardedTracks;
        if(conversion.isValid&&!discarded.some(x=>x.track.type==='video'||(!mute&&audio&&x.track.type==='audio'))){
          ext=type;break;
        }
      }catch(e){if(signal.aborted)throw e}
    }
    if(!ext)throw Error('ENCODER');
    if(signal.aborted)throw Error('CANCELLED');
    signal.addEventListener('abort',cancel,{once:true});
    conversion.onProgress=(p)=>progress(p);
    await conversion.execute();
    if(!frames||signal.aborted)throw Error('NO_OUTPUT');
    const blob=writer.finish('video/'+ext);
    if(!blob.size)throw Error('NO_OUTPUT');
    return {blob,ext,frames};
  }finally{signal.removeEventListener('abort',cancel);input.dispose();c.width=0}
}
