import {clip} from './core.mjs';
export const rect=({x,y,width,height})=>({x,y,width,height});
export function place(track,time,box){
  const keys=(track.keys||[{time:0,...rect(track)}]).filter(k=>Math.abs(k.time-time)>.008);
  const same=track.keys?.find(k=>Math.abs(k.time-time)<=.008);
  const cut=same?.cut||track.stopped&&Math.abs(track.stoppedAt-time)<=.008;
  keys.push({time,...rect(box),...(cut?{cut:true}:{})});
  keys.sort((a,b)=>a.time-b.time);
  return {...track,...rect(keys[0]),keys};
}
export function at(track,time){
  const k=track.keys;
  if(!k?.length)return rect(track);
  let left=0,right=k.length-1;
  if(time>=k[right].time)return rect(k[right]);
  if(time<=k[0].time)return rect(k[0]);
  while(left+1<right){
    const m=(left+right)>>1;
    if(k[m].time<=time)left=m;else right=m;
  }
  const a=k[left],b=k[right],p=(time-a.time)/(b.time-a.time);
  if(b.cut)return rect(time+1e-6<b.time?a:b);
  const result={};
  for(const name of ['x','y','width','height'])result[name]=a[name]+(b[name]-a[name])*p;
  return result;
}
export function frameBoxes(tracks,time,width,height,pad=3){
  return tracks.filter(track=>track.startAt==null||time>=track.startAt).map(track=>{
    const b=at(track,time);
    return clip({x:b.x-pad,y:b.y-pad,width:b.width+2*pad,height:b.height+2*pad},width,height);
  });
}
// Keep a black guard band around the target after lossy VP9 block filtering.
// Round outward only. Edge blocks may be partial when the dimensions are odd.
export function vp9Boxes(tracks,time,width,height){
  return frameBoxes(tracks,time,width,height,8).map(b=>{
    const x=Math.floor(b.x/8)*8,y=Math.floor(b.y/8)*8;
    const right=Math.min(width,Math.ceil((b.x+b.width)/8)*8);
    const bottom=Math.min(height,Math.ceil((b.y+b.height)/8)*8);
    return {x,y,width:right-x,height:bottom-y};
  });
}
// Fixed-size luminance template with a two-stage local search. The reference
// never changes, so a bad frame cannot train the tracker on a different object.
export function tracker(frame,region){
  const {width:w,height:h}=frame;
  const b=clip(region,w,h);
  const strideX=Math.max(1,Math.floor(b.width/34)), strideY=Math.max(1,Math.floor(b.height/15));
  const offsets=[],values=[];
  const lum=(p,i)=>(p[i]+2*p[i+1]+p[i+2])>>2;
  for(let y=0;y<b.height;y+=strideY)for(let x=0;x<b.width;x+=strideX){
    const offset=4*(y*w+x);
    offsets.push(offset);values.push(lum(frame.data,4*(b.y*w+b.x)+offset));
  }
  const mean=values.reduce((a,v)=>a+v,0)/values.length;
  const contrast=Math.sqrt(values.reduce((a,v)=>a+(v-mean)**2,0)/values.length);
  if(contrast<12||values.length<30)throw Error('LOW_DETAIL');
  let prev={x:b.x,y:b.y};
  return next=>{
    const x0=prev.x,y0=prev.y,limit=Math.min(38,contrast*.86);
    let best=limit*offsets.length,target=null;
    function tryAt(x,y){
      if(x<0||x+b.width>w||y<0||y+b.height>h)return;
      const base=4*(y*w+x);
      let cost=(Math.abs(x-x0)+Math.abs(y-y0))*.08*offsets.length;
      for(let j=0;j<offsets.length;j++){
        cost+=Math.abs(lum(next.data,base+offsets[j])-values[j]);
        if(cost>=best)return;
      }
      best=cost;target={x,y};
    }
    tryAt(x0,y0);
    if(best>2*offsets.length){
      for(let dy=-20;dy<=20;dy+=2)for(let dx=-36;dx<=36;dx+=2)tryAt(x0+dx,y0+dy);
      const center=target??prev;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)tryAt(center.x+dx,center.y+dy);
    }
    if(!target)return null;
    prev=target;
    return {...b,...target};
  };
}
