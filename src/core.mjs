export const VERSION = '0.3.0';
export const MAX_PIXELS = 24000000;
export const MAX_SIDE = 10000;
export const MAX_BOXES = 256;

export function size(width,height) {
  if (![width,height].every(n=>Number.isInteger(n) && n>0 && n<=MAX_SIDE)
      || width*height>MAX_PIXELS) throw new RangeError('IMAGE_SIZE');
}
export function validate(image) {
  size(image.width,image.height);
  if (!(image.data instanceof Uint8ClampedArray || image.data instanceof Uint8Array)
      || image.data.length!==image.width*image.height*4) throw new TypeError('RGBA_REQUIRED');
}
// Input coordinates are measured in original, orientation-corrected pixels.
// Outward rounding covers partial pixels at the edge of a rectangle.
export function clip(b,w,h) {
  const {x,y,width,height}=b;
  if (![x,y,width,height].every(Number.isFinite) || width<=0 || height<=0) throw new RangeError('INVALID_BOX');
  const l=Math.max(0,Math.floor(x)), t=Math.max(0,Math.floor(y));
  const r=Math.min(w,Math.ceil(x+width)), bottom=Math.min(h,Math.ceil(y+height));
  if (r<=l || bottom<=t) throw new RangeError('OUTSIDE_IMAGE');
  return {x:l,y:t,width:r-l,height:bottom-t};
}
export function corner(w,h) {
  const width=Math.min(w,Math.max(1,Math.ceil(Math.min(w*.46,Math.max(.19*w,.31*h))))),height=Math.max(1,Math.ceil(h*.078));
  return {x:w-width,y:h-height,width,height,kind:'corner'};
}
export function safeBoxes(boxes,w,h) {
  if (!Array.isArray(boxes)||!boxes.length||boxes.length>MAX_BOXES) throw new RangeError('BOXES_REQUIRED');
  return boxes.map(b=>clip(b,w,h));
}
export function redact(image,boxes) {
  validate(image);
  const {width,height}=image, safe=safeBoxes(boxes,width,height);
  const data=new Uint8ClampedArray(image.data);
  for(const b of safe) {
    for(let y=b.y;y<b.y+b.height;y++){
      const start=(width*y+b.x)*4,end=start+b.width*4;
      data.fill(0,start,end);
      for(let n=start+3;n<end;n+=4)data[n]=255;
    }
  }
  return {data,width,height};
}
export function union(a,b) {
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
  return {x,y,width:Math.max(a.x+a.width,b.x+b.width)-x,height:Math.max(a.y+a.height,b.y+b.height)-y};
}
export function mergeDetections(list) {
  const out=[];
  for(const a of list) {
    const m=out.find(b=>{
      const ix=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
      const iy=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
      return ix>0&&iy>0&&ix*iy>.5*Math.min(a.width*a.height,b.width*b.height);
    });
    if(!m)out.push({...a});
    else {
      Object.assign(m,union(a,m));
      if(a.kind==='uid')m.kind='uid';
    }
  }
  return out;
}
// Tesseract tokens stay inside the scanner. Never include recognized text in results.
export function candidates(tsv,region,scale,w,h) {
  const lines=new Map(),hits=[];
  for (const row of tsv.split('\n')) {
    const c=row.split('\t');
    if(c[0]!=='5'||!c[11]?.trim())continue;
    const key=c.slice(1,5).join(':');
    if(!lines.has(key)) lines.set(key,[]);
    lines.get(key).push({x:+c[6],y:+c[7],width:+c[8],height:+c[9],text:c[11].trim()});
  }
  for(const words of lines.values()){
    words.sort((a,b)=>a.x-b.x);
    for(let i=0;i<words.length;i++){
      const word=words[i];
      let bounds=word, raw='', consumed=i, label=false, digits=0;
      for(let j=i;j<Math.min(i+8,words.length);j++) {
        const t=words[j],gap=t.x-bounds.x-bounds.width;
        if(j>i && gap>Math.max(t.height,bounds.height)*(label?2.8:1.15))break;
        const trial=(raw+t.text).toUpperCase().replace(/[\s:,.，：#\-_|·()[\]{}]/g,'');
        const id=trial.match(/^U[I1L]D/);
        const rest=id?trial.slice(3):trial;
        if(!id&&/^U[I1L]?$/.test(trial)){raw=trial;bounds=union(bounds,t);continue}
        if(!/^[0-9OILSBZ]*$/.test(rest) || rest.length>16)break;
        if(!id && !/\d/.test(rest))break;
        if (!id && j>i && !/\d/.test(t.text))break;
        label=!!id; digits=(rest.match(/\d/g)||[]).length;
        raw=trial; bounds=union(bounds,t); consumed=j;
      }
      if(!label && (digits<7||raw.length<8))continue;
      if(bounds.height<4 || bounds.width<2) continue;
      const bh=bounds.height/scale, pad=Math.max(3,bh*.38);
      const span=label && digits<7 ? Math.max(bounds.width/scale,bh*11.5) : bounds.width/scale;
      const left=region.x+bounds.x/scale,top=region.y+bounds.y/scale;
      hits.push({...clip({x:left-pad,y:top-pad,width:span+2*pad,height:bh+2*pad},w,h),
        kind:label&&digits>=7?'uid':label?'partial':'number'});
      i=consumed;
    }
  }
  return hits;
}

export function normalizeFilename(index) {
  return 'redacted-'+String(index).padStart(3,'0')+'.png';
}
