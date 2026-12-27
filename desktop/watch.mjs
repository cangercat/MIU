import {readdir,lstat,open,mkdir,realpath,rename,link,unlink,readFile,writeFile} from 'node:fs/promises';
import {watch} from 'node:fs';
import {join,resolve,extname,basename} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {photoRecord,sourceRevision as version} from './preview.mjs';

const allowed=/\.(png|jpe?g|webp|bmp|avif|jxl|mp4|m4v|mov|webm)$/i;
const movie=/\.(mp4|m4v|mov|webm)$/i;
const digest=s=>createHash('sha256').update(s).digest('hex');
const unchanged=async entry=>{
  const stat=await lstat(entry.path);
  return stat.isFile()&&version(stat)===entry.rev;
};
export async function directory(path){
  const dir=resolve(path);
  const info=await lstat(dir);
  if(!info.isDirectory()||info.isSymbolicLink())throw Error('FOLDER');
  return realpath(dir);
}
export async function saveJSON(path,data){
  const temp=path+'.'+randomUUID()+'.tmp';
  await writeFile(temp,JSON.stringify(data),{flag:'wx',mode:0o600});
  await rename(temp,path);
}
export async function loadJSON(path,fallback){
  try{return JSON.parse(await readFile(path,'utf8'))}
  catch(e){if(e.code==='ENOENT')return fallback;throw e}
}

export async function writeCopy(task,result,valid,remember){
  const ext=result.ext;
  if(!['png','webm','mp4'].includes(ext))throw Error('FORMAT');
  const parent=await directory(task.dir);
  if(parent!==task.dir)throw Error('FOLDER_CHANGED');
  const folder=join(parent,'MIU');
  await mkdir(folder,{recursive:true});
  if(await directory(folder)!==folder)throw Error('OUTPUT_LINK');
  const dest=join(folder,result.review?'Review':'Auto');
  await mkdir(dest,{recursive:true});
  if(await directory(dest)!==dest)throw Error('OUTPUT_LINK');
  const temp=join(dest,'.'+randomUUID()+'.part');
  const handle=await open(temp,'wx',0o600);
  let length=0,published;
  const hash=remember&&ext==='png'&&!movie.test(task.name)&&result.review===false&&
    Number.isSafeInteger(result.masks)&&result.masks>0?createHash('sha256'):null;
  try{
    try{
      for await(const chunk of result.chunks){
        if(!valid())throw Error('CANCELLED');
        if(!chunk.length||chunk.length>4*1024*1024)throw Error('CHUNK');
        hash?.update(chunk);
        await handle.writeFile(chunk);length+=chunk.length;
      }
      if(!length||length!==result.size)throw Error('SHORT_WRITE');
      await handle.sync();
    }finally{await handle.close()}
    const base=basename(task.name,extname(task.name)).slice(0,52);
    const name=base+'-MIU-'+digest(task.key+task.rev).slice(0,12)+'.'+ext;
    if(task.path&&!await unchanged(task))throw Error('CHANGED');
    if(!valid())throw Error('CANCELLED');
    const path=join(dest,name);
    const existing=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;return null});
    if(existing)throw Error('EXISTS');
    // Publish only a complete file. Never replace another file or follow an
    // existing destination symlink, including when resuming after a crash.
    try{await link(temp,path);published=path}
    catch(e){
      if(e.code==='EEXIST')throw Error('EXISTS');
      if(!['EPERM','ENOTSUP','EXDEV','EOPNOTSUPP','EINVAL'].includes(e.code))throw e;
      published=join(dest,base+'-MIU-'+randomUUID()+'.'+ext);
      await rename(temp,published);
    }
  }finally{await unlink(temp).catch(()=>{})}
  if(hash&&valid()){
    const record=await photoRecord(task,published,length,hash.digest('hex')).catch(()=>null);
    if(record&&valid())remember(record);
  }
  return dest;
}

export class Inbox{
  constructor({history,run,notify=()=>{},preview,delay=1800,recheck=60000}){
    this.preview=preview;
    this.history=history;this.run=run;this.notify=notify;this.delay=delay;this.recheck=recheck;
    this.watchers=new Map();this.pending=new Map();this.done={};this.epoch=0;
    this.options={folders:[],enabled:false};this.scans=Promise.resolve();
  }
  async init(){this.done=await loadJSON(this.history,{})}
  async configure(options){
    this.stop();
    this.options={...options,folders:[...new Set(options.folders)]};
    if(!options.enabled)return;
    const epoch=this.epoch;
    const wake=()=>{if(!this.wake)this.wake=setTimeout(()=>{this.wake=null;this.scan()},300)};
    this.wakeup=wake;
    this.timer=setInterval(()=>this.scan(),this.recheck);
    await this.scan();
    if(this.epoch===epoch)this.pump();
  }
  stop(){
    this.preview?.set(null);
    this.epoch++;this.options.enabled=false;this.controller?.abort();
    clearTimeout(this.wake);clearTimeout(this.next);clearInterval(this.timer);this.wake=null;
    for(const watcher of this.watchers.values())watcher.close();
    this.watchers.clear();this.pending.clear();
  }
  scan(){
    const epoch=this.epoch;
    this.scans=this.scans.then(async()=>{
      if(!this.options.enabled||epoch!==this.epoch)return;
      const active=new Set();
      for(const root of this.options.folders){
        try{
          if(await directory(root.dir)!==root.dir)throw Error('FOLDER_CHANGED');
          if(epoch!==this.epoch)return;
          if(!this.watchers.has(root.dir)){
            try{
              const w=watch(root.dir,this.wakeup);
              w.on('error',()=>{w.close();this.watchers.delete(root.dir)});
              this.watchers.set(root.dir,w);
            }catch{/* Periodic scan also covers shares without change events. */}
          }
          for(const entry of await readdir(root.dir,{withFileTypes:true})){
            const name=entry.name;
            if(!entry.isFile()||name.startsWith('.')||!allowed.test(name))continue;
            const path=join(root.dir,name);
            const st=await lstat(path).catch(()=>null);
            if(epoch!==this.epoch)return;
            if(!st?.isFile()||!st.size||Math.max(st.mtimeMs,st.birthtimeMs,st.ctimeMs)<root.since)continue;
            const key=digest(path),rev=version(st);
            active.add(key);
            if(this.done[key]===rev||this.pending.get(key)?.rev===rev||this.current?.key===key&&this.current.rev===rev)continue;
            this.preview?.set(null);
            this.pending.set(key,{dir:root.dir,name,path,size:st.size,rev,key,
              ready:Date.now()+this.delay*(movie.test(name)?2:1)});
          }
        }catch{if(epoch===this.epoch){this.preview?.set(null);this.notify({state:'offline',name:basename(root.dir)})}}
      }
      if(epoch!==this.epoch)return;
      if(this.preview?.photo?.source&&!active.has(digest(this.preview.photo.source)))this.preview.set(null);
      for(const [k,e] of this.pending)if(e.path&&!active.has(k))this.pending.delete(k);
      this.pump();
    }).catch(()=>{if(epoch===this.epoch){this.preview?.set(null);this.notify({state:'offline'})}});
    return this.scans;
  }
  clipboard(bytes){
    if(this.options.enabled&&this.options.clipboard&&this.options.folders.length){
      this.preview?.set(null);
      this.pending.set('clipboard',{key:'clipboard',name:'Clipboard.png',ready:0,dir:this.options.folders[0].dir,
        bytes,rev:randomUUID(),size:bytes.length});
      this.pump();
    }
  }
  async pump(){
    if(this.running||!this.options.enabled)return;
    this.running=true;
    try{
      while(this.options.enabled&&this.pending.size){
        const entry=[...this.pending.values()].sort((a,b)=>a.ready-b.ready)[0];
        if(Date.now()<entry.ready){
          clearTimeout(this.next);
          this.next=setTimeout(()=>this.pump(),Math.max(5,entry.ready-Date.now()));break;
        }
        this.pending.delete(entry.key);this.current=entry;
        const epoch=this.epoch,valid=()=>this.epoch===epoch;
        this.controller=new AbortController();
        const report=state=>this.notify({state,name:entry.name,queued:this.pending.size});
        let state,photo;
        try{
          if(entry.path&&!await unchanged(entry)){this.wakeup();continue}
          if(!valid())continue;
          if(entry.size>(movie.test(entry.name)?250:32)*1024*1024)throw Error('LIMIT');
          this.preview?.set(null);report('working');
          const result=await this.run(entry,this.options,this.controller.signal);
          const eligible=this.preview&&this.options.mode==='auto'&&result.review===false;
          result.review||=this.options.mode==='review';
          await writeCopy(entry,result,valid,eligible?(p=>{photo=p}):undefined);
          state=result.review?'review':'saved';
        }catch(e){
          if(!valid())continue;
          if(e.message==='CHANGED'){this.wakeup();continue}
          if(!['NO_UID','LIMIT','EXISTS','TOO_MANY'].includes(e.message)&&!entry.retried&&entry.path){
            if(!this.pending.has(entry.key))this.pending.set(entry.key,{...entry,ready:Date.now()+this.delay*4,retried:true});
            continue;
          }
          state=e.message==='NO_UID'?'miss':e.message==='LIMIT'?'limit':e.message==='EXISTS'?'exists':'error';
        }finally{this.current=null;this.controller=null}
        if(!valid())continue;
        if(entry.path){
          this.done[entry.key]=entry.rev;
          try{await saveJSON(this.history,this.done)}catch{state='error'}
        }
        if(!valid())continue;
        report(state);
        if(valid()&&state==='saved'&&photo&&!this.pending.size)this.preview.set(photo);
      }
    }finally{this.running=false}
  }
}
