import {safeBoxes,size} from './core.mjs';
import {inspect,FILE_LIMIT} from './formats.mjs';
import {decodeSpecial} from './codec.mjs';

export function canvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function png(c) {
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('ENCODE_FAILED')),'image/png'));
}
export async function decode(file,makeCanvas=canvas){
  if(file.size>FILE_LIMIT)throw Error('FILE_SIZE');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const {type}=inspect(bytes);
  const decoded=await decodeSpecial(type,bytes,key=>typeof LOCAL_ASSETS!=='undefined'&&LOCAL_ASSETS
    ?globalThis.readInput.asset(key)
    :Uint8Array.from(atob(key==='jxl'?EMBED_JXL:EMBED_AVIF),v=>v.charCodeAt(0)));
  if(decoded){
    const c=makeCanvas(decoded.width,decoded.height);
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(decoded.data),decoded.width,decoded.height),0,0);
    return c;
  }
  const blob=file.slice(0,file.size,type);
  // JPEG has no transparency. Some WebKit versions can resolve Image.decode()
  // before the first draw of a newly selected JPEG produces opaque pixels.
  // Decode the blob directly, then check the draw before releasing the bitmap.
  if(type==='image/jpeg'&&typeof createImageBitmap==='function'){
    const bitmap=await createImageBitmap(blob).catch(()=>null);
    if(bitmap){
      try{
        size(bitmap.width,bitmap.height);
        const c=makeCanvas(bitmap.width,bitmap.height);
        const g=c.getContext('2d',{willReadFrequently:true});
        g.drawImage(bitmap,0,0);
        if(g.getImageData(0,0,1,1).data[3]===255)return c;
        c.width=0;
      }finally{bitmap.close()}
    }
  }
  const url=URL.createObjectURL(blob);
  const img=new Image();
  try{
    img.src=url;await img.decode();
    size(img.naturalWidth,img.naturalHeight);
    const c=makeCanvas(img.naturalWidth,img.naturalHeight);
    const g=c.getContext('2d');
    g.drawImage(img,0,0);
    if(type==='image/jpeg'&&g.getImageData(0,0,1,1).data[3]!==255)throw Error('DECODE');
    return c;
  }finally{URL.revokeObjectURL(url)}
}
export function paint(ctx,boxes){
  const {width,height}=ctx.canvas;
  ctx.fillStyle='#000';
  for(const b of safeBoxes(boxes,width,height)) ctx.fillRect(b.x,b.y,b.width,b.height);
}
export async function flatten(file,boxes) {
  const c=await decode(file);
  try{paint(c.getContext('2d'),boxes);return await png(c)}
  finally{c.width=c.height=0}
}
export function download(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),45000);
}
