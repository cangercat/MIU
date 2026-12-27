import {Zip,ZipPassThrough} from 'fflate';
(()=>{
  const box=document.getElementById('backup');
  const get=s=>box.querySelector(s), label=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  const distinct=get('[data-distinct]'),run=get('[data-check]'),clear=get('[data-clear]');
  const result=get('[data-result]'),files=get('[data-files]');
  const pickers=[get('[data-side="0"]'),get('[data-side="1"]')];
  const selections=[[],[]];
  const path=f=>f.webkitRelativePath.split('/').slice(1).join('/')||f.name;
  const root=xs=>xs[0]?.webkitRelativePath.split('/')[0]||'';
  const limit=128*1024*1024,maxFiles=512;
  const panel=document.createElement('div');
  panel.hidden=true;
  panel.innerHTML='<label><span data-private></span><input type="checkbox" data-consent autocomplete="off" disabled></label>'+
    '<div class="row"><span data-total></span><button data-export disabled></button></div>'+
    '<p role="status" data-export-status></p>';
  files.after(panel);
  const download=get('[data-export]'),consent=get('[data-consent]'),note=get('[data-export-status]');
  let ticket=0,busy=false,choices=[],approved=[],report=null;
  const encoder=new TextEncoder();
  const safePart=part=>!!part&&part===part.trim()&&!/[. ]$/.test(part)&&
    !/[\x00-\x1f\x7f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(part)&&
    !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9]|__proto__|constructor|prototype)(?:\.|$)/i.test(part)&&
    encoder.encode(part).length<=255;
  function safeKey(k,f){
    const components=k.split('/');
    const base=f.webkitRelativePath.split('/')[0];
    if(!safePart(base)||f.webkitRelativePath!==base+'/'+k||k!==path(f)||components.at(-1)!==f.name||encoder.encode(k).length>1024||
       !components.every(s=>safePart(s)&&safePart(s.normalize('NFKC'))))return null;
    return k.normalize('NFKC').toUpperCase();
  }
  function selected(){
    const items=choices.filter(x=>x.check.checked);
    const bytes=items.reduce((n,x)=>n+x.file.size,0);
    const keys=items.map(x=>safeKey(x.name,x.file));
    const names=new Set(keys);
    const collision=names.has(null)||names.size!==items.length||keys.some(key=>{
      for(let i=key.indexOf('/');i!==-1;i=key.indexOf('/',i+1))if(names.has(key.slice(0,i)))return true;
      return false;
    });
    const over=bytes>limit||items.length>maxFiles;
    const ok=!!items.length&&distinct.checked&&!collision&&!over;
    return {items,bytes,collision,over,ok};
  }
  const confirmed=items=>consent.checked&&approved.length===items.length&&items.every((item,i)=>approved[i]===item);
  function totals(){
    panel.hidden=!choices.length;
    if(panel.hidden)return;
    const {items,bytes,collision,over,ok}=selected();
    const size=bytes<1048576?Math.ceil(bytes/1024)+' KiB':(bytes/1048576).toFixed(1)+' MiB';
    get('[data-total]').textContent=collision?label('路径冲突，请分开导出。','Path conflict. Export separately.'):
      over?label('每次最多 512 个文件、128 MiB，请减少选择。','Select at most 512 files and 128 MiB per ZIP.'):
      items.length?label('已选 '+items.length+' 个原件 · ',items.length+' originals selected · ')+size:
      label('可勾选未找到副本或内容不同的原件','Select originals marked Missing or Changed');
    get('[data-private]').textContent=label('我确认导出所选原件。ZIP 未加密，可能含未遮码截图、存档或抽卡记录。请另存到这两个目录以外。','Export the selected originals. The unencrypted ZIP may include unmasked screenshots, saves or pull history. Save outside both folders.');
    download.textContent=label('导出增量备份 ZIP','Export incremental ZIP');
    consent.disabled=busy||!ok;
    download.disabled=busy||!ok||!confirmed(items);
    for(const item of choices)item.check.disabled=busy||!distinct.checked;
  }
  function revoke(){
    consent.checked=false;approved=[];note.textContent='';
  }
  function clearReport(){
    choices=[];report=null;revoke();result.textContent='';files.replaceChildren();
  }
  consent.onchange=event=>{
    const {items,ok}=selected();
    approved=event.isTrusted&&consent.checked&&ok&&!busy?items:[];
    note.textContent='';totals();
  };
  function renderReport(){
    if(!report)return;
    const headings=[label('原路径一致','Same path'),label('其他路径匹配','Other path'),label('内容不同','Changed'),label('未找到副本','Missing'),label('未能核对','Unknown')];
    result.textContent=report.counts.map((v,i)=>headings[i]+' '+v).join(' · ')+label('。备份侧未读或空文件 ',' · Unread or empty in backup ')+report.skipped;
    for(const row of report.rows){
      row.caption.textContent=headings[row.status]+' · '+row.name+(row.other?' → '+row.other:'')+
        (row.blocked?label(' · 路径不适合打包',' · Unsupported archive path'):'');
    }
  }
  function update(){
    get('summary').textContent=label('核对截图与存档备份','Check screenshot and save backups');
    get('[data-note]').textContent=label('关闭游戏后分别选择两个文件夹。只读对比全部子目录，不加入监听，不上传文件。单个文件超过 128 MiB 会跳过。','Close the game and select two folders. All subfolders are checked locally, never watched or uploaded. Files over 128 MiB are skipped.');
    get('[data-help]').textContent=label('只核对内容是否一致。改名的副本单列，遮码副本与原图不同。无法确认是否位于独立磁盘、是否为硬链接或存档能否载入。请保留原件。','Content check only. Renamed files are listed separately. Redacted copies differ from originals. This cannot verify separate disks, hard links or whether saves load. Keep your originals.');
    get('[data-confirm]').textContent=label('我已确认原件和备份是两个不同的目录','I selected two different directories');
    pickers[0].textContent=label('选择原件','Choose originals');pickers[1].textContent=label('选择备份','Choose backup');
    run.textContent=label('开始核对','Compare files');
    clear.textContent=busy?label('停止并清空','Stop and clear'):label('清空','Clear');
    distinct.disabled=busy;run.disabled=busy||!distinct.checked||!selections.every(s=>s.length);
    pickers.forEach((button,i)=>{
      button.disabled=busy;
      const part=selections[i];
      get('[data-info="'+i+'"]').textContent=part.length?root(part)+' · '+part.length+label(' 个文件',' files'):label('未选择','Not selected');
    });
    renderReport();totals();
  }
  function reset(){
    ticket++;busy=false;distinct.checked=false;clearReport();update();
  }
  pickers.forEach((el,i)=>el.onclick=()=>{
    const input=document.createElement('input');input.type='file';input.webkitdirectory=true;input.multiple=true;
    const current=ticket;
    input.onchange=()=>{if(current!==ticket||!input.files.length||busy)return;selections[i]=[...input.files];reset()};
    input.click();
  });
  distinct.onchange=()=>{
    if(!distinct.checked){for(const x of choices)x.check.checked=false;revoke()}
    update();
  };
  clear.onclick=()=>{selections[0]=[];selections[1]=[];reset()};
  async function digest(bytes){
    const h=await crypto.subtle.digest('SHA-256',bytes);
    return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function hash(f){
    if(f.size>limit||!f.size)return null;
    try{
      const bytes=await f.arrayBuffer();
      if(bytes.byteLength!==f.size)return null;
      return await digest(bytes);
    }catch{return null}
  }
  run.onclick=async()=>{
    if(run.disabled)return;
    const current=++ticket;busy=true;clearReport();update();
    const [a,b]=selections,counts=[0,0,0,0,0],names=new Map(),hashes=new Map(),rows=[];
    let processed=0,skipped=0;
    function progress(){result.textContent=label('正在本机核对 ','Comparing locally ')+processed+' / '+(a.length+b.length)}
    progress();
    try{
      for(const f of b){
        const v=await hash(f);if(ticket!==current)return;
        names.set(path(f),v);
        if(v){if(!hashes.has(v))hashes.set(v,[]);hashes.get(v).push(path(f))}else skipped++;
        if(++processed%10===0)progress();
      }
      const unmatched=[];
      for(const f of a){
        const k=path(f),v=await hash(f);if(ticket!==current)return;
        if(v&&names.get(k)===v){
          counts[0]++;names.delete(k);
        }else unmatched.push([k,v,f]);
        if(++processed%10===0)progress();
      }
      for(const [k,v,f] of unmatched){
        const pool=hashes.get(v)||[];
        while(pool.length&&!names.has(pool.at(-1)))pool.pop();
        const other=pool.pop();
        const status=!v||names.get(k)===null?4:other?1:names.has(k)?2:skipped?4:3;
        if(status===1)names.delete(other);
        counts[status]++;rows.push({status,name:k,other:status===1?other:null,file:f,hash:v});
      }
      report={counts,skipped,rows};
      for(const row of rows.sort((x,y)=>y.status-x.status)){
        const li=document.createElement('li');
        row.caption=document.createElement('span');
        const eligible=row.status===2||row.status===3;
        row.blocked=eligible&&!safeKey(row.name,row.file);
        if(eligible&&!row.blocked){
          const entry=document.createElement('label'),check=document.createElement('input');
          check.type='checkbox';check.autocomplete='off';check.checked=false;check.dataset.include='';
          check.onchange=()=>{revoke();totals()};
          row.check=check;choices.push(row);
          entry.append(row.caption,check);li.append(entry);
        }else li.append(row.caption);
        files.append(li);
      }
    }finally{if(ticket===current){busy=false;update()}}
  };
  download.onclick=async event=>{
    const {items,ok}=selected();
    if(!event.isTrusted||busy||!ok||!confirmed(items))return;
    const current=++ticket;
    busy=true;update();
    const parts=[];
    let complete=false;
    const zip=new Zip((error,bytes,final)=>{
      if(error)throw error;
      parts.push(new Blob([bytes]));
      complete=final;
    });
    try{
      for(const [index,item] of items.entries()){
        note.textContent=label('正在复核并打包 ','Verifying and packing ')+(index+1)+' / '+items.length;
        const data=await item.file.arrayBuffer();
        if(current!==ticket)return;
        if(data.byteLength!==item.file.size||await digest(data)!==item.hash)throw Error('CHANGED');
        if(current!==ticket)return;
        // Use stored entries, one source buffer at a time. Compressed images
        // and game saves rarely benefit from another compression pass.
        const entry=new ZipPassThrough(item.name);
        zip.add(entry);
        for(let p=0;p<data.byteLength;){
          const n=Math.min(data.byteLength-p,4*1024*1024);
          entry.push(new Uint8Array(data,p,n),p+n===data.byteLength);
          p+=n;
          if(p<data.byteLength)await new Promise(resolve=>setTimeout(resolve,0));
          if(current!==ticket)return;
        }
      }
      zip.end();
      const final=selected();
      if(!complete||!final.ok||!confirmed(final.items)||current!==ticket)return;
      const a=document.createElement('a');
      a.download='MIU-backup-'+new Date().toISOString().replace(/[-:.]/g,'')+'.zip';
      a.href=URL.createObjectURL(new Blob(parts,{type:'application/zip'}));
      try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
      revoke();
      note.textContent=label('已请求下载。保存后请核对 ZIP 内容并保留原件。','Download requested. Verify the ZIP after saving and keep the originals.');
    }catch{
      if(current!==ticket)return;
      clearReport();
      result.textContent=label('无法安全打包。文件可能已变化或无法读取，请重新核对。未导出本批次。','Could not export this batch. A file may have changed or become unreadable. Compare again.');
    }finally{
      if(!complete)zip.terminate();
      if(current===ticket){busy=false;update()}
    }
  };
  new MutationObserver(update).observe(document.documentElement,{attributeFilter:['lang']});
  update();
})();
