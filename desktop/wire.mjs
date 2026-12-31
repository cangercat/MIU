// One private child process per host. No socket, URL, clipboard or file arguments.
import {read,write} from 'node:fs';
import {promisify} from 'node:util';
const receive=promisify(read),send=promisify(write);
export const HEADER=16384, INPUT=32*1024*1024, PIXELS=24000000, OUTPUT=100*1024*1024;
export const HELLO=Buffer.from('MIU1\n');
const failure=code=>{throw Error(code)};
const validID=id=>Number.isSafeInteger(id)&&id>0;
const keys=new Set(['v','id','op','length','title','profile','mode','areas','format','width','height']);
const allowed=new Set(['OPTIONS','INVALID_BOX','BOXES_REQUIRED','TOO_MANY','FILE_SIZE','IMAGE_SIZE','UNSUPPORTED',
  'ANIMATED','NO_UID','REVIEW_REQUIRED','NO_FRAME','DECODE','WINDOW_REQUIRED','SOURCE_ENDED','CAPTURE_TIMEOUT',
  'WINDOW_UNAVAILABLE','AMBIGUOUS_WINDOW','WINDOW_DENIED','CANCELLED','BUSY','PIXEL_FORMAT','SCAN_TIMEOUT','OCR_FAILED',
  'STARTUP_TIMEOUT','PROCESSING_TIMEOUT']);
export function validateRequest(q){
  if(!q||q.v!==1||!validID(q.id)||Object.keys(q).some(k=>!keys.has(k)))failure('OPTIONS');
  if(q.op==='prepare'&&q.length===0&&Object.keys(q).length===4)return;
  if(!['mask','capture'].includes(q.op)||!Number.isSafeInteger(q.length)||q.length<0)failure('OPTIONS');
  if(q.mode!==undefined&&!['auto','fixed'].includes(q.mode))failure('OPTIONS');
  if(q.profile!==undefined&&!['auto','left','right','both'].includes(q.profile))failure('OPTIONS');
  if(q.areas!==undefined&&(!Array.isArray(q.areas)||q.areas.length>256))failure('INVALID_BOX');
  if(q.op==='capture'){
    if(q.length||q.format!==undefined||q.width!==undefined||q.height!==undefined||
       typeof q.title!=='string'||!q.title.trim()||q.title.length>256||/[\x00-\x1f\x7f]/.test(q.title))failure('OPTIONS');
  }else{
    if(q.title!==undefined)failure('OPTIONS');
    if(q.format==='rgba'||q.format==='bgra'){
      const {width:w,height:h}=q;
      if(![w,h].every(n=>Number.isInteger(n)&&n>0&&n<=10000)||w*h>PIXELS||q.length!==4*w*h)failure('IMAGE_SIZE');
    }else{
      if(q.format!==undefined&&q.format!=='encoded'||q.width!==undefined||q.height!==undefined)failure('PIXEL_FORMAT');
      if(!q.length||q.length>INPUT)failure('FILE_SIZE');
    }
  }
}
export function replyError(id,reason){
  const code=allowed.has(reason)?reason:'PROCESSING_FAILED';
  return {v:1,id:validID(id)?id:0,status:['NO_UID','REVIEW_REQUIRED'].includes(code)?'review':'error',code,length:0};
}
async function exact(length,eof=false){
  const data=Buffer.allocUnsafe(length);
  for(let p=0;p<length;){
    // Electron's GUI entry point on Windows can have an inert process.stdin.
    const {bytesRead}=await receive(0,data,p,Math.min(length-p,256*1024),null);
    if(!bytesRead){
      if(!p&&eof)return null;
      failure('TRUNCATED');
    }
    p+=bytesRead;
  }
  return data;
}
async function emit(bytes){
  for(let p=0;p<bytes.length;){
    const {bytesWritten}=await send(1,bytes,p,Math.min(bytes.length-p,256*1024),null);
    if(!bytesWritten)failure('DISCONNECTED');
    p+=bytesWritten;
  }
}
async function reply(meta,bytes){
  const header=Buffer.from(JSON.stringify(meta));
  if(header.length>65536)failure('HEADER');
  const prefix=Buffer.alloc(4);
  prefix.writeUInt32BE(header.length);
  await emit(Buffer.concat([prefix,header]));
  if(bytes?.length)await emit(bytes);
}
export async function serve(run){
  await emit(HELLO);
  while(true){
    const prefix=await exact(4,true);
    if(!prefix)return;
    const n=prefix.readUInt32BE();
    if(!n||n>HEADER)failure('HEADER');
    let q;
    try{
      q=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await exact(n)));
      validateRequest(q);
    }catch(e){
      // No resynchronisation on a malformed envelope.
      await reply(replyError(q?.id,e.message));return;
    }
    const input=await exact(q.length);
    let meta,bytes;
    try{
      const r=await run(q,input);
      if(q.op==='prepare'&&r.status==='ready'){
        await reply({v:1,id:q.id,status:'ready',length:0});
        continue;
      }
      if(!Buffer.isBuffer(r.bytes)||r.bytes.length<24||r.bytes.length>OUTPUT||
        r.bytes.readUInt32BE(0)!==0x89504e47||r.bytes.readUInt32BE(4)!==0x0d0a1a0a||
        r.bytes.readUInt32BE(16)!==r.width||r.bytes.readUInt32BE(20)!==r.height||
        r.masks<1||r.masks!==r.boxes?.length||r.review!==false||r.status!=='masked')failure('OUTPUT');
      bytes=r.bytes;
      meta={v:1,id:q.id,status:'masked',type:'image/png',length:bytes.length,
        width:r.width,height:r.height,masks:r.masks,mode:q.mode??'auto',boxes:r.boxes};
    }catch(e){meta=replyError(q.id,e.message)}
    await reply(meta,bytes);
  }
}
