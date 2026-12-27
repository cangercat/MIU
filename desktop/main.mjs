import {app,ipcMain,Menu,Tray,dialog,shell,clipboard,nativeImage} from 'electron';
import {join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RecentPhoto,imageObserver} from './preview.mjs';
import {loadJSON,saveJSON,Inbox,directory} from './watch.mjs';
import {processor,localWindow} from './runner.mjs';

const root=fileURLToPath(new URL('.',import.meta.url)),mac=process.platform==='darwin';
const test=!app.isPackaged&&process.env.MIU_CHECK_DIR;
app.setName('MIU');
if(test)app.setPath('userData',test);
const bridge=process.argv.includes('--miu-stdio');
if(bridge){
  // An explicit child-process mode, separate from the tray and watched folders.
  app.on('window-all-closed',()=>{});
  app.whenReady().then(async()=>{
    if(mac)app.dock.hide();
    const {startBridge}=await import('./bridge.mjs');
    await startBridge(root);
    app.exit(0);
  }).catch(()=>app.exit(1));
}else if(!test&&!app.requestSingleInstanceLock()){app.quit()}
else{
  app.on('second-instance',()=>openSettings());
  app.on('activate',()=>openSettings());
  app.on('window-all-closed',()=>{});
  app.whenReady().then(start).catch(e=>{
    if(test)console.error(e.stack);
    else dialog.showErrorBox('MIU','无法加载设置，请检查本机目录权限。 / Could not load local settings.');
    app.exit(1);
  });
}
let settings,editor,options,config,tray,box,quitting=false,clipTimer,observer,latest,history=[];
const preview=new RecentPhoto(()=>{if(!quitting&&tray){menu();refresh()}});
const en=()=>options?.language==='en';
function refresh(){
  if(settings&&!settings.isDestroyed())settings.webContents.send('state',{options,latest,history,photo:preview.id});
}
function notify(item){
  latest=item;
  if(!['working','offline'].includes(item.state))history=[item,...history].slice(0,12);
  refresh();
}
function openSettings(){
  if(!settings||settings.isDestroyed())return;
  settings.show();settings.focus();
}
async function manual(){
  if(!editor||editor.isDestroyed()){
    editor=localWindow(root,null,{width:1190,height:820,minWidth:850,minHeight:600,autoHideMenuBar:true});
    await editor.loadFile(join(root,'MIU.html'));
  }
  editor.show();editor.focus();
}
function menu(){
  const running=options.enabled&&options.folders.length>0;
  const photo=preview.id;
  tray.setToolTip('MIU · '+(running?(en()?'Watching':'监听中'):(en()?'Paused':'已暂停')));
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:en()?'Open MIU':'打开雾喵',click:openSettings},
    {label:en()?'Preview and copy latest masked image':'预览并复制最近遮码图',enabled:!!photo,click:()=>{
      if(!photo||photo!==preview.id||!settings||settings.isDestroyed())return;
      openSettings();settings.webContents.send('preview-request',photo);
    }},
    {label:en()?'Manual editor':'手动编辑',click:manual},
    {label:running?(en()?'Pause':'暂停监听'):(en()?'Resume':'继续监听'),enabled:!!options.folders.length,
      click:()=>update('enabled',!running).catch(()=>notify({state:'error'}))},
    {type:'separator'},{label:en()?'Quit MIU':'退出雾喵',click:()=>app.quit()}
  ]));
}
function listenClipboard(){
  clearInterval(clipTimer);observer=null;
  if(!options.clipboard||!options.enabled||!options.folders.length||test)return;
  observer=imageObserver(bytes=>box.clipboard(bytes));
  const tick=()=>{
    try{
      if(!clipboard.availableFormats().some(f=>f.startsWith('image/'))){observer.observe(null);return}
      const picture=clipboard.readImage(),{width,height}=picture.getSize();
      if(!width||!height||width*height>24000000){preview.set(null);return}
      observer.observe(picture);
    }catch{/* Locked by another application. Leave the clipboard untouched. */}
  };
  tick();clipTimer=setInterval(tick,2400);
}
async function save(next){
  preview.set(null);
  if(!next.folders.length)next.enabled=false;
  await saveJSON(config,next);options=next;
  await box.configure(next);
  listenClipboard();menu();refresh();
}
async function update(action,value){
  const next=structuredClone(options);
  if(action==='state')return refresh();
  if(action==='editor')return manual();
  if(action==='show'){
    const folder=next.folders[value];
    if(!folder||typeof value!=='number')return;
    const dir=await directory(folder.dir);
    let path=dir;
    try{if(await directory(join(dir,'MIU'))===join(dir,'MIU'))path=join(dir,'MIU')}catch{}
    if(dir===folder.dir)await shell.openPath(path);
    return;
  }
  if(action==='add'){
    const chosen=await dialog.showOpenDialog(settings,{properties:['openDirectory'],title:en()?'Select a capture folder':'选择截图或录屏目录'});
    if(chosen.canceled)return;
    const dir=await directory(chosen.filePaths[0]);
    if(next.folders.some(f=>f.dir===dir))return;
    if(basename(dir).toLowerCase()==='miu'||/[/\\]miu[/\\](auto|review)$/i.test(dir))throw Error('OUTPUT');
    next.folders.push({dir,since:Date.now()});next.enabled=true;
  }else if(action==='remove'&&Number.isInteger(value)&&value>=0&&next.folders[value])next.folders.splice(value,1);
  else if(action==='login'&&typeof value==='boolean'&&app.isPackaged&&!test){
    app.setLoginItemSettings({openAtLogin:value,...(!mac?{args:['--background']}:{})});
    next.login=app.getLoginItemSettings(mac?{}:{args:['--background']}).openAtLogin;
  }else if(['enabled','mute','clipboard'].includes(action)&&typeof value==='boolean')next[action]=value;
  else if(action==='mode'&&['review','auto'].includes(value))next.mode=value;
  else if(action==='profile'&&['auto','left','right','both'].includes(value))next.profile=value;
  else if(action==='language'&&['en','zh'].includes(value))next.language=value;
  else throw Error('SETTINGS');
  if(action==='language'||action==='login'){
    await saveJSON(config,next);options=next;menu();refresh();
  }else{
    latest=null;await save(next);
  }
}
async function start(){
  const user=app.getPath('userData');
  config=join(user,'settings.json');
  const run=processor(root,ratio=>{if(latest?.state==='working'){latest.progress=ratio;refresh()}});
  if(test){
    const {exercise}=await import('./exercise.mjs');
    await exercise(run,test);
    app.exit(0);return;
  }
  options=await loadJSON(config,{enabled:false,folders:[],mode:'auto',profile:'auto',mute:false,clipboard:false,
    language:app.getLocale().startsWith('zh')?'zh':'en',login:false});
  options.login=app.isPackaged&&app.getLoginItemSettings(mac?{}:{args:['--background']}).openAtLogin;
  box=new Inbox({history:join(user,'processed.json'),run,notify,preview});await box.init();
  const image=nativeImage.createFromPath(join(root,'mark.png'));
  settings=localWindow(root,'preload.cjs',{width:690,height:804,minWidth:545,minHeight:570,
    icon:image,backgroundColor:'#f3f5fa',autoHideMenuBar:true});
  settings.on('close',e=>{if(!quitting){e.preventDefault();settings.hide()}});
  settings.on('hide',()=>{preview.cancel();if(!quitting)settings.webContents.send('preview-request',null)});
  let active=false;
  ipcMain.handle('preview',async(e,action,key)=>{
    if(settings.isDestroyed()||e.sender!==settings.webContents||e.senderFrame!==e.sender.mainFrame)return false;
    if(action==='cancel'){preview.cancel();return true}
    const ready=()=>!quitting&&!active&&!settings.isDestroyed()&&settings.isVisible()&&
      latest?.state==='saved'&&options.enabled&&options.mode==='auto'&&!box.pending.size;
    if(!ready()||typeof key!=='string')return false;
    if(action==='show')return preview.show(key);
    if(action!=='confirm')return false;
    return preview.confirm(key,bytes=>{
      if(!ready()||!settings.isFocused())return false;
      const image=nativeImage.createFromBuffer(bytes,{scaleFactor:1});
      if(image.isEmpty())return false;
      clipboard.writeImage(image);
      observer?.written(image);
      return true;
    });
  });
  ipcMain.handle('settings',async(e,action,value)=>{
    if(e.sender!==settings.webContents||e.senderFrame!==e.sender.mainFrame||active)return false;
    active=true;
    try{await update(action,value);return true}catch{return false}finally{active=false}
  });
  tray=new Tray(image.resize({width:mac?20:24,height:mac?20:24}));menu();
  tray.on('click',openSettings);tray.on('double-click',openSettings);
  app.on('before-quit',()=>{quitting=true;box.stop();clearInterval(clipTimer)});
  await settings.loadFile(join(root,'settings.html'));
  if(!options.folders.length||!(process.argv.includes('--background')||mac&&app.getLoginItemSettings().wasOpenedAtLogin))openSettings();
  await box.configure(options);listenClipboard();refresh();
}
