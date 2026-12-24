import {candidates,mergeDetections,MAX_BOXES,validate,VERSION} from './core.mjs';
import {expandHud,findUids,hudBands,lineFinder} from './locate.mjs';

// A small, explicit memory boundary around the LSTM-only Tesseract build.
export async function createScanner(factory,wasmBinary,language) {
  const m=await factory({wasmBinary,print(){},printErr(){}});
  m.FS.writeFile('/eng.traineddata',language);
  const api=new m.TessBaseAPI();
  if(api.Init('/','eng',1)!==0)throw new Error('OCR_INIT');
  api.SetVariable('classify_enable_learning','0');
  const find=lineFinder();
  function recognize(image,rect,scale,bright,mode=11) {
    const width=Math.max(1,Math.floor(rect.width*scale)),height=Math.max(1,Math.floor(rect.height*scale));
    const ptr=m._malloc(width*height);
    if(!ptr)throw new Error('OCR_MEMORY');
    try{
      const dst=m.HEAPU8, data=image.data;
      const d=Math.max(3,Math.round(6/scale))*4;
      const light=q=>data[q+1]>166&&data[q+3]>180;
      // Avoid passing image URLs, names or raw text outside this worker.
      for(let j=0;j<height;j++){
        const row=((rect.y+Math.floor(j/scale))*image.width+rect.x)*4;
        for(let i=0;i<width;i++){
          const p=row+Math.floor(i/scale)*4;
          const gray=(data[p]*77+data[p+1]*150+data[p+2]*29)>>8;
          const value=data[p+3]===255 ? gray : Math.round(gray*data[p+3]/255);
          if(bright==='dark'){
            // Keep dark glyphs on bright UI panels. Do not turn the entire
            // background of a dark game scene into one giant ink block.
            const edge=light(p-d)||light(p+d)||light(p-d*image.width)||light(p+d*image.width);
            dst[ptr+j*width+i]=edge&&value<126?Math.min(255,Math.max(0,4*(value-61))):255;
          }else dst[ptr+j*width+i]=bright?Math.max(0,Math.min(255,(232-value)*4)):value;
        }
      }
      api.SetImage(ptr,width,height,1,width);
      api.SetSourceResolution(160);
      api.SetPageSegMode(mode);
      const tsv=api.GetTSVText(0);
      return candidates(tsv,rect,scale,image.width,image.height);
    } finally {
      api.Clear();m._free(ptr);
    }
  }
  return {
    scan(image,options={}) {
      validate(image);
      const {width:w,height:h}=image;
      const scope=options.scope??'full';
      if(scope==='auto'){
        const detected=findUids(image,find,recognize);
        return {version:VERSION,width:w,height:h,scope,boxes:detected.boxes.slice(0,MAX_BOXES),
          truncated:detected.truncated||detected.boxes.length>MAX_BOXES,needsReview:true};
      }
      if(!['full','corner'].includes(scope))throw new RangeError('INVALID_SCOPE');
      const x=Math.floor(w*.55), y=Math.floor(h*.85), roi={x,y,width:w-x,height:h-y};
      const zoom=Math.min(3.5,1800/roi.width,650/roi.height);
      const hits=recognize(image,roi,zoom,true);
      if(!hits.some(b=>b.kind==='uid'))hits.push(...recognize(image,roi,zoom,false));
      if(scope==='full'){
        const scale=Math.min(2.2,2560/Math.max(w,h),Math.sqrt(3600000/(w*h)));
        const frame={x:0,y:0,width:w,height:h};
        hits.push(...recognize(image,frame,scale,true));
        hits.push(...recognize(image,frame,scale,'dark'));
      }
      // OCR can return no tokens for a clearly visible line of small HUD text.
      // Use the automatic scanner's shape cues for uncovered corners only.
      // Keep these as suggestions that still require confirmation.
      const missing=hudBands(image).filter(b=>
        (scope==='full'||b.x>=x)&&!hits.some(a=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y+a.height>b.y)
      );
      if(missing.length){
        for(const b of expandHud(image,find(image),missing))hits.push({...b,kind:'partial'});
      }
      const all=mergeDetections(hits);
      return {version:VERSION,width:w,height:h,scope,boxes:all.slice(0,MAX_BOXES),
        truncated:all.length>MAX_BOXES,needsReview:true};
    },
    close(){api.End();m.destroy(api)}
  };
}
