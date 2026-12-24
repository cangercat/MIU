const engine=MIU.createClient();
let output;
window.begin=async()=>{
  const {name,size,profile,mute}=await readInput.info();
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
