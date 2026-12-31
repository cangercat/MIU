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
  const url=URL.createObjectURL(file.slice(0,file.size,type));
  const img=new Image();
  try{
    img.src=url;await img.decode();
    size(img.naturalWidth,img.naturalHeight);
    const c=makeCanvas(img.naturalWidth,img.naturalHeight);
    c.getContext('2d').drawImage(img,0,0);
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
