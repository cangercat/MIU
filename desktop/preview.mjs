import {randomUUID,createHash} from 'node:crypto';
import {watch} from 'node:fs';
import {open,lstat,realpath} from 'node:fs/promises';
import {basename,dirname,extname,join} from 'node:path';

const digest=b=>createHash('sha256').update(b).digest('hex');
export const sourceRevision=s=>[s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs].join('.');
const revision=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join('.');
const png=Buffer.from([137,80,78,71,13,10,26,10]);

// This descriptor stays in the main process. Never retain source image bytes
// or accept a path, original or replacement image from the settings page.
export async function photoRecord(task,path,size,hash){
  if(size<33||size>96*1024*1024||dirname(path)!==join(task.dir,'MIU','Auto')||extname(path)!=='.png')return null;
  const info=await lstat(path,{bigint:true});
  if(!info.isFile()||info.nlink!==1n||info.size!==BigInt(size))return null;
  return {path,size,hash,stamp:revision(info),source:task.path,sourceStamp:task.rev};
}

async function verify(p){
  const actual=await lstat(p.path,{bigint:true});
  if(!actual.isFile()||actual.nlink!==1n||revision(actual)!==p.stamp||await realpath(p.path)!==p.path)throw Error('CHANGED');
  if(p.source){
    const src=await lstat(p.source);
    if(!src.isFile()||sourceRevision(src)!==p.sourceStamp||await realpath(p.source)!==p.source)throw Error('CHANGED');
  }
}
async function checkedPNG(p){
  await verify(p);
  const file=await open(p.path,'r');
  try{
    if(revision(await file.stat({bigint:true}))!==p.stamp)throw Error('CHANGED');
    const bytes=Buffer.alloc(p.size);
    for(let at=0;at<bytes.length;){
      const part=await file.read(bytes,at,bytes.length-at,at);
      if(!part.bytesRead)throw Error('CHANGED');
      at+=part.bytesRead;
    }
    if(!bytes.subarray(0,8).equals(png)||bytes.toString('ascii',12,16)!=='IHDR'||digest(bytes)!==p.hash)throw Error('CHANGED');
    const pixels=bytes.readUInt32BE(16)*bytes.readUInt32BE(20);
    if(!pixels||pixels>24000000)throw Error('SIZE');
    await verify(p);
    return bytes;
  }finally{await file.close()}
}

export class RecentPhoto{
  constructor(changed=()=>{}){this.changed=changed}
  set(photo){
    if(!photo&&!this.photo)return;
    this.cancel();
    this.photo=photo;
    this.id=photo?randomUUID():null;
    this.changed();
  }
  cancel(){
    this.watcher?.close();this.watcher=null;
    this.operation=null;this.ticket=null;
  }
  async show(id){
    if(!id||id!==this.id||!this.photo)return null;
    this.cancel();
    const photo=this.photo,op=this.operation={};
    try{
      const bytes=await checkedPNG(photo);
      if(op!==this.operation)return null;
      const expire=()=>{if(op===this.operation)this.set(null)};
      try{this.watcher=watch(photo.path,{persistent:false},expire);this.watcher.on('error',expire)}
      catch{/* Confirmation always rechecks revision and content, including on network shares. */}
      this.ticket=randomUUID();
      return {ticket:this.ticket,name:basename(photo.path),bytes};
    }catch{if(op===this.operation)this.set(null);return null}
  }
  async confirm(ticket,write){
    if(!ticket||ticket!==this.ticket||!this.photo)return false;
    const photo=this.photo,op=this.operation;
    this.ticket=null;
    try{
      const bytes=await checkedPNG(photo);
      if(op!==this.operation)return false;
      // Revalidate the window and write synchronously in one event-loop turn.
      return write(bytes)===true;
    }catch{if(op===this.operation)this.set(null);return false}
    finally{if(op===this.operation)this.cancel()}
  }
}

// Compare pixels, since the OS may re-encode a copied PNG. Confirmation never
// reads the clipboard. Only an active, opt-in observer can inspect later frames.
export function imageObserver(accept){
  let last,initial=true;
  function remember(image){
    const key=image?digest(image.toBitmap()):null;
    const changed=!initial&&key!==last;
    last=key;initial=false;
    return changed;
  }
  return {
    written:remember,
    observe(image){
      if(remember(image)&&image)accept(image.toPNG());
    }
  };
}
