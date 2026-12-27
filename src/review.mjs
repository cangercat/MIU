import {lineFinder,hudBands} from './locate.mjs';
import {clip} from './core.mjs';

// In the interactive editor only, re-read the two small corners from the
// displayed canvas if the worker produced no masks. Never approve a file here.
const find = lineFinder();
export function reviewCorners(canvas,quick=false){
  const {width:w,height:h}=canvas;
  if(w<400||h<240)return [];
  const ctx=canvas.getContext('2d');
  const width=Math.ceil(w*.27),height=Math.ceil(h*.22),top=h-height;
  const boxes=[];
  for(const x of quick?[w-width]:[0,w-width]){
    const crop=ctx.getImageData(x,top,width,height);
    const row=find(crop).find(r=>!r.dark&&r.num>=9&&r.uniform>=7&&
      r.y+top>=.915*h&&r.width>=r.height*5&&r.width<=r.height*16);
    if(!row)continue;
    const pad=Math.ceil(.7*row.height);
    boxes.push({...clip({x:x+row.x-pad,y:top+row.y-pad,
      width:row.width+2*pad,height:row.height+2*pad},w,h),kind:'partial'});
  }
  if(boxes.length)return boxes;
  // A fresh, full-width strip avoids another full canvas allocation and
  // catches faint or joined glyphs missed by connected components.
  const offset=Math.floor(h*.92);
  const {data}=ctx.getImageData(0,offset,w,h-offset);
  const pad=Math.ceil(.01*h);
  return hudBands({width:w,height:h,data},offset)
    .filter(b=>!quick||b.x>=w/2)
    .map(b=>({...clip({x:b.x-pad,y:b.y-pad,width:b.width+2*pad,height:b.height+2*pad},w,h),kind:'partial'}));
}
