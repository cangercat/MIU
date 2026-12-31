import avif from '@jsquash/avif/codec/dec/avif_dec.js';
import jxl from '@jsquash/jxl/codec/dec/jxl_dec.js';
import {size} from './core.mjs';
const cache={};
export async function decodeSpecial(type,bytes,load){
  if(type==='image/bmp') {
    const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const width=d.getInt32(18,true),h=d.getInt32(22,true),height=Math.abs(h);
    size(width,height);
    const start=d.getUint32(10,true),stride=d.getUint16(28,true)/8;
    const row=Math.ceil(width*stride/4)*4;
    if(![3,4].includes(stride)||start+row*height>bytes.length)throw Error('BAD_BMP');
    const data=new Uint8ClampedArray(width*height*4);
    for(let y=0;y<height;y++){
      let p=start+row*(h<0?y:height-y-1);
      for(let x=0;x<width;x++,p+=stride){
        const q=4*(y*width+x);
        data[q]=bytes[p+2];data[q+1]=bytes[p+1];data[q+2]=bytes[p];data[q+3]=255;
      }
    }
    return {data,width,height};
  }
  if(type!=='image/jxl'&&type!=='image/avif')return null;
  const key=type.slice(6);
  try{
    const init=key==='avif'?avif:jxl;
    const decoder=await(cache[key]??=Promise.resolve(load(key)).then(wasmBinary=>init({wasmBinary,print(){},printErr(){}})));
    const out=key==='avif'?decoder.decode(bytes,8):decoder.decode(bytes);
    if(!out)throw Error('DECODE_FAILED');
    size(out.width,out.height);
    return out;
  }catch(e){delete cache[key];throw e}
}
