import {BrowserWindow,ipcMain,session} from 'electron';
import {open,readFile} from 'node:fs/promises';
import {gunzip} from 'node:zlib';
import {promisify} from 'node:util';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadProcessor} from './startup.mjs';

export function localWindow(root,preload,options={},canDisplay=()=>false){
  const local=session.fromPartition('miu');
  // getDisplayMedia has a separate permission gate before Electron asks for
  // the actual source. All tray, editor, camera and audio requests stay off.
  const allowed=(wc,permission,details)=>permission==='display-capture'&&
    details?.isMainFrame!==false&&canDisplay(wc,details?.requestingUrl);
  local.setPermissionRequestHandler((wc,p,cb,d)=>cb(allowed(wc,p,d)));
  local.setPermissionCheckHandler((wc,p,_origin,d)=>allowed(wc,p,d));
  local.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_d,cb)=>cb({cancel:true}));
  const win=new BrowserWindow({show:false,...options,webPreferences:{
    sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false,session:local,
    ...(preload?{preload:join(root,preload)}:{})
  }});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  return win;
}
export function processor(root,progress){
  let worker,task,idle,heartbeat;
  const pageURL=pathToFileURL(join(root,'processor.html')).href;
  const canDisplay=(wc,url)=>Boolean(task?.api?.op==='capture'&&worker&&!worker.isDestroyed()&&
    wc===worker.webContents&&wc.mainFrame.url===pageURL&&(!url||url===pageURL));
  const close=()=>{if(worker&&!worker.isDestroyed())worker.destroy();worker=null};
  const touch=()=>{clearTimeout(heartbeat);heartbeat=setTimeout(close,180000)};
  const allowed=e=>worker&&!worker.isDestroyed()&&e.sender===worker.webContents&&e.senderFrame===worker.webContents.mainFrame&&task;
  // No renderer-supplied paths. These local assets are only available to the
  // active processor, never to the settings, editor or arbitrary web pages.
  ipcMain.handle('processor-asset',async(e,key)=>{
    if(!allowed(e))throw Error('DENIED');
    if(key==='ocr'){
      const [wasm,language]=await Promise.all([
        readFile(join(root,'ocr.wasm')),
        readFile(join(root,'eng.traineddata.gz')).then(promisify(gunzip))
      ]);
      return {wasm,language};
    }
    if(key==='avif'||key==='jxl')return readFile(join(root,key+'.wasm'));
    throw Error('DENIED');
  });
  ipcMain.handle('input-info',e=>{
    if(!allowed(e))throw Error('DENIED');
    const {name,size,profile,mute,api}=task;
    return {name,size,profile,mute,api};
  });
  ipcMain.handle('input-chunk',async(e,offset)=>{
    if(!allowed(e)||!Number.isSafeInteger(offset)||offset<0||offset>=task.size)throw Error('DENIED');
    const length=Math.min(2097152,task.size-offset);
    if(task.bytes)return task.bytes.subarray(offset,offset+length);
    const part=Buffer.alloc(length);
    if((await task.handle.read(part,0,length,offset)).bytesRead!==length)throw Error('SHORT_READ');
    return part;
  });
  ipcMain.on('input-progress',(e,p)=>{
    if(allowed(e)&&p>=0&&p<=1){touch();progress(p)}
  });
  return async(entry,{profile,mute},signal,ready)=>{
    clearTimeout(idle);
    if(signal.aborted)throw Error('CANCELLED');
    if(!worker||worker.isDestroyed()){
      const loading=worker=localWindow(root,'processor.cjs',{},canDisplay);
      const discard=()=>{if(worker===loading)close()};
      await loadProcessor(loading,join(root,'processor.html'),signal,discard);
    }
    if(signal.aborted)throw Error('CANCELLED');
    ready?.();
    const page=worker.webContents;
    const handle=entry.path?await open(entry.path,'r'):null;
    task={...entry,profile,mute,handle};
    try{
      if(handle){
        const st=await handle.stat();
        if(!st.isFile()||[st.dev,st.ino,st.size,st.mtimeMs,st.ctimeMs].join('.')!==entry.rev)throw Error('CHANGED');
      }
      signal.addEventListener('abort',close,{once:true});touch();
      const r=await page.executeJavaScript('window.begin()',entry.api?.op==='capture');
      if(r.error)throw Error(r.error);
      if(entry.api?.op==='prepare'&&r.status==='ready')return r;
      if(!Number.isSafeInteger(r.size)||r.size<1)throw Error('OUTPUT');
      async function* parts(){
        const discard=()=>{if(!page.isDestroyed()&&worker?.webContents===page)close()};
        signal.addEventListener('abort',discard,{once:true});
        try{
          for(let i=0;i<r.size;i+=2097152){
            if(signal.aborted)throw Error('CANCELLED');
            yield Buffer.from(await page.executeJavaScript('window.part('+i+')'));
          }
        }finally{
          try{
            if(!page.isDestroyed())await page.executeJavaScript('window.release()').catch(()=>{});
          }finally{signal.removeEventListener('abort',discard)}
        }
      }
      return {...r,chunks:parts()};
    }finally{
      signal.removeEventListener('abort',close);
      clearTimeout(heartbeat);task=null;await handle?.close();
      idle=setTimeout(close,90000);
    }
  };
}
