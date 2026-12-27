const engine=MIU.createClient();
const shots=MIU.createScreenshotClient();
let output;
window.begin=async()=>{
  const {name,size,profile,mute,api}=await readInput.info();
  if(api){
    output=null;
    let source;
    try{
      let masked;
      if(api.op==='prepare'){await shots.prepare();return {status:'ready'}}
      if(api.op==='capture'){
        source=await MIU.selectWindow();
        masked=await shots.capture(source,api);
      }else{
        const data=new Uint8Array(size);
        for(let pos=0;pos<size;pos+=2097152)data.set(await readInput.chunk(pos),pos);
        masked=await shots.mask(api.format==='encoded'?data:{width:api.width,height:api.height,data,format:api.format},api);
      }
      const {blob,width,height,boxes,masks,status}=masked;
      output=blob;
      return {status,width,height,masks,boxes,size:blob.size,ext:'png',review:false};
    }catch(e){return {error:e.name==='NotAllowedError'?'WINDOW_DENIED':e.message}}
    finally{source?.close()}
  }
  let content=new Blob();
  for(let p=0;p<size;p+=2097152){
    const data=await readInput.chunk(p);
    content=new Blob([content,data]);
  }
  if(content.size!==size)throw Error('SHORT_READ');
  const file=new File([content],name);
  let last=0;
  try{
    const {blob,ext,review,stats,masks}=await MIU.automatic(file,engine,{profile,mute,
      progress:ratio=>{if(performance.now()-last>350){readInput.progress(ratio);last=performance.now()}}});
    output=blob;
    return {ext,size:blob.size,review,stats,masks};
  }catch(e){return {error:e.message}}
};
window.part=async start=>new Uint8Array(await output.slice(start,start+2097152).arrayBuffer());
window.release=()=>{output=null};
