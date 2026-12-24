import {app,ipcMain,Menu,Tray,dialog,shell,clipboard,nativeImage} from 'electron';
import {join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {loadJSON,saveJSON,Inbox,directory} from './watch.mjs';
import {processor,localWindow} from './runner.mjs';

const root=fileURLToPath(new URL('.',import.meta.url)),mac=process.platform==='darwin';
const test=!app.isPackaged&&process.env.MIU_CHECK_DIR;
app.setName('MIU');
if(test)app.setPath('userData',test);
if(!test&&!app.requestSingleInstanceLock()){app.quit()}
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
let settings,editor,options,config,tray,box,quitting=false,clipTimer,latest,history=[];
const en=()=>options?.language==='en';
function refresh(){
  if(settings&&!settings.isDestroyed())settings.webContents.send('state',{options,latest,history});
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
  tray.setToolTip('MIU · '+(running?(en()?'Watching':'监听中'):(en()?'Paused':'已暂停')));
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:en()?'Open MIU':'打开雾喵',click:openSettings},
    {label:en()?'Manual editor':'手动编辑',click:manual},
    {label:running?(en()?'Pause':'暂停监听'):(en()?'Resume':'继续监听'),enabled:!!options.folders.length,
      click:()=>update('enabled',!running).catch(()=>notify({state:'error'}))},
    {type:'separator'},{label:en()?'Quit MIU':'退出雾喵',click:()=>app.quit()}
  ]));
}
function listenClipboard(){
  clearInterval(clipTimer);
  if(!options.clipboard||!options.enabled||!options.folders.length||test)return;
  let last='',fresh=true;
  const tick=()=>{
    try{
      if(!clipboard.availableFormats().some(f=>f.startsWith('image/'))){last='';fresh=false;return}
      const picture=clipboard.readImage(),{width,height}=picture.getSize();
      if(!width||width*height>24000000)return;
      const bytes=picture.toPNG(),hash=createHash('sha256').update(bytes).digest('hex');
      if(last!==hash&&!fresh)box.clipboard(bytes);
      last=hash;
    }catch{/* Locked by another application. Leave the clipboard untouched. */}
    fresh=false;
  };
  tick();clipTimer=setInterval(tick,2400);
}
async function save(next){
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
  box=new Inbox({history:join(user,'processed.json'),run,notify});await box.init();
  const image=nativeImage.createFromPath(join(root,'mark.png'));
  settings=localWindow(root,'preload.cjs',{width:690,height:804,minWidth:545,minHeight:570,
    icon:image,backgroundColor:'#f3f5fa',autoHideMenuBar:true});
  settings.on('close',e=>{if(!quitting){e.preventDefault();settings.hide()}});
  let active=false;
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
