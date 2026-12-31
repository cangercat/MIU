import {Worker} from 'node:worker_threads';
import {join} from 'node:path';

// The general browser decoder owns orientation, animation and colour management.
// Only ordinary RGB/RGBA screenshots may use the in-memory PNG path.
export function directInput(api,bytes){
  if(api.op==='prepare')return true;
  if(api.op!=='mask')return false;
  if(api.format==='rgba'||api.format==='bgra')return true;
  if(bytes.length<45||bytes.readUInt32BE(0)!==0x89504e47||bytes.readUInt32BE(4)!==0x0d0a1a0a||
     bytes.readUInt32BE(8)!==13||bytes.toString('latin1',12,16)!=='IHDR'||
     bytes[24]!==8||![2,6].includes(bytes[25])||bytes[26]||bytes[27]||bytes[28])return false;
  let data=false;
  for(let pos=33,n=0;pos+12<=bytes.length&&n<4096;n++){
    const len=bytes.readUInt32BE(pos),key=bytes.toString('latin1',pos+4,pos+8);
    pos+=len+12;
    if(pos>bytes.length)return false;
    if(key==='IDAT')data=true;
    else if(key==='IEND')return data&&len===0&&pos===bytes.length;
    else if(!['sRGB','pHYs','tEXt','tIME'].includes(key))return false;
  }
  return false;
}

// One bounded worker per serial stdio connection. Never create a browser for
// already captured pixels. Reclaim the model after the same 90 s idle period.
export function pixelProcessor(root){
  let worker,idle,busy=false;
  function close(){
    clearTimeout(idle);
    const old=worker;worker=undefined;
    if(old)void old.terminate();
  }
  function run(api,bytes,signal,ready){
    if(signal.aborted)throw Error('CANCELLED');
    if(busy)throw Error('BUSY');
    clearTimeout(idle);
    const cold=!worker;
    const w=worker??=new Worker(join(root,'pixels.cjs'),{execArgv:[]});
    busy=true;
    return new Promise((resolve,reject)=>{
      let timer,done=false;
      const finish=(err,result,discard=false)=>{
        if(done)return;
        done=true;busy=false;
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
        w.off('message',message);w.off('error',failed);w.off('exit',failed);
        if(discard)close();
        else idle=setTimeout(close,90000).unref();
        if(err)reject(err);else resolve(result);
      };
      const failed=()=>finish(Error('OCR_FAILED'),null,true);
      const cancel=()=>finish(Error('CANCELLED'),null,true);
      function message(r){
        if(r.phase==='loaded'){ready();return}
        if(r.phase==='scan'){timer=setTimeout(()=>finish(Error('SCAN_TIMEOUT'),null,true),60000);return}
        if(r.phase==='scanned'){clearTimeout(timer);return}
        if(r.error){finish(Error(r.error),null,r.error==='OCR_FAILED');return}
        if(r.bytes)r.bytes=Buffer.from(r.bytes.buffer,r.bytes.byteOffset,r.bytes.byteLength);
        finish(null,r);
      }
      w.on('message',message);w.once('error',failed);w.once('exit',failed);
      signal.addEventListener('abort',cancel,{once:true});
      if(!cold)ready();
      try{
        const transfer=bytes.length&&bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?[bytes.buffer]:[];
        w.postMessage({api,bytes},transfer);
      }catch{failed()}
    });
  }
  return {run,close};
}
