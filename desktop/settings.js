const $=id=>document.getElementById(id);
let state,last;
const t=(a,b)=>state?.options.language==='en'?b:a;
const status=s=>({
  working:t('处理中','Processing'),offline:t('目录暂时不可用，稍后重试','Folder unavailable. Retrying.'),
  saved:t('已另存','Saved'),review:t('请复核','Review'),error:t('处理失败，请手动检查','Failed. Check manually.'),
  limit:t('文件过大','Size limit exceeded'),exists:t('已有副本','Copy exists'),miss:t('未找到 UID，未导出','No UID found. No export.')
})[s]||'';
async function send(action,value){
 const ok=await desktop.send(action,value);
 $('alert').hidden=ok;
 if(!ok){
  $('alert').textContent=t('未能应用设置，请检查文件夹权限，避免选择输出目录。','Unable to save. Check permissions and avoid output folders.');
  if(state)render(state);
 }
}
function render(value){
 state=value;
 const {options:o,latest:r,history}=value,live=o.enabled&&o.folders.length;
 const name=JSON.stringify(o);
 if(last!==name){
  document.documentElement.lang=t('zh-CN','en');
  const strings={
    editor:t('手动编辑','Manual editor'),language:t('EN','中文'),
    sources:t('截图和录屏文件夹','Capture folders'),add:t('＋ 添加文件夹','＋ Add folder'),
    hint:t('只处理添加后新建或修改的文件，不扫描子目录。原件保留在原处。','New or changed files only. Subfolders are skipped. Originals stay in place.'),
    policy:t('副本保存方式','Output policy'),extra:t('额外固定遮挡','Always cover'),
    start:t('登录后自动启动','Start at login'),quiet:t('导出视频时移除声音','Mute exported videos'),
    clip:t('同时监听剪贴板中的图片','Also watch clipboard images'),
    clipnote:t('剪贴板里的新图片会在本地处理，副本写到第一个目录。不会替换剪贴板。','New clipboard images are processed locally in the first folder. The clipboard is unchanged.'),
    log:t('本次处理记录','This session'),
    explain:t('副本保存在原目录下的 MIU/Auto。跟丢或结果不确定时放入 MIU/Review。分享前请检查副本。','Copies go to MIU/Auto inside each folder. Uncertain results go to MIU/Review. Check copies before sharing.'),
    footer:t('关闭窗口后仍在后台运行。可从托盘或菜单栏退出。所有文件都在本机处理。','Closing this window keeps MIU running. Quit from the system tray or menu bar. All processing is local.'),
    enabled:live?t('暂停','Pause'):t('开始','Start')
  };
  for(const [id,s] of Object.entries(strings))$(id).textContent=s;
  $('enabled').disabled=!o.folders.length;
  $('status').classList.toggle('live',!!live);
  $('folders').replaceChildren(...o.folders.map(({dir},i)=>{
    const li=document.createElement('li'),text=document.createElement('span');text.textContent=dir;li.append(text);
    for(const [id,label] of [['show',t('打开','Open')],['remove',t('移除','Remove')]]){
      const btn=document.createElement('button');btn.textContent=label;
      btn.onclick=()=>send(id,i);li.append(btn)
    }
    return li
  }));
  const labels={
    mode:[t('自动保存，不确定时待复核','Auto, flag uncertain copies'),t('所有副本都待复核','Review every copy')],
    profile:[t('仅自动识别','Detection only'),t('右下角 · 原神','Bottom right · Genshin'),t('左下角 · 星穹铁道','Bottom left · Star Rail'),t('左右下角','Both bottom corners')]
  };
  for(const [k,l] of Object.entries(labels)){
    l.forEach((s,i)=>$(k).options[i].textContent=s);$(k).value=o[k];
  }
  for(const k of ['mute','clipboard','login'])$(k).checked=o[k];
  $('clipnote').hidden=!o.clipboard;
  last=name;
 }
 $('headline').textContent=!o.folders.length?t('选择游戏保存截图的位置','Choose a capture folder'):live?t('正在监听','Watching for captures'):t('已暂停','Paused');
 $('sub').textContent=r?status(r.state)+'  '+(r.name||'')+(r.queued?'  ·  '+r.queued+t(' 项排队',' queued'):''):live?t('新文件写入完成后会自动遮码。','New files will be masked automatically.'):t('添加文件夹后，雾喵会自动另存遮码副本。','Add a folder to save masked copies automatically.');
 const bar=document.querySelector('progress');bar.hidden=!(r?.progress>0);bar.value=r?.progress||0;
 $('recent').hidden=!history.length;
 $('events').replaceChildren(...history.slice(0,6).map(r=>{
   const li=document.createElement('li'),s=document.createElement('span');s.textContent=r.name;li.append(s,status(r.state));return li
 }));
}
for(const id of ['editor','add'])$(id).onclick=()=>send(id);
$('enabled').onclick=()=>send('enabled',!state.options.enabled);
$('language').onclick=()=>send('language',t('en','zh'));
for(const k of ['profile','mode','mute','login','clipboard'])$(k).onchange=()=>send(k,$(k).type==='checkbox'?$(k).checked:$(k).value);
desktop.listen(render);send('state');
