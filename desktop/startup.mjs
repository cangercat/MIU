// A failed or cancelled load must never be mistaken for a warm page.
export async function loadProcessor(window,file,signal,discard){
  if(signal.aborted){discard();throw Error('CANCELLED')}
  signal.addEventListener('abort',discard,{once:true});
  try{
    await window.loadFile(file);
    if(signal.aborted)throw Error('CANCELLED');
  }catch(e){
    if(signal.aborted)throw Error('CANCELLED');
    discard();
    throw e;
  }finally{signal.removeEventListener('abort',discard)}
}

// A single private bridge serializes requests. Give the hidden renderer its
// own cold-start budget. Never charge a slow page load to an image operation.
export async function timedRequest(work,{startup=300_000,operation=70_000}={}){
  const controller=new AbortController();
  let timer,processing=false,expired;
  const limit=new Promise((_,reject)=>{expired=reject});
  function arm(ms,code){
    clearTimeout(timer);
    timer=setTimeout(()=>{
      const error=Error(code);
      expired(error);
      controller.abort(error);
    },ms);
  }
  function ready(){
    controller.signal.throwIfAborted();
    if(processing)return;
    processing=true;
    arm(operation,'PROCESSING_TIMEOUT');
  }
  arm(startup,'STARTUP_TIMEOUT');
  try{
    return await Promise.race([limit,work(controller.signal,ready)]);
  }finally{clearTimeout(timer)}
}
