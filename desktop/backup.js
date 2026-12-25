(()=>{
  const box=document.getElementById('backup');
  const get=s=>box.querySelector(s), label=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  const distinct=get('[data-distinct]'),run=get('[data-check]'),clear=get('[data-clear]');
  const result=get('[data-result]'),files=get('[data-files]');
  const pickers=[get('[data-side="0"]'),get('[data-side="1"]')];
  const selections=[[],[]];
  const path=f=>f.webkitRelativePath.split('/').slice(1).join('/')||f.name;
  const root=xs=>xs[0]?.webkitRelativePath.split('/')[0]||'';
  let ticket=0,busy=false;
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
  }
  function reset(){
    ticket++;busy=false;distinct.checked=false;result.textContent='';files.replaceChildren();update();
  }
  pickers.forEach((el,i)=>el.onclick=()=>{
    const input=document.createElement('input');input.type='file';input.webkitdirectory=true;input.multiple=true;
    const current=ticket;
    input.onchange=()=>{if(current!==ticket||!input.files.length||busy)return;selections[i]=[...input.files];reset()};
    input.click();
  });
  distinct.onchange=update;
  clear.onclick=()=>{selections[0]=[];selections[1]=[];reset()};
  async function hash(f){
    if(f.size>128*1024*1024||!f.size)return null;
    try{
      const bytes=await f.arrayBuffer();
      if(bytes.byteLength!==f.size)return null;
      const h=await crypto.subtle.digest('SHA-256',bytes);
      return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
    }catch{return null}
  }
  run.onclick=async()=>{
    if(run.disabled)return;
    const current=++ticket;busy=true;files.replaceChildren();update();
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
        }else unmatched.push([k,v]);
        if(++processed%10===0)progress();
      }
      for(const [k,v] of unmatched){
        const pool=hashes.get(v)||[];
        while(pool.length&&!names.has(pool.at(-1)))pool.pop();
        const other=pool.pop();
        const status=!v||names.get(k)===null?4:other?1:names.has(k)?2:skipped?4:3;
        if(status===1)names.delete(other);
        counts[status]++;rows.push([status,k,status===1?other:null]);
      }
      const headings=[label('原路径一致','Same path'),label('其他路径匹配','Other path'),label('内容不同','Changed'),label('未找到副本','Missing'),label('未能核对','Unknown')];
      result.textContent=counts.map((v,i)=>headings[i]+' '+v).join(' · ')+label('。备份侧未读或空文件 ',' · Unread or empty in backup ')+skipped;
      for(const [status,k,other] of rows.sort((x,y)=>y[0]-x[0])){
        const li=document.createElement('li');li.textContent=headings[status]+' · '+k+(other?' → '+other:'');files.append(li);
      }
    }finally{if(ticket===current){busy=false;update()}}
  };
  new MutationObserver(update).observe(document.documentElement,{attributeFilter:['lang']});
  update();
})();
