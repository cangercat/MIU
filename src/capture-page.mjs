import {landscape} from './demo.mjs';
import {createScreenshotClient,selectWindow} from './screenshot.mjs';
const $=id=>document.getElementById(id);
const t=(zh,en)=>english?en:zh;
const client=createScreenshotClient();
const sample=$('sample'),preview=$('result');
let english=!navigator.language.toLowerCase().startsWith('zh');
let source=null,ready,epoch=0,working=false,latest=null,notice='demo',demo=true;
let controller,url;
const messages={
  demo:['先试一次，看看右下角的虚构 UID。','Try the sample with a fictional UID in the lower right.'],
  ready:['准备好了。需要截图时点击「截取并遮码」。','Ready. Capture a frame whenever you need one.'],
  standby:['请先选择一个游戏窗口。','Choose a game window to continue.'],
  prompt:['请在浏览器中只选一个窗口。','Choose a single window in your browser.'],
  off:['已暂停。重新勾选后才能截取并复制。','Paused. Turn masking on to capture and copy.'],
  processing:['正在本机识别并遮挡 UID…','Detecting and masking the UID locally…'],
  masked:['复制前请检查画面，尤其是菜单和聊天区。','Check menus and chat for sensitive details before copying.'],
  copied:['已复制这张遮码图。','Masked PNG copied.'],
  cancelled:['选择已取消，未截取画面。','Selection cancelled. No frame captured.'],
  stopped:['窗口已断开，预览已清除。','Window disconnected. Preview cleared.'],
  none:['没有找到 UID，未返回图片。请确认画面完整。','No UID found. Check that the full game view is visible.'],
  review:['有内容需要复核，未返回图片。请用 MIU 手动编辑。','Review required. No image returned. Use the MIU editor.'],
  window:['仅支持单个窗口，请在 Chrome 或 Edge 里重新选择。','Choose a single window in Chrome or Edge.'],
  capture:['未能获取画面。请确认窗口可见后重试。','Could not capture. Make sure the window is visible and retry.'],
  denied:['未获截图权限。请检查系统权限，再选择窗口。','Capture permission denied. Check system permissions and retry.'],
  clipboard:['浏览器未允许复制。请检查剪贴板权限。','Clipboard access unavailable. Check browser permissions.'],
  failed:['遮码失败，未返回图片。请重试或使用手动编辑。','Masking failed. No image returned. Retry or use the manual editor.']
};
function render(){
  const on=$('mask').checked;
  const labels={
    title:t('截屏时遮住 UID','Mask the UID as you capture'),
    intro:t('选择游戏窗口，每次截屏直接得到可复制的 PNG。','Choose a game window and get a masked PNG after each capture.'),
    brand:t('雾喵 MIU','MIU'),private:t('仅本机处理','On device'),language:t('EN','中文'),
    stage:latest?t('遮码预览','Masked preview'):demo?t('示例画面','Sample scene'):t('截屏预览','Capture preview'),
    metric:latest?latest.width+' × '+latest.height+' · PNG':demo?'1600 × 900':'',
    empty:t('等待截屏','Waiting for a capture'),source:source?t('已连接游戏窗口','Window connected'):t('截屏来源','Capture source'),
    stop:t('断开','Disconnect'),pickLabel:source?t('更换窗口','Switch window'):t('选择游戏窗口','Choose game window'),
    auto:t('自动遮挡 UID','Mask UID automatically'),
    labelHint:t('未识别到 UID 或结果存疑时，不返回图片。','If MIU finds no UID or needs a review, it returns no image.'),
    guard:t('额外固定遮挡','Additional cover'),
    run:working?t('处理中…','Working…'):demo?t('试用示例','Try sample'):t('截取并遮码','Capture and mask'),
    copy:t('复制 PNG','Copy PNG'),foot:t('不会保存或上传截图。只选择游戏窗口，用完请断开。','No screenshots saved or uploaded. Select only the game window and disconnect when done.'),
    license:t('开源许可','Licenses')
  };
  for(const [id,label] of Object.entries(labels))$(id).textContent=label;
  document.title=labels.title+' · MIU';
  document.documentElement.lang=english?'en':'zh-CN';
  sample.setAttribute('aria-label',labels.stage);
  preview.alt=labels.stage;
  [t('仅自动识别','Automatic only'),t('左下角','Bottom left'),t('右下角','Bottom right'),t('左右下角','Both bottom corners')].forEach((name,i)=>$('profile').options[i].textContent=name);
  $('status').textContent=t(...messages[notice]);
  $('status').toggleAttribute('data-error',['none','review','window','capture','denied','clipboard','failed'].includes(notice));
  $('profile').disabled=!on||working;
  $('shot').disabled=working||!on||(!source&&!demo);
  $('pick').disabled=working||!on;
  $('copy').disabled=working||!on||!latest;
  $('stop').hidden=!source&&!(!demo&&!working);
  if(!source&&!demo)$('stop').textContent=t('返回示例','Use sample');
  preview.hidden=!latest;
  sample.hidden=!demo||!!latest;
  $('empty').hidden=demo||!!latest;
}
function reset(){
  epoch++;controller?.abort();working=false;latest=null;
  if(url)URL.revokeObjectURL(url);
  url=null;preview.removeAttribute('src');
}
function disconnect(){
  const old=source;source=null;old?.close();
  reset();
}
function prepare(){
  ready??=client.prepare().then(()=>true,()=>{ready=null;return false});
}
function failure(e){
  if(e.name==='NotAllowedError')return 'cancelled';
  if(e.message==='NO_UID')return 'none';
  if(e.message==='REVIEW_REQUIRED')return 'review';
  if(['WINDOW_REQUIRED','WINDOW_UNAVAILABLE'].includes(e.message))return 'window';
  if(['CAPTURE_TIMEOUT','NO_FRAME','SOURCE_ENDED'].includes(e.message))return 'capture';
  if(e.name==='NotReadableError')return 'denied';
  return 'failed';
}
$('pick').onclick=async()=>{
  disconnect();demo=false;
  const id=epoch;
  working=true;notice='prompt';render();
  try{
    const picked=await selectWindow();
    if(id!==epoch){picked.close();return}
    source=picked;
    picked.onEnd(()=>{if(source===picked){disconnect();notice='stopped';render()}});
    notice='ready';
  }catch(e){if(id===epoch)notice=failure(e)}
  finally{if(id===epoch){working=false;render()}}
};
$('stop').onclick=()=>{
  demo=!source;disconnect();notice=demo?'demo':'stopped';render();
};
$('shot').onclick=async()=>{
  if(working||!$('mask').checked||(!source&&!demo))return;
  reset();
  const id=epoch,signal=(controller=new AbortController()).signal;
  working=true;notice='processing';render();
  try{
    prepare();await ready;
    if(id!==epoch)return;
    const output=await client.capture(demo?()=>sample:source,{profile:$('profile').value,signal});
    if(id!==epoch)return;
    url=URL.createObjectURL(output.blob);
    preview.src=url;await preview.decode();
    if(id!==epoch)return;
    latest=output;notice='masked';
  }catch(e){if(id===epoch)notice=failure(e)}
  finally{if(id===epoch){working=false;render()}}
};
$('copy').onclick=async()=>{
  const id=epoch;
  if(!latest||!$('mask').checked||working)return;
  try{
    await navigator.clipboard.write([new ClipboardItem({'image/png':latest.blob})]);
    if(id===epoch)notice='copied';
  }catch{if(id===epoch)notice='clipboard'}
  render();
};
$('mask').onchange=()=>{
  if(!$('mask').checked){disconnect();notice='off'}
  else{prepare();notice=demo?'demo':'standby'}
  render();
};
$('profile').onchange=()=>{reset();notice=demo?'demo':source?'ready':'standby';render()};
$('language').onclick=()=>{english=!english;render()};
window.addEventListener('pagehide',()=>{disconnect();client.close()});
landscape(sample,true,true);
render();prepare();
