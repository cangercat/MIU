import {mkdtempSync,writeSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const {GITHUB_ACTIONS,RUNNER_ENVIRONMENT,RUNNER_ARCH,RUNNER_OS,MIU_TEST_WINDOW:title}=process.env;
if(process.platform!=='win32'||process.arch!=='x64'||GITHUB_ACTIONS!=='true'||
   RUNNER_ENVIRONMENT!=='github-hosted'||RUNNER_ARCH!=='X64'||RUNNER_OS!=='Windows'||
   !process.versions.electron||!/^MIU-fixture-[\da-f-]{36}$/.test(title))
  throw Error('This fixture requires the GitHub-hosted Windows x64 capture test');

const {app,BrowserWindow,desktopCapturer,session,dialog}=await import('electron');
app.setPath('userData',mkdtempSync(join(tmpdir(),'miu-capture-')));
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.disableHardwareAcceleration();
let lookups=0,prompts=0,grants=0,installed=false;
function stop(reason){
  writeSync(2,'MIU window fixture: '+reason+' (queries '+lookups+', prompts '+prompts+', grants '+grants+')\n');
  app.exit(1);
  throw Error('Window fixture stopped');
}
async function exercise(){
  const win=new BrowserWindow({title,width:640,height:400,useContentSize:true,frame:false,
    show:false,resizable:false,alwaysOnTop:true,backgroundColor:'#2478cc',
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  const html='<!doctype html><title>'+title+'</title>'+
    '<style>body{background:linear-gradient(to right,#2478cc 50%,#efac40 50%);margin:0;height:100vh}'+
    'b{position:fixed;top:184px;left:246px;background:white;color:#111;font:18px Arial;padding:6px}</style>'+
    '<b>UID 000000000</b>';
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
  win.setTitle(title);win.show();
  await win.webContents.executeJavaScript('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  const hwnd=win.getNativeWindowHandle().readBigUInt64LE(0);
  const owned=s=>{
    const id=/^window:(\d+):[01]$/.exec(s?.id);
    return id&&BigInt(id[1])===hwnd&&s.name===title&&!win.isDestroyed()&&win.isVisible()&&
      win.getTitle()===title&&win.getNativeWindowHandle().readBigUInt64LE(0)===hwnd;
  };
  // Only inspect names and IDs. Do not fetch thumbnails, icons or displays.
  const list=desktopCapturer.getSources.bind(desktopCapturer);
  const opts={types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false};
  const matching=async options=>(await list(options)).filter(s=>s.name===title);
  let pinned;
  for(let i=0;i<30&&!pinned;i++){
    const hits=await matching(opts);
    if(hits.length>1||hits.some(s=>!owned(s)))stop('unexpected window identity');
    if(hits.length)pinned=hits[0].id;
    else await delay(200);
  }
  if(!pinned)stop('no visible fixture window on this runner desktop');
  let current;
  const exact=s=>owned(s)&&s.id===pinned;
  const restrictedSources=async options=>{
    if(options?.types?.length!==1||options.types[0]!=='window'||options.thumbnailSize?.width!==0||
        options.thumbnailSize.height!==0||options.fetchWindowIcons!==false)stop('non-window or thumbnail query');
    const hits=await matching(options);
    if(hits.length!==1||!exact(hits[0]))stop('fixture identity changed');
    current=hits[0];lookups++;
    // Exercise the real uniqueness check without opening another window.
    return lookups===2?[current,current]:[current];
  };
  const consent=async options=>{
    if(!installed||!exact(current)||!options.detail?.startsWith(title+'\n\n')||
       options.cancelId!==1||options.defaultId!==1||lookups!==3+prompts||prompts>=2)stop('unexpected consent request');
    prompts++;
    return {response:prompts===1?1:0};
  };
  const local=session.fromPartition('miu'),install=local.setDisplayMediaRequestHandler.bind(local);
  const restrictedHandler=handler=>{
    if(installed||typeof handler!=='function')stop('unexpected handler installation');
    installed=true;
    install((req,reply)=>handler(req,streams=>{
      if(prompts!==2||!req.videoRequested||req.audioRequested||streams?.audio||
         streams?.video!==current||!exact(current)||grants>=2)stop('rejected non-fixture or unauthorized media grant');
      grants++;
      reply(streams);
    }));
  };
  desktopCapturer.getSources=restrictedSources;
  dialog.showMessageBox=consent;
  Object.defineProperty(local,'setDisplayMediaRequestHandler',{value:restrictedHandler});
  if(desktopCapturer.getSources!==restrictedSources||dialog.showMessageBox!==consent||
     session.fromPartition('miu').setDisplayMediaRequestHandler!==restrictedHandler)stop('failed to install capture guards');
  const {startBridge}=await import('../dist/desktop/bridge.mjs');
  await startBridge(resolve('dist/desktop'));
  if(!installed||lookups!==7||prompts!==2||grants!==2)stop('unexpected approval or source checks');
  app.exit(0);
}
app.whenReady().then(exercise).catch(error=>stop('startup or bridge error ('+error.name+')'));
