import {Input,BlobSource,VideoSampleSink,MP4,WEBM} from 'mediabunny';
const byId=id=>document.getElementById(id);
function attach(id,fn){
  const input=byId(id),out=byId(id+'Status');
  const say=(s,state='checking')=>{out.dataset.state=state;out.textContent=s};
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.disabled=true;
    say('正在本机检查…');
    try{
      if(file.size>64*1024*1024)return say('请选择本包示例的导出副本。','fail');
      await fn(file,say);
    }catch{
      say('无法读取，未完成检查。请核对文件类型，或用新版 Chrome 打开本页并回读同一文件。','fail');
    }finally{
      input.disabled=false;input.value='';
    }
  };
}
function drawing(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d',{willReadFrequently:true});
}
function dark(g,x,y,w,h,threshold){
  const pixels=g.getImageData(x,y,w,h).data;
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]!==255 || Math.max(pixels[i],pixels[i+1],pixels[i+2])>threshold)return false;
  }
  return true;
}
attach('png',async(file,say)=>{
  const image=new Image(),url=URL.createObjectURL(file);
  try{
    image.src=url;await image.decode();
    if(image.naturalWidth!==1600||image.naturalHeight!==900)return say('尺寸不符。请用「试用示例」导出原尺寸 PNG。','fail');
    const g=drawing(1600,900);
    g.drawImage(image,0,0);
    if(dark(g,725,190,28,25,40))return say('画面检查失败。背景可能也被遮住了。','fail');
    if(!dark(g,1440,863,128,11,0))return say('未通过。示例右下角的检查区域未完全遮住。','fail');
    say('通过 · 图片尺寸正确，右下角检查区域已填为不透明黑色。','ok');
  }finally{URL.revokeObjectURL(url)}
});
attach('movie',async(file,say)=>{
  const source=new Input({source:new BlobSource(file),formats:[MP4,WEBM]});
  try{
    const track=await source.getPrimaryVideoTrack();
    if(!track||track.displayWidth!==1920||track.displayHeight!==1080)return say('尺寸不符。请使用本包演示片的原尺寸导出副本。','fail');
    if(!await track.canDecode())return say('浏览器无法逐帧解码。请用新版 Chrome 打开本页再选择同一副本。','fail');
    const sink=new VideoSampleSink(track),g=drawing(960,540);
    let count=0,misses=0,first=-1,blank=0;
    for await(const frame of sink.samples()){
      try{
        if(count>=150||Math.abs(frame.timestamp-count/30)>.017)return say('帧数或时间轴不符。请检查是否选中相同演示片的导出副本。','fail');
        frame.draw(g,0,0,960,540);
        const x=80+3*count+(count>=75?172:0);
        const y=158+Math.round(46*Math.sin(count/32))+(count>=75?176:0);
        const fixed=dark(g,774,504,140,14,54);
        const moving=dark(g,x+8,y+10,177,23,54);
        if(!fixed||!moving){misses++;if(first<0)first=count}
        if(dark(g,420,80,50,30,16))blank++;
        if(++count%15===0)say('已检查 '+count+' / 150 帧。');
      }finally{frame.close()}
    }
    if(count!==150||blank)return say('检查未通过。帧数不足或背景异常，无法确认遮挡。','fail');
    if(misses)return say('未通过 · 共 '+misses+' 帧的检查区域没有完全遮住。请检查约 '+(first/30).toFixed(2)+' 秒处。','fail');
    say('通过 · 已解码 150 帧，固定和移动两处检查区域均已遮住。','ok');
  }finally{source.dispose()}
});
