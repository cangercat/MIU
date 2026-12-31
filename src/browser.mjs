import {VERSION,redact,validate} from './core.mjs';
export {VERSION,redact};
export function createClient() {
  let worker,url,model,serial=0;
  const pending=new Map();
  function stop(message='SCANNER_CLOSED'){
    worker?.terminate(); worker=null;model=null;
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
        const current=worker;
        worker.onerror=worker.onmessageerror=()=>{if(worker===current)stop('OCR_FAILED')};
        worker.onmessage=({data})=>{
          if(worker!==current)return;
          const job=pending.get(data.id);
          if(!job)return;
          clearTimeout(job.timer); pending.delete(data.id);
          if(data.error)job.reject(new Error(data.error));
          else job.resolve(data.response);
        };
        if(typeof LOCAL_ASSETS!=='undefined'&&LOCAL_ASSETS){
          // Load once, on the first real OCR job. Fixed rectangles need no model.
          model=globalThis.readInput.asset('ocr');
        }
      }
      const id=++serial;
      const timer=setTimeout(()=>stop('SCAN_TIMEOUT'),60000);
      pending.set(id,{timer,resolve,reject});
      const transfer=options.transfer===true&&image.data.buffer instanceof ArrayBuffer?[image.data.buffer]:[];
      const send=weights=>{
        if(!pending.has(id))return;
        const message={id,image:{width:image.width,height:image.height,data:image.data},options:{scope:options.scope}};
        if(weights&&model){
          model=null;
          message.weights=weights;
          transfer.push(weights.wasm.buffer,weights.language.buffer);
        }
        worker.postMessage(message,transfer);
      };
      if(model)model.then(send).catch(()=>{if(pending.has(id))stop('OCR_FAILED')});
      else send();
    });
  }
  return {scan,close:()=>stop()};
}
