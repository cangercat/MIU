import {VERSION,redact,validate} from './core.mjs';
export {VERSION,redact};
export function createClient() {
  let worker,url,serial=0;
  const pending=new Map();
  function stop(message='SCANNER_CLOSED'){
    worker?.terminate(); worker=null;
    if(url)URL.revokeObjectURL(url);url=null;
    for(const item of pending.values()){clearTimeout(item.timer);item.reject(new Error(message))}
    pending.clear();
  }
  function scan(image,options={}) {
    return new Promise((resolve,reject)=>{
      validate(image);
      if(!worker){
        url=URL.createObjectURL(new Blob([EMBED_WORKER],{type:'text/javascript'}));
        worker=new Worker(url);
        worker.onerror=()=>stop('OCR_FAILED');
        worker.onmessageerror=()=>stop('OCR_FAILED');
        worker.onmessage=({data})=>{
          const job=pending.get(data.id);
          if(!job)return;
          clearTimeout(job.timer); pending.delete(data.id);
          if(data.error)job.reject(new Error(data.error));
          else job.resolve(data.response);
        };
      }
      const id=++serial;
      const timer=setTimeout(()=>stop('SCAN_TIMEOUT'),60000);
      pending.set(id,{timer,resolve,reject});
      const transfer=options.transfer===true&&image.data.buffer instanceof ArrayBuffer?[image.data.buffer]:[];
      worker.postMessage({id,image:{width:image.width,height:image.height,data:image.data},options:{scope:options.scope}},transfer);
    });
  }
  return {scan,close:()=>stop()};
}
