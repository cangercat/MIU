import {clip,union,mergeDetections} from './core.mjs';

// Find rows of glyphs before invoking OCR. One connected-component pass for
// each polarity. No recognized text, screenshots or identifiers are cached.
export function lineFinder(){
  let bits=new Uint8Array(),queue=new Int32Array();
  return function find({width:w,height:h,data}){
    const step=Math.max(1,Math.round(Math.max(w/2050,h/1250)));
    const W=Math.floor(w/step),H=Math.floor(h/step),N=W*H;
    if(bits.length<N){bits=new Uint8Array(N);queue=new Int32Array(N)}
    const low=Math.max(5,Math.floor(H*.005)),high=Math.min(132,Math.ceil(H*.138));
    for(let y=0,k=0;y<H;y++){
      for(let x=0,p=4*y*w*step;x<W;x++,p+=4*step){
        const a=data[p],b=data[p+1],c=data[p+2];
        bits[k++]=data[p+3]<160?0:(b>177&&a>154&&c>146?1:b<85&&a<110&&c<123?2:0);
      }
    }
    const groups=new Map();
    for(let s=0;s<N;s++){
      const v=bits[s];if(!v)continue;
      let l=s%W,r=l,t=(s/W)|0,b=t,end=1;
      bits[s]=0;queue[0]=s;
      for(let n=0;n<end;n++){
        const i=queue[n],x=i%W,y=(i/W)|0;
        if(x<l)l=x;if(x>r)r=x;if(y>b)b=y;
        if(x&&bits[i-1]===v){bits[i-1]=0;queue[end++]=i-1}
        if(x+1<W&&bits[i+1]===v){bits[i+1]=0;queue[end++]=i+1}
        if(i>=W&&bits[i-W]===v){bits[i-W]=0;queue[end++]=i-W}
        if(i+W<N&&bits[i+W]===v){bits[i+W]=0;queue[end++]=i+W}
      }
      const height=b-t+1,width=r-l+1;
      if(height<low||height>high||width>height*2.3||end<height*1.25||end>height*width*.93&&width>height*.5)continue;
      const size=Math.floor(Math.log2(height)*2);
      for(let j=size;j<=size+1;j++){
        const bucket=Math.max(3,Math.round(2**(j/2)*.32)),row=Math.floor(b/bucket);
        for(let k=row;k<=row+1;k++){
          const id=((j*5000+k)*2)+v;
          if(!groups.has(id))groups.set(id,[]);
          groups.get(id).push({x:l*step,y:t*step,width:width*step,height:height*step,dark:v===2});
        }
      }
    }
    const found=[];
    for(const glyphs of groups.values()){
      if(glyphs.length<6)continue;
      glyphs.sort((a,b)=>a.x-b.x);
      let prev,run,num=0,streak=0,uniform=0;
      function save(){
        if(num<6||run.width<run.height*3.4||run.width>run.height*24)return;
        const {x,y,width,height}=run;
        const edge=y>h*.89&&(x<w*.2||x+width>w*.8);
        const existing=found.find(f=>Math.abs(f.x-x)<height&&Math.abs(f.y-y)<height*.5&&Math.abs(f.width-width)<height);
        if(existing){existing.uniform=Math.max(existing.uniform,uniform);return}
        found.push({...run,dark:prev.dark,num,uniform,score:(edge?30:0)-Math.abs(num-11)+Math.min(2,height/10)});
      }
      for(const g of glyphs){
        const gap=prev?g.x-prev.x-prev.width:0;
        if(prev&&(gap>1.38*g.height||gap<-g.height*.45)){save();num=streak=uniform=0}
        if(num&&Math.abs(prev.y-g.y)<=Math.max(1,g.height*.18)&&
           Math.abs(prev.height-g.height)<=Math.max(1,g.height*.2)&&
           g.width<g.height*1.04&&gap<g.height*.65)streak++;
        else streak=1;
        uniform=Math.max(uniform,streak);
        run=num?union(run,g):g;prev=g;num++;
      }
      save();
    }
    return found.sort((a,b)=>b.score-a.score);
  };
}

// Faint outlined HUD glyphs often split or join the scene. Look for a
// repeated row of short, neutral strokes in the two lower HUD zones.
export function hudBands({width:w,height:h,data},rowOffset=0){
  const boxes=[];
  for(const side of ['left','right','inset']){
    if(side==='inset'&&boxes.some(b=>b.x<w/2))break;
    const left=side!=='right',inset=side==='inset';
    const start=Math.floor(w*(inset?.074:left?.018:.875)),end=Math.ceil(w*(inset?.148:left?.103:.977));
    const n=end-start,offset=Math.max(1,Math.round(h/580));
    let count=0,peak=0,peakY=0;
    for(let y=Math.max(0,Math.round(h*(left?.93:.952)));y<h;y++){
      let edges=0,bands=0;
      for(let x=start;x<end;x++){
        const p=((y-rowOffset)*w+x)*4;
        if(data[p+3]<170||data[p+1]<(left?36:135)||Math.max(data[p],data[p+2])-data[p+1]>35||
          Math.abs(data[p]-data[p+2])>45)continue;
        const d=offset*4,lum=data[p+1];
        if(lum-Math.min(data[p+1-d],data[p+1+d])<Math.min(38,lum*.165))continue;
        edges++;bands|=1<<Math.floor((x-start)*10/n);
      }
      let spread=0;
      while(bands){spread++;bands&=bands-1}
      if(edges>=Math.max(7,n*.06)&&spread>=5){
        count++;
        if(edges>peak){peak=edges;peakY=y}
      }
    }
    if(count>=Math.max(3,h*.0033)&&peak>n*.08){
      boxes.push({...clip({x:inset?w*.052:left?0:w*.846,y:h*(left?.923:.943),width:w*(left?.16:.154),height:h*(left?.077:.057)},w,h),kind:'hud',score:peak/n,peakY});
    }
  }
  // Only a strong, bottom-aligned HUD should suppress a possible chat hint.
  // A guide watermark sits higher and may coexist with a real left-side UID.
  const right=boxes.find(b=>b.x>w/2),left=boxes.find(b=>b.x<w/2);
  if(left&&right&&right.peakY>=h*.972&&right.score>.31&&right.score>left.score*.9)
    boxes.splice(boxes.indexOf(left),1);
  return boxes.map(({score,peakY,...box})=>box);
}

export function expandHud(image,lines,boxes){
  const {width:w,height:h}=image;
  for(const row of lines){
    if(row.y<h*.92||row.width>w*.28||row.num<7)continue;
    const edge=boxes.find(b=>row.x<b.x+b.width&&row.x+row.width>b.x);
    if(edge)Object.assign(edge,union(edge,clip({x:row.x-5,y:row.y-4,width:row.width+10,height:row.height+8},w,h)));
  }
  return boxes;
}

// Cropped game menus can put a second line of faint UID text above the
// bottom-left HUD. Require a continuous run in two neighbouring strips, well
// away from the common chat icon. This is only an extra guard for a HUD hit.
export function insetGuard({data,width:w,height:h}){
  if(w<640||h<360)return;
  const span=Math.ceil(w*.05),d=4*Math.max(1,Math.round(h/580));
  const needed=Math.max(4,Math.round(h*.005));
  const left=[.058,.096,.134,.172].map(f=>Math.floor(w*f));
  let run=0;
  for(let y=Math.floor(h*.84);y<h*.94;y++){
    let previous=false,paired=false;
    for(const x of left){
      let edges=0,zones=0;
      for(let i=0,p=4*(y*w+x);i<span;i++,p+=4){
        const l=data[p+1];
        if(data[p+3]<170||l<68||Math.max(data[p],data[p+2])-l>35||Math.abs(data[p]-data[p+2])>45)continue;
        if(l-Math.min(data[p+1-d],data[p+1+d])<Math.min(38,l*.2))continue;
        edges++;zones|=1<<Math.floor(i*10/span);
      }
      let spread=0;
      for(;zones;zones&=zones-1)spread++;
      const dense=edges>=Math.max(6,span*.10)&&spread>=6;
      if(previous&&dense){paired=true;break}
      previous=dense;
    }
    run=paired?run+1:0;
    if(run>=needed){
      return {...clip({x:w*.035,y:y-run-h*.018,width:w*.20,height:h*.054},w,h),kind:'hud'};
    }
  }
}

export function findUids(image,find,recognize){
  const {width:w,height:h}=image,lines=find(image);
  const boxes=expandHud(image,lines,hudBands(image));
  const candidates=[];
  for(const l of lines){
    if(boxes.some(b=>l.x>=b.x&&l.y>=b.y&&l.x+l.width<=b.x+b.width))continue;
    if(l.num<7||l.uniform<7||l.width<l.height*4.5||l.width>l.height*15)continue;
    if(candidates.some(a=>Math.abs(l.y-a.y)<l.height*.45&&Math.abs(l.x-a.x)<l.width*.42))continue;
    candidates.push(l);
  }
  const rois=candidates.slice(0,6);
  for(const row of rois){
    const a=row.height;
    const roi=clip({x:row.x-a*.8,y:row.y-a*.5,width:row.width+a*1.6,height:a*2},w,h);
    const hits=recognize(image,roi,Math.max(.65,Math.min(5,38/a,1200/roi.width)),row.dark?'dark':true,7);
    for(const hit of hits){
      const pad=Math.max(7,Math.ceil(a*.55));
      const z=union(hit,row);
      boxes.push({...clip({x:z.x-pad,y:z.y-pad,width:z.width+2*pad,height:z.height+2*pad},w,h),kind:hit.kind});
    }
  }
  if(boxes.some(b=>b.kind==='hud')){
    const left=boxes.find(b=>b.kind==='hud'&&b.x<w*.25);
    const band=insetGuard(image);
    // With an existing left HUD, avoid masking detached menu/chat lines.
    if(band&&(!left||band.y+band.height*.8>=left.y)){
      boxes.push(band);
      if(!left)
        boxes.push({...clip({x:0,y:h*.925,width:w*.19,height:h*.075},w,h),kind:'hud'});
    }
  }
  return {boxes:mergeDetections(boxes),truncated:candidates.length>rois.length};
}
