import {mkdtempSync,writeSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const {GITHUB_ACTIONS,RUNNER_ENVIRONMENT,RUNNER_ARCH,RUNNER_OS,MIU_TEST_WINDOW:title}=process.env;
const owner=process.env.MIU_FIXTURE_OWNER;
if(process.platform!=='win32'||process.arch!=='x64'||GITHUB_ACTIONS!=='true'||
   RUNNER_ENVIRONMENT!=='github-hosted'||RUNNER_ARCH!=='X64'||RUNNER_OS!=='Windows'||
   !process.versions.electron||!/^MIU-fixture-[\da-f-]{36}$/.test(title)||
   (owner!==undefined&&owner!==String(process.ppid)))
  throw Error('This fixture requires the GitHub-hosted Windows x64 capture test');

const {app,BrowserWindow,desktopCapturer,session,dialog}=await import('electron');
app.setPath('userData',mkdtempSync(join(tmpdir(),'miu-capture-')));
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.disableHardwareAcceleration();
let lookups=0,prompts=0,grants=0,installed=false;
let target,hwnd,lastHeartbeat=0,scans=0,maxWindows=0,handleMatches=0,titleMatches=0;
function releaseTarget(){
  const child=target;target=null;
  if(child&&child.exitCode===null&&!child.killed)child.kill();
}
function counts(){
  return 'scans '+scans+', max windows '+maxWindows+', HWND matches '+handleMatches+
    ', title matches '+titleMatches+', queries '+lookups+', prompts '+prompts+', grants '+grants;
}
function stop(reason){
  releaseTarget();
  writeSync(2,'MIU window fixture: '+reason+' ('+counts()+')\n');
  app.exit(1);
  throw Error('Window fixture stopped');
}
// A real, normally decorated top-level window in a separate process. The
// private stdout pipe is the only source of its PID, HWND and title.
async function showTarget(){
  setTimeout(()=>app.exit(1),80000);
  const win=new BrowserWindow({title,width:640,height:400,useContentSize:true,frame:true,
    show:false,resizable:false,alwaysOnTop:true,skipTaskbar:false,backgroundColor:'#2478cc',
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  win.removeMenu();
  win.setContentSize(640,400);
  const html='<!doctype html><title>'+title+'</title>'+
    '<style>body{background:linear-gradient(to right,#2478cc 50%,#efac40 50%);margin:0;height:100vh}'+
    'b{position:fixed;top:158px;left:246px;background:white;color:#111;font:18px Arial;padding:6px}</style>'+
    '<b>UID 000000000</b>';
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
  win.setTitle(title);win.show();
  await win.webContents.executeJavaScript('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  const handle=win.getNativeWindowHandle().readBigUInt64LE(0);
  function report(){
    if(!handle||win.isDestroyed()||!win.isVisible()||win.isMinimized()||win.getTitle()!==title||
       win.getNativeWindowHandle().readBigUInt64LE(0)!==handle)stop('fixture is no longer visible');
    writeSync(1,'MIU_WINDOW:'+process.pid+':'+handle+':'+title+'\n');
  }
  report();setInterval(report,350);
}
function alive(){
  return target&&target.exitCode===null&&target.signalCode===null&&!target.killed&&
    hwnd&&Date.now()-lastHeartbeat<3500;
}
async function exercise(){
  target=spawn(process.execPath,[resolve('tests/window-fixture.mjs')],{
    env:{...process.env,MIU_FIXTURE_OWNER:String(process.pid)},
    stdio:['ignore','pipe','inherit'],windowsHide:false
  });
  target.once('error',()=>stop('could not launch independent target'));
  target.once('exit',()=>{if(target)stop('independent target exited')});
  const lines=createInterface({input:target.stdout});
  lines.on('line',line=>{
    if(!target||!line.startsWith('MIU_WINDOW:'))return;
    const fields=line.split(':');
    if(fields.length!==4||fields[1]!==String(target.pid)||fields[3]!==title||
       !/^[1-9]\d{0,19}$/.test(fields[2]))stop('invalid target handshake');
    const handle=BigInt(fields[2]);
    if(hwnd&&hwnd!==handle)stop('target HWND changed');
    hwnd=handle;lastHeartbeat=Date.now();
  });
  for(let i=0;i<120&&!hwnd;i++)await delay(100);
  if(!alive())stop('no live target handshake');
  const sameHandle=s=>{
    const id=/^window:(\d+):[01]$/.exec(s?.id);
    return id&&BigInt(id[1])===hwnd;
  };
  const owned=s=>{
    return alive()&&sameHandle(s)&&s.name===title;
  };
  // Only inspect names and IDs. Do not fetch thumbnails, icons or displays.
  const list=desktopCapturer.getSources.bind(desktopCapturer);
  const opts={types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false};
  const matching=async options=>{
    if(!alive())stop('target heartbeat expired');
    const sources=await list(options);
    scans++;maxWindows=Math.max(maxWindows,sources.length);
    handleMatches=sources.filter(sameHandle).length;
    const hits=sources.filter(s=>s.name===title);
    titleMatches=hits.length;
    if(handleMatches>1)stop('duplicate native handle');
    return hits;
  };
  let pinned;
  for(let i=0;i<30&&!pinned;i++){
    const hits=await matching(opts);
    if(hits.length>1||hits.some(s=>!owned(s)))stop('unexpected window identity');
    if(hits.length)pinned=hits[0].id;
    else await delay(200);
  }
  if(!pinned)stop(maxWindows?'fixture did not appear in window sources':'runner returned no window sources');
  writeSync(2,'MIU independent target verified ('+counts()+')\n');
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
  // Log only permission decisions from this isolated fixture. Never log URLs.
  const request=local.setPermissionRequestHandler.bind(local);
  Object.defineProperty(local,'setPermissionRequestHandler',{value:handler=>{
    request((wc,p,cb,d)=>handler(wc,p,allow=>{
      if(allow&&(p!=='display-capture'||prompts!==2||!exact(current)))stop('unexpected capture permission');
      if(p==='display-capture')writeSync(2,'MIU fixture display permission: '+Boolean(allow)+'\n');
      cb(allow);
    },d));
  }});
  const restrictedHandler=handler=>{
    if(installed||typeof handler!=='function')stop('unexpected handler installation');
    installed=true;
    install((req,reply)=>handler(req,streams=>{
      if(prompts!==2||!req.videoRequested||req.audioRequested||streams?.audio||
         streams?.video!==current||!exact(current)||grants>=2)stop('rejected non-fixture or unauthorized media grant');
      grants++;
      writeSync(2,'MIU fixture source grant '+grants+'\n');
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
  releaseTarget();
  app.exit(0);
}
app.whenReady().then(owner?showTarget:exercise).catch(error=>stop('startup or bridge error ('+error.name+')'));
