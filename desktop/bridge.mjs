import {app,desktopCapturer,dialog,session,systemPreferences} from 'electron';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {processor} from './runner.mjs';
import {directInput,pixelProcessor} from './pixels.mjs';
import {timedRequest} from './startup.mjs';
import {serve,OUTPUT} from './wire.mjs';

const policy='miu';
async function resolveWindow(title){
  if(process.platform==='darwin'&&['denied','restricted'].includes(systemPreferences.getMediaAccessStatus('screen')))
    throw Error('WINDOW_DENIED');
  // Do not capture other windows' thumbnails or return a list of window titles.
  const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
  const matches=sources.filter(s=>s.id.startsWith('window:')&&s.name===title);
  if(!matches.length)throw Error('WINDOW_UNAVAILABLE');
  if(matches.length!==1)throw Error('AMBIGUOUS_WINDOW');
  return matches[0];
}
async function confirmWindow(source){
  const zh=app.getLocale().startsWith('zh');
  const {response}=await dialog.showMessageBox({
    type:'question',title:'MIU',defaultId:1,cancelId:1,
    message:zh?'允许接入的工具截取这个窗口？':'Let the connected app capture this window?',
    detail:source.name+'\n\n'+(zh?'本次连接中，工具可多次请求遮码图片。仅在你刚刚从可信工具发起截图时允许。':
      'The app can request masked images throughout this connection. Allow only if you just started a capture in an app you trust.'),
    buttons:zh?['允许本次连接','取消']:['Allow for this connection','Cancel']
  });
  return response===0;
}

export async function startBridge(root){
  const pixels=pixelProcessor(root);
  const run=processor(root,()=>{});
  const local=session.fromPartition(policy);
  const pageURL=pathToFileURL(join(root,'processor.html')).href;
  let approved=null,grant=null;
  local.setDisplayMediaRequestHandler(async(req,reply)=>{
    const allowed=grant;
    grant=null;
    try{
      if(allowed&&req.videoRequested&&!req.audioRequested&&req.frame&&req.frame===req.frame.top&&
         req.frame.url===pageURL){
        const current=await resolveWindow(allowed.name);
        if(current.id===allowed.id&&approved===allowed)return reply({video:current});
      }
    }catch{}
    reply({});
  });
  await serve(async(q,bytes)=>{
    if(q.op==='capture'){
      const target=await resolveWindow(q.title);
      if(!approved||approved.name!==target.name||approved.id!==target.id){
        approved=null;
        if(!await confirmWindow(target))throw Error('WINDOW_DENIED');
        approved={name:target.name,id:target.id};
      }
      grant=approved;
    }
    const api={op:q.op,profile:q.profile,mode:q.mode,areas:q.areas,
      format:q.format??'encoded',width:q.width,height:q.height};
    try{
      return await timedRequest(async(signal,ready)=>{
        if(directInput(api,bytes))return pixels.run(api,bytes,signal,ready);
        const r=await run({size:bytes.length,bytes,api},{},signal,ready);
        if(r.size>OUTPUT)throw Error('IMAGE_SIZE');
        const parts=[];
        let total=0;
        for await(const chunk of r.chunks){total+=chunk.length;parts.push(chunk)}
        if(total!==r.size)throw Error('OUTPUT');
        return {...r,bytes:Buffer.concat(parts,total)};
      });
    }finally{
      grant=null;
    }
  }).finally(pixels.close);
}
