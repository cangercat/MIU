import {createClient} from './browser.mjs';
import {reviewCorners} from './review.mjs';
import {MAX_BOXES,normalizeFilename,corner} from './core.mjs';
import {FILE_LIMIT,inspect} from './formats.mjs';
import {canvas,decode,png,flatten,download} from './images.mjs';
import {landscape} from './demo.mjs';
import {Zip,ZipPassThrough,zipSync,strToU8} from 'fflate';
import {automatic} from './automatic.mjs';
import {t,en,language,icon} from './locale.mjs';
import {at,place,rect} from './motion.mjs';
import {isVideo,clock,exportVideo,follow} from './video.mjs';
const $=id=>document.getElementById(id);
const movie=$('movie');
let job,animation;
const scan=createClient();
let items=[],current=null,loaded=null,selected=-1,drag=null,peek=false;
let zoom=1,ratio=1,tool='draw',scanning=false,busy=false,adding=false,serial=0;
let alertTimer,focusToken=0;
const show=(id,visible)=>$(id).hidden=!visible;
const message=(key)=>{
  clearTimeout(alertTimer);
  $('toast').textContent=t(key);
  show('toast',true);
  alertTimer=setTimeout(()=>show('toast',false),3900);
};
const on=(id,fn)=>$(id).addEventListener('click',fn);
const ready=()=>current&&current===loaded&&!busy&&['found','failed'].includes(current.state);
const reviewed=()=>current?.reviewed&&ready();
const nameOf=i=>i.demo?t('demoName'):i.file.name||'Screenshot';
const queueSize=()=>items.reduce((sum,item)=>sum+item.file.size,0);
function translate(){
  document.documentElement.lang=en?'en':'zh-CN';
  $('langLabel').textContent=en?'中文':'EN';
  document.querySelectorAll('[data-t]').forEach(e=>e.textContent=t(e.dataset.t));
  document.querySelectorAll('[data-hint]').forEach(e=>{e.title=t(e.dataset.hint);e.setAttribute('aria-label',e.title)});
  $('manual').replaceChildren(...[...t('how').split('|'),t('vidHow')].map(s=>{const p=document.createElement('p');p.textContent=s;return p}));
  $('pasteKey').textContent=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ + V':'Ctrl + V';
  refresh();
}
function refresh(){
  const c=current;
  show('home',!c);show('studio',!!c);
  if(!c)return;
  for(const id of ['timeline','render','sound','movie'])show(id,!!c.video);
  for(const id of ['picture','add','copy','save','film','index'])show(id,!c.video);
  document.querySelector('.group').hidden=!!c.video;
  document.querySelector('aside h2').textContent=t(c.video?'videoTitle':'check');
  $('ack').querySelector('span').textContent=t(c.video?'reviewVideo':'review');
  $('remove').querySelector('span').textContent=t(c.video?'videoRemove':'remove');
  const index=items.indexOf(c);
  $('filename').textContent=nameOf(c);
  $('resolution').textContent=c.w?c.w+' × '+c.h:'';
  $('index').textContent=(index+1)+' / '+items.length;
  const msg=c.error?'badFile':c.reviewed?'ready':c.state==='queue'?'queue':c.state==='working'?'working':
    c.state==='failed'?'failed':c.truncated?'tooMany':c.boxes.length?'found':'empty';
  let notice=msg;
  if(c.video&&!c.reviewed)notice=job?job.label:c.boxes.some(b=>b.stopped)?'stopped':c.boxes.length?'videoHint':'videoEmpty';
  if(c.quick&&msg==='working')notice='quickScan';
  if(c.quick&&(msg==='found'||msg==='empty'))notice='quickReview';
  $('notice').textContent=t(notice);
  $('notice').classList.toggle('done',c.reviewed);
  show('locateLost',c.video&&!busy&&!c.reviewed&&c.boxes.some(b=>b.stopped));
  show('loading',!c.error&&(!loaded||['queue','working'].includes(c.state)));
  $('count').textContent=t('masks')+' · '+c.boxes.length;
  $('review').disabled=!ready()||!c.boxes.length;
  $('review').checked=c.reviewed;
  for(const id of ['save','copy'])$(id).disabled=!reviewed();
  for(const id of ['corner','draw','pointer','peek','minus','plus','fit'])$(id).disabled=!ready();
  $('undo').disabled=!ready()||!c.past.length;
  $('redo').disabled=!ready()||!c.future.length;
  for(const id of ['add','clear','remove','next'])$(id).disabled=busy;
  show('next',items.length>1);
  $('next').disabled=busy||items.length<2;
  $('next').querySelector('span').textContent=t(index===items.length-1&&items.length===2?'prev':'next');
  const n=items.filter(i=>i.reviewed).length;
  $('ziplabel').textContent=t('download')+'  ('+n+'/'+items.length+')';
  $('all').disabled=busy||n!==items.length; $('all').title=t('reviewAll');
  show('all',items.length>1);
  $('progress').textContent=t('done')+' '+n+'/'+items.length;
  for(const item of items){
    item.tab.classList.toggle('done',item.reviewed);
    item.tab.setAttribute('aria-current',item===c?'true':'false');
    item.tab.title=nameOf(item);
    item.tab.setAttribute('aria-label',item.tab.title+(item.reviewed?' '+t('done'):''));
    item.tab.lastChild.textContent=(items.indexOf(item)+1)+(item.reviewed?' ✓':'');
  }
  if(c.video)syncVideo();
  list();
  paintBoxes();
}
function list(){
  const root=$('list');
  const children=current.boxes.map((b,i)=>{
    const el=document.createElement('div');
    el.className='item'+(i===selected?' active':'');
    const go=document.createElement('button');go.className='plain toBox';go.title=t('select');
    go.innerHTML='<i>'+(i+1)+'</i><span>'+t(b.kind==='corner'?'cornerBox':b.kind)+'<small>'+Math.round(b.width)+' × '+Math.round(b.height)+' px</small></span>';
    go.onclick=()=>{
      if(!ready())return;
      selected=i;
      if(current.video){movie.pause();syncVideo();paintBoxes();list();return}
      const stage=$('stage');
      changeZoom(Math.max(zoom,Math.min(10,stage.clientWidth*.62/(ratio*b.width))));
      stage.scrollLeft=$('board').offsetLeft+(b.x+b.width/2)*ratio-stage.clientWidth/2;
      stage.scrollTop=$('board').offsetTop+(b.y+b.height/2)*ratio-stage.clientHeight/2;
      paintBoxes();list();
    };
    const del=document.createElement('button');del.title=t('del');del.setAttribute('aria-label',t('del')+' '+(i+1));
    del.className='plain delete';del.innerHTML=icon('x');del.onclick=()=>removeBox(i);
    el.append(go,del);return el;
  });
  if(!children.length){
    const p=document.createElement('p');p.textContent=ready()?t('noBox'):t('blank');children.push(p);
  }
  root.replaceChildren(...children);
}
function makeTab(item){
  const tab=document.createElement('button');
  const thumb=canvas(160,96);
  tab.append(thumb,document.createElement('span'));tab.onclick=()=>{if(!busy)select(item)};
  item.tab=tab;item.thumb=thumb;$('strip').append(tab);
}
function thumb(item,c){
  const ctx=item.thumb.getContext('2d');
  ctx.save();ctx.fillStyle='#dce2ef';ctx.fillRect(0,0,160,96);
  const scale=Math.min(160/c.width,96/c.height);
  ctx.translate((160-c.width*scale)/2,(96-c.height*scale)/2);
  ctx.scale(scale,scale);
  ctx.drawImage(c,0,0);ctx.fillStyle='#000';
  for(const b of item.boxes)ctx.fillRect(b.x,b.y,b.width,b.height);
  ctx.restore();
}
async function select(item){
  if(!item||busy)return;
  const token=++focusToken;
  setPeek(false);cancelDrag();
  loaded=null;current=item;selected=-1;zoom=1;
  const picture=$('picture');
  picture.width=picture.height=0;show('board',false);
  refresh();item.tab.scrollIntoView({block:'nearest',inline:'nearest'});
  try{
    // Paint the preview directly. A deferred canvas-to-canvas copy can lose
    // its source when the temporary canvas is immediately resized to zero.
    await decode(item.file,(width,height)=>{
      if(token!==focusToken)throw Error('CANCELLED');
      item.w=picture.width=width;item.h=picture.height=height;
      picture.getContext('2d',{willReadFrequently:true});
      return picture;
    });
    if(token!==focusToken)return;
    item.error=false;loaded=item;
    show('board',true);setTool('draw');changeZoom(1);
  }catch{if(token===focusToken){item.error=true;message('formatError')}}
  refresh();
}
async function processQueue(){
  if(scanning)return;
  scanning=true;
  try{
    for(;;){
      const c=items.find(i=>i.state==='queue');
      if(!c)break;
      c.state='working';refresh();
      let img;
      try{
        img=c===loaded?$('picture'):await decode(c.file);
        if(!items.includes(c))continue;
        c.w=img.width;c.h=img.height;
        thumb(c,img);
        const pixels=img.getContext('2d').getImageData(0,0,c.w,c.h);
        const result=await scan.scan(pixels,{scope:c.quick?'corner':'full',transfer:true});
        if(!items.includes(c))continue;
        c.boxes=result.boxes;
        if(!c.boxes.length){
          // Give a newly drawn bitmap a paint opportunity before reading it
          // again. A background tab must still be able to finish its queue.
          await new Promise(done=>{
            const timer=setTimeout(finish,70);
            const frame=requestAnimationFrame(finish);
            function finish(){clearTimeout(timer);cancelAnimationFrame(frame);done()}
          });
          if(!items.includes(c))continue;
          // Selection can change while the worker is running.
          if(img===$('picture')&&c!==loaded)img=await decode(c.file);
          if(!items.includes(c))continue;
          c.boxes=reviewCorners(img,c.quick);
        }
        c.truncated=result.truncated;c.state='found';
      }catch{c.state='failed';if(!img)c.error=true}
      finally{
        if(img&&img!==$('picture'))img.width=0;
        if(c===loaded)thumb(c,$('picture'));
        else if(c.w&&c.boxes.length){
          const g=c.thumb.getContext('2d'),s=Math.min(160/c.w,96/c.h);
          g.fillStyle='#000';
          for(const b of c.boxes)g.fillRect((160-c.w*s)/2+b.x*s,(96-c.h*s)/2+b.y*s,b.width*s,b.height*s);
        }
        if(items.includes(c))refresh();
      }
    }
  }finally{scanning=false}
}
let autoJob;
function syncAuto(){
  const on=$('auto').checked;
  show('quick',!on);show('autoSettings',on);
  if(on)$('fast').checked=false;
  try{localStorage.setItem('miu-automatic',JSON.stringify([on,$('guard').value,$('quietAuto').checked]))}catch{}
}
try{
  const [on,guard,quiet]=JSON.parse(localStorage.getItem('miu-automatic')||'[]');
  $('auto').checked=on===true;$('guard').value=guard||'auto';$('quietAuto').checked=quiet===true;
}catch{}
for(const id of ['auto','guard','quietAuto'])$(id).onchange=syncAuto;
syncAuto();
on('cancelAuto',()=>{autoJob?.abort();scan.close()});
async function runAutomatic(files){
  if(files.length>50||files.some(isVideo)&&files.length!==1||files.reduce((n,f)=>n+f.size,0)>320*1024*1024)
    return message('limit');
  autoJob=new AbortController();
  const {signal}=autoJob;
  const controls=['pick','demo','auto','guard','quietAuto'];
  for(const id of controls)$(id).disabled=true;
  show('autoJob',true);$('autoProgress').removeAttribute('value');
  let manual=false,warnings=false,skips=0;
  const results={},report=[];
  try{
    for(const [i,file] of files.entries()){
      try{
        const result=await automatic(file,scan,{signal,profile:$('guard').value,mute:$('quietAuto').checked,
          progress:p=>{$('autoProgress').value=(i+p)/files.length}});
        if(signal.aborted)return;
        const dir=result.review?'Review':'Auto';
        warnings||=result.review;
        if(files.length===1)download(result.blob,'MIU-'+dir+'.'+result.ext);
        else{
          const name=dir+'/'+normalizeFilename(i+1);
          results[name]=new Uint8Array(await result.blob.arrayBuffer());report.push((i+1)+'  '+name);
        }
      }catch{
        if(signal.aborted)return;
        skips++;report.push((i+1)+'  SKIPPED');
        if(files.length===1)manual=true;
      }
      $('autoProgress').value=(i+1)/files.length;
    }
    if(files.length>1&&!signal.aborted){
      if(!Object.keys(results).length)return message('autoEmpty');
      results['MIU.txt']=strToU8(report.join('\n'));
      download(new Blob([zipSync(results,{level:0})],{type:'application/zip'}),'MIU.zip');
    }
    if(!signal.aborted&&!manual)message(skips?'autoBatch':warnings?'autoCheck':'autoDone');
  }catch{message('saveFail')}
  finally{
    autoJob=null;show('autoJob',false);
    for(const id of controls)$(id).disabled=false;
  }
  if(manual&&!signal.aborted){message('autoFail');await addFiles(files,false,true)}
}
async function addFiles(files,demo=false,manual=false){
  if(autoJob)return;
  if(busy||adding||!files.length)return;
  if(!demo&&!items.length&&!manual&&$('auto').checked)return runAutomatic(files);
  adding=true;
  let first=null,err='';
  try{
    if(items.length&&items.every(i=>i.demo)&&!demo&&!items[0].past.length)reset();
    if(current?.video||files.some(isVideo)){
      if(items.length||files.length!==1)return message('vidLimit');
      return await openVideo(files[0]);
    }
    for(const file of files){
      if(items.length>=50||queueSize()+file.size>320*1024*1024){err='limit';break}
      try{
        if(file.size>FILE_LIMIT)throw Error('FILE_SIZE');
        inspect(new Uint8Array(await file.arrayBuffer()));
      }catch{err='formatError';continue}
      const item={id:++serial,file,demo,quick:$('fast').checked,boxes:[],past:[],future:[],reviewed:false,state:'queue'};
      items.push(item);makeTab(item);first??=item;
      if(!current)await select(first);
    }
    if(first&&current!==first)await select(first);
    if(first){refresh();processQueue()}
    if(err)message(err);
  }finally{adding=false}
}
function reset(){
  focusToken++;scan.close();cancelDrag();setPeek(false);
  $('fast').checked=false;
  if(current?.video)closeMovie();
  items=[];current=null;loaded=null;
  $('picture').width=0;
  for(const id of ['overlays','list','strip'])$(id).replaceChildren();
  refresh();
}
function removeCurrent(){
  if(busy||adding||!current)return;
  if(current.past.length&&!current.reviewed&&!confirm(t(current.video?'closeClip':'confirmOne')))return;
  if(items.length===1){reset();return}
  const idx=items.indexOf(current);
  if(current.state==='working')scan.close();
  current.tab.remove();items.splice(idx,1);select(items[Math.min(idx,items.length-1)]);
}

function setTool(mode){
  tool=mode;
  $('board').classList.toggle('moving',mode==='pointer');
  for(const id of ['pointer','draw'])$(id).setAttribute('aria-pressed',String(mode===id));
}
function paintBoxes(){
  const root=$('overlays');
  if(!current||loaded!==current){root.replaceChildren();return}
  const boxes=current.boxes.map((track,i)=>{
    const b=current.video?at(track,movie.currentTime):track;
    const el=document.createElement('div');
    el.className='box'+(i===selected?' selected':'');
    el.dataset.idx=i;
    const px=v=>v*ratio+'px';
    Object.assign(el.style,{left:px(b.x),top:px(b.y),width:px(b.width),height:px(b.height)});
    if(i===selected)for(const key of ['nw','ne','sw','se']){
      const h=document.createElement('b');h.dataset.handle=key;h.className='handle '+key;el.append(h);
    }
    return el;
  });
  root.replaceChildren(...boxes);
}
function changeZoom(value){
  if(!loaded)return;
  const s=$('stage'),board=$('board');
  const px=(s.scrollLeft+s.clientWidth/2-board.offsetLeft)/ratio;
  const py=(s.scrollTop+s.clientHeight/2-board.offsetTop)/ratio;
  zoom=Math.min(12,Math.max(1,value));
  ratio=zoom*Math.min((s.clientWidth-36)/current.w,(s.clientHeight-36)/current.h);
  ratio=Math.max(0.001,ratio);
  board.style.width=current.w*ratio+'px';board.style.height=current.h*ratio+'px';
  $('space').style.width=Math.ceil(current.w*ratio+34)+'px';
  $('space').style.height=Math.ceil(current.h*ratio+34)+'px';
  $('fit').textContent=Math.round(100*zoom)+'%';
  s.scrollLeft=zoom===1?0:board.offsetLeft+px*ratio-s.clientWidth/2;
  s.scrollTop=zoom===1?0:board.offsetTop+py*ratio-s.clientHeight/2;
  paintBoxes();
}
function setPeek(value){
  peek=value&&!!ready()&&!drag;
  show('overlays',!peek);show('reveal',peek);
}
function commit(before){
  if(JSON.stringify(before)!==JSON.stringify(current.boxes)){
    current.past.push(before);
    if(current.past.length>80)current.past.shift();
    current.future=[];current.reviewed=false;
    if(!current.video)thumb(current,$('picture'));
  }
  refresh();
}
function history(source,target){
  if(!ready()||!current[source].length||drag)return;
  current[target].push(current.boxes);
  current.boxes=current[source].pop();
  current.reviewed=false;selected=-1;
  if(!current.video)thumb(current,$('picture'));refresh();
}
function removeBox(i){
  if(!ready()||i<0||drag)return;
  const before=current.boxes;current.boxes=before.filter((_,idx)=>idx!==i);
  selected=-1;commit(before);
}
function addCorner(){
  if(!ready())return;
  if(current.boxes.length>=MAX_BOXES)return message('maxBoxes');
  const before=current.boxes;
  const b=corner(current.w,current.h);
  selected=before.findIndex(a=>a.kind==='corner'&&a.x===b.x&&a.y===b.y&&a.width===b.width&&a.height===b.height);
  if(selected<0){selected=before.length;current.boxes=[...before,b]}
  changeZoom(1);commit(before);
}
const bound=(v,min,max)=>Math.max(min,Math.min(max,v));
function point(e){
  const rect=$('board').getBoundingClientRect();
  return {x:bound(Math.round((e.clientX-rect.left)*current.w/rect.width),0,current.w),
    y:bound(Math.round((e.clientY-rect.top)*current.h/rect.height),0,current.h)};
}
function shifted(box,dx,dy) {
  return {...box,x:bound(box.x+dx,0,current.w-box.width),y:bound(box.y+dy,0,current.h-box.height)};
}
const board=$('board');
board.onpointerdown=e=>{
  if(!ready()||drag||peek||e.button!==0)return;
  if(current.video)movie.pause();
  e.preventDefault();$('stage').focus({preventScroll:true});
  const el=e.target.closest('.box'),handle=e.target.dataset.handle;
  selected=el?Number(el.dataset.idx):-1;
  const mode=handle?'resize':el?'move':tool==='pointer'?'pan':'draw';
  if(mode==='draw'&&current.boxes.length>=MAX_BOXES)return message('maxBoxes');
  drag={id:e.pointerId,before:current.boxes,...point(e),mode,original:current.boxes[selected],
    sx:e.clientX,sy:e.clientY,scrollX:$('stage').scrollLeft,scrollY:$('stage').scrollTop};
  if(current.video&&drag.original)drag.original=at(drag.original,movie.currentTime);
  if(mode==='resize'){
    const b=drag.original;
    drag.x=handle.includes('w')?b.x+b.width:b.x;
    drag.y=handle.includes('n')?b.y+b.height:b.y;
  }
  if(mode==='draw')selected=current.boxes.length;
  board.setPointerCapture(e.pointerId);paintBoxes();
};
board.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(drag.mode==='pan'){
    $('stage').scrollTo(drag.scrollX+drag.sx-e.clientX,drag.scrollY+drag.sy-e.clientY);return;
  }
  const {x,y}=point(e);
  const dx=x-drag.x,dy=y-drag.y;
  let box;
  if(drag.mode==='move')box=shifted(drag.original,dx,dy);
  else{
    if(Math.abs(dx)<2||Math.abs(dy)<2)return;
    box={x:Math.min(x,drag.x),y:Math.min(y,drag.y),width:Math.abs(dx),height:Math.abs(dy),kind:'manual'};
  }
  current.boxes=drag.before.slice();
  current.boxes[selected]=current.video&&drag.original?place(drag.before[selected],movie.currentTime,box):box;
  paintBoxes();
};
function cancelDrag(){
  if(!drag)return;
  current.boxes=drag.before;drag=null;selected=-1;paintBoxes();
}
board.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const old=drag.before;drag=null;
  if(selected>=current.boxes.length)selected=-1;
  commit(old);
};
board.onlostpointercapture=board.onpointercancel=cancelDrag;
$('stage').oncontextmenu=e=>e.preventDefault();
$('peek').onpointerdown=e=>{e.preventDefault();$('peek').setPointerCapture(e.pointerId);setPeek(true)};
for(const key of ['pointerup','pointercancel','lostpointercapture'])$('peek').addEventListener(key,()=>setPeek(false));
window.addEventListener('blur',()=>{setPeek(false);cancelDrag()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPeek(false)});
window.addEventListener('resize',()=>{cancelDrag();changeZoom(zoom)});
const output=c=>flatten(c.file,c.boxes);
async function runExport(mode){
  if(!reviewed()||peek||drag||adding)return;
  if(current.video)return renderMovie();
  if(mode==='all'&&!items.every(item=>item.reviewed))return;
  busy=true;refresh();
  try{
    if(mode==='copy'){
      if(!navigator.clipboard?.write||!globalThis.ClipboardItem)throw Error('NO_CLIPBOARD');
      await navigator.clipboard.write([new ClipboardItem({'image/png':output(current)})]);
      message('copied');
    }else if(mode==='save'){
      download(await output(current),normalizeFilename(current.id));
    }else{
      let error=null,total=0,finished=false;
      const pieces=[];
      const archive=new Zip((err,chunk,last)=>{
        if(err)error=err;else{pieces.push(chunk);total+=chunk.length;finished=last}
      });
      for(const [i,item] of items.entries()){
        $('ziplabel').textContent=t('busy')+' '+(i+1)+'/'+items.length;
        const entry=new ZipPassThrough(normalizeFilename(item.id));
        archive.add(entry);
        const out=await output(item);
        if(total+out.size>512*1024*1024)throw Error('ZIP_TOO_LARGE');
        entry.push(new Uint8Array(await out.arrayBuffer()),true);
        if(error)throw error;
      }
      archive.end();
      if(error||!finished)throw Error('ZIP_FAILED');
      download(new Blob(pieces,{type:'application/zip'}),'MIU-redacted.zip');
    }
  }catch{message(mode==='copy'?'copyFail':'saveFail')}
  finally{busy=false;refresh()}
}
for(const id of ['copy','save','all'])on(id,()=>runExport(id));
on('lang',()=>{language();translate()});
on('help',()=>$('about').showModal());on('close',()=>$('about').close());
on('draw',()=>setTool('draw'));on('pointer',()=>setTool('pointer'));
on('plus',()=>changeZoom(zoom*1.5));on('minus',()=>changeZoom(zoom/1.5));on('fit',()=>changeZoom(1));
on('undo',()=>history('past','future'));on('redo',()=>history('future','past'));
on('corner',addCorner);on('remove',removeCurrent);
on('clear',()=>{if(!adding&&!busy&&confirm(t('confirm')))reset()});
on('next',()=>select(items[(items.indexOf(current)+1)%items.length]));
$('review').onchange=e=>{
  if(ready()&&current.boxes.length&&!drag)current.reviewed=e.target.checked;
  refresh();
};
on('demo',async()=>{
  const c=canvas(1600,900);landscape(c,false,true);
  await addFiles([new File([await png(c)],'MIU-demo.png',{type:'image/png'})],true);
});
for(const id of ['pick','add'])on(id,()=>$('files').click());
$('files').onchange=e=>{addFiles([...e.target.files]);e.target.value=''};
document.addEventListener('paste',e=>{
  if($('about').open)return;
  const files=[...(e.clipboardData?.files||[])];
  if(files.length){e.preventDefault();addFiles(files)}
});
for(const event of ['dragenter','dragover','dragleave','drop']){
  document.addEventListener(event,e=>{
    e.preventDefault();
    if($('about').open||busy)return;
    if(event==='drop'){show('drag',false);addFiles([...e.dataTransfer.files])}
    else if(event==='dragleave'){if(!e.relatedTarget)show('drag',false)}
    else if(Array.from(e.dataTransfer.types).includes('Files'))show('drag',true);
  });
}
document.addEventListener('keydown',e=>{
  if($('about').open)return;
  const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  if(k==='o'&&mod){e.preventDefault();$('files').click();return}
  if(k==='escape'){cancelDrag();setPeek(false);selected=-1;refresh();return}
  if(!ready()||drag||e.altKey)return;
  if(k===' '&&!e.target.closest('button,input')){e.preventDefault();setPeek(true);return}
  if(peek)return;
  if(mod){
    if(k==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)history('future','past');else history('past','future')}
    if(k==='s'){e.preventDefault();if(reviewed())runExport('save')}
    return;
  }
  if(k==='v'||k==='r')setTool(k==='v'?'pointer':'draw');
  if(k==='delete'||k==='backspace'){e.preventDefault();removeBox(selected)}
  if(selected<0||e.target=== $('seek'))return;
  const delta={arrowright:[1,0],arrowleft:[-1,0],arrowdown:[0,1],arrowup:[0,-1]}[k];
  if(delta){
    e.preventDefault();const step=e.shiftKey?10:1;
    const old=current.boxes;current.boxes=old.slice();
    if(current.video)movie.pause();
    const moved=shifted(current.video?at(old[selected],movie.currentTime):old[selected],delta[0]*step,delta[1]*step);
    current.boxes[selected]=current.video?place(old[selected],movie.currentTime,moved):moved;commit(old);
  }
});
document.addEventListener('keyup',e=>{if(e.key===' ')setPeek(false)});

function closeMovie(){
  cancelAnimationFrame(animation);
  movie.pause();
  const url=movie.getAttribute('src');
  movie.removeAttribute('src');movie.load();
  if(url)URL.revokeObjectURL(url);
}
async function openVideo(file){
  if(file.size>250*1024*1024)return message('vidError');
  try{
    await new Promise((resolve,reject)=>{
      const done=err=>{
        clearTimeout(timer);movie.onloadeddata=movie.onerror=null;
        if(err)reject(err);else resolve();
      };
      const timer=setTimeout(()=>done(Error('TIMEOUT')),18000);
      movie.onloadeddata=()=>done();movie.onerror=()=>done(Error('DECODE'));
      movie.src=URL.createObjectURL(file);movie.muted=true;
    });
    const {duration,videoWidth:w,videoHeight:h}=movie;
    if(!(duration>0&&duration<=300&&w*h>0&&w*h<=9000000&&Math.max(w,h)<=4096))throw Error('LIMIT');
    const c={file,video:true,id:++serial,w,h,duration,boxes:[],past:[],future:[],reviewed:false,state:'found'};
    items=[c];current=loaded=c;selected=-1;
    makeTab(c);$('mute').checked=false;$('seek').max=duration;$('endtime').textContent=clock(duration);
    show('board',true);setTool('draw');refresh();changeZoom(1);
  }catch{closeMovie();if(current?.video)reset();message('vidError');return}
  await scanFrame(true);
}
function syncVideo(){
  if(!current?.video)return;
  const t0=movie.currentTime;
  $('time').textContent=clock(t0);$('seek').value=t0;
  $('play').textContent=t(movie.paused?'play':'pause');
  const track=current.boxes[selected];
  for(const id of ['play','seek','rescan','mute'])$(id).disabled=busy;
  $('render').disabled=!reviewed();
  $('key').disabled=$('follow').disabled=busy||!track;
  const key=track?.keys?.find(k=>Math.abs(k.time-t0)<=.008);
  $('unkey').disabled=busy||!key;
  $('cut').disabled=busy||!key||key===track.keys[0];
  $('cut').setAttribute('aria-pressed',String(!!key?.cut));
  $('prevKey').disabled=busy||!track?.keys?.some(k=>k.time<t0-.008);
  $('nextKey').disabled=busy||!track?.keys?.some(k=>k.time>t0+.008);
  $('keycount').textContent=!track?t('chooseBox'):track.keys?.length?track.keys.length+' '+t('keys'):t('noKeys');
}
function preview(){
  if(!current?.video)return;
  const time=movie.currentTime;
  $('time').textContent=clock(time);$('seek').value=time;
  // Reuse the same elements throughout playback, including on 60 Hz displays.
  const nodes=$('overlays').children;
  if(!drag)current.boxes.forEach((track,i)=>{
    if(!track.keys||!nodes[i])return;
    const b=at(track,time),s=nodes[i].style;
    s.left=b.x*ratio+'px';s.top=b.y*ratio+'px';
    s.width=b.width*ratio+'px';s.height=b.height*ratio+'px';
  });
}
function animate(){
  preview();
  if(!movie.paused&&current?.video)animation=requestAnimationFrame(animate);
}
movie.onplay=()=>{cancelAnimationFrame(animation);syncVideo();animate()};
movie.onpause=movie.onseeked=()=>{if(current?.video){preview();syncVideo()}};
on('play',()=>movie.paused?movie.play().catch(()=>message('vidError')):movie.pause());
$('seek').oninput=()=>{if(!busy){movie.pause();movie.currentTime=Number($('seek').value);preview();syncVideo()}};
function replaceTrack(track){
  const before=current.boxes;
  current.boxes=before.slice();current.boxes[selected]=track;
  commit(before);
}
for(const [id,dir] of [['prevKey',-1],['nextKey',1]])on(id,()=>{
  movie.pause();
  const keys=current.boxes[selected]?.keys??[];
  const next=dir===1?keys.find(k=>k.time>movie.currentTime+.008):keys.slice().reverse().find(k=>k.time<movie.currentTime-.008);
  if(next){movie.currentTime=next.time;preview();syncVideo()}
});
on('key',()=>{
  movie.pause();const b=current.boxes[selected],time=movie.currentTime;
  if(b)replaceTrack(place(b,time,at(b,time)));
});
on('unkey',()=>{
  movie.pause();const b=current.boxes[selected];
  if(!b?.keys)return;
  const keys=b.keys.filter(k=>Math.abs(k.time-movie.currentTime)>=.009);
  replaceTrack({...b,...rect(keys[0]||b),keys:keys.length?keys:undefined});
});
on('cut',()=>{
  movie.pause();const b=current.boxes[selected];
  if(!b?.keys)return;
  replaceTrack({...b,keys:b.keys.map(k=>Math.abs(k.time-movie.currentTime)<=.008?{...k,cut:!k.cut}:k)});
});
on('locateLost',()=>{
  movie.pause();
  selected=current.boxes.findIndex(b=>b.stopped);
  if(selected<0)return;
  movie.currentTime=current.boxes[selected].stoppedAt;
  changeZoom(1);refresh();
});
async function videoJob(label,fail,work){
  if(busy||!current?.video||drag||peek)return;
  movie.pause();busy=true;job=new AbortController();job.label=label;
  const progress=$('taskProgress');
  if(label==='scanning')progress.removeAttribute('value');else progress.value=0;
  show('job',true);refresh();
  try{await work(job.signal,p=>{progress.value=p})}
  catch{if(!job.signal.aborted)message(fail)}
  finally{busy=false;job=null;show('job',false);refresh()}
}
on('abort',()=>{job?.abort();if(job?.label==='scanning')scan.close()});
function scanFrame(initial){
  return videoJob('scanning','failed',async signal=>{
    const c=current;
    if(movie.seeking)await new Promise(resolve=>movie.addEventListener('seeked',resolve,{once:true}));
    if(signal.aborted)return;
    const tmp=canvas(c.w,c.h),g=tmp.getContext('2d');
    // A decoded video can still return an empty canvas on its first paint.
    // Only retry a fully transparent frame. Real black pixels are opaque.
    let pixels;
    try{
      for(const delay of [0,32,100]){
        if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
        if(signal.aborted||current!==c)return;
        g.drawImage(movie,0,0,c.w,c.h);
        pixels=g.getImageData(0,0,c.w,c.h);
        if(pixels.data[3]||pixels.data.some((value,i)=>i%4===3&&value))break;
        pixels=null;
      }
    }finally{tmp.width=0}
    if(!pixels)throw Error('EMPTY_VIDEO_FRAME');
    const {boxes,truncated}=await scan.scan(pixels,{scope:initial?'corner':'full',transfer:true});
    if(signal.aborted)return;
    const before=c.boxes;
    const extra=boxes.filter(b=>!before.some(track=>{
      const a=at(track,movie.currentTime);
      return a.x<=b.x&&a.y<=b.y&&a.x+a.width>=b.x+b.width&&a.y+a.height>=b.y+b.height;
    }));
    c.boxes=before.concat(extra).slice(0,MAX_BOXES);
    if(c.boxes.length>before.length)selected=before.length;
    if(!initial)commit(before);
    if(truncated||before.length+extra.length>MAX_BOXES)message('tooMany');
    else if(!initial&&!boxes.length)message('empty');
  });
}
on('rescan',()=>scanFrame(false));
on('follow',()=>{
  const index=selected,b=current.boxes[index];
  movie.pause();
  const start=movie.currentTime;
  if(!b||b.keys?.some(k=>k.time>start+.008)&&!confirm(t('replaceKeys')))return;
  videoJob('tracking','lowDetail',async(signal,progress)=>{
    const {keys,stopped,stoppedAt}=await follow(current,index,signal,progress,start);
    if(signal.aborted)return;
    selected=index;
    replaceTrack({...b,...rect(keys[0]),keys,stopped,stoppedAt});
    message(stopped?'stopped':'retracked');
  });
});
function renderMovie(){
  if(!reviewed())return;
  return videoJob('encoding','noEncoder',async(signal,progress)=>{
    const {blob,ext}=await exportVideo(current,$('mute').checked,signal,progress);
    if(!signal.aborted)download(blob,'MIU-redacted.'+ext);
  });
}
on('render',renderMovie);
document.querySelectorAll('i[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i));
landscape($('back'),true);landscape($('front'));
translate();
const incoming=$('incoming');
if(incoming){
  try{
    const files=JSON.parse(incoming.content.textContent).map(({contents,name,type})=>{
      const raw=atob(contents),data=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
      return new File([data],name,{type});
    });
    addFiles(files);
  }catch{message('formatError')}
  incoming.remove();
}
