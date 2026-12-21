import {size} from './core.mjs';
export const FILE_LIMIT=32*1024*1024;

// Reject documents, animations and excessive dimensions before decoding pixels.
export function inspect(bytes) {
  if(bytes.length>FILE_LIMIT || bytes.length<20)throw Error('FILE_SIZE');
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
  function valid(type,w,h){size(w,h);return {type,width:w,height:h}}
  if(tag(4)==='ftyp'&&tag(8)==='avif'){
    let dims;
    for(let p=12;p+15<bytes.length;p++){
      if(bytes[p]===105&&tag(p)==='ispe'){
        const w=d.getUint32(p+8),h=d.getUint32(p+12);
        size(w,h);dims={type:'image/avif',width:w,height:h};
      }
    }
    if(!dims)throw Error('UNSUPPORTED');
    return dims;
  }
  if(d.getUint16(0)===0xff0a || (d.getUint32(0)===12&&tag(4)==='JXL ')){
    let off=0;
    if(tag(4)==='JXL '){
      for(let p=12;p+9<bytes.length;){
        const len=d.getUint32(p),type=tag(p+4);
        if(type==='jxlc'||type==='jxlp'){off=p+8+(type==='jxlp'?4:0);break}
        if(len<8)break;
        p+=len;
      }
    }
    if(d.getUint16(off)!==0xff0a)throw Error('UNSUPPORTED');
    let pos=(off+2)*8;
    function bits(n){
      if(pos+n>bytes.length*8)throw Error('BAD_HEADER');
      let out=0;
      for(let i=0;i<n;i++,pos++)out+=((bytes[pos>>3]>>(pos&7))&1)*2**i;
      return out;
    }
    const small=bits(1),dim=()=>small?(bits(5)+1)*8:bits([9,13,18,30][bits(2)])+1;
    const h=dim(),r=bits(3),w=r?Math.floor(h*[0,1,1.2,4/3,1.5,16/9,1.25,2][r]):dim();
    return valid('image/jxl',w,h);
  }
  if(d.getUint16(0)===0x424d && d.getUint32(14,true)>=40){
    if(![24,32].includes(d.getUint16(28,true))||d.getUint32(30,true)!==0)throw Error('UNSUPPORTED');
    return valid('image/bmp',d.getInt32(18,true),Math.abs(d.getInt32(22,true)));
  }
  if(d.getUint32(0)===0x89504e47 && d.getUint32(4)===0x0d0a1a0a && tag(12)==='IHDR'){
    for(let p=8;p+8<bytes.length;p+=d.getUint32(p)+12){
      if(tag(p+4)==='acTL')throw Error('ANIMATED');
      if(tag(p+4)==='IDAT')break;
    }
    return valid('image/png',d.getUint32(16),d.getUint32(20));
  }
  if(d.getUint16(0)===0xffd8) {
    for(let p=2;p+8<bytes.length;){
      if(bytes[p++]!==255)break;
      while(bytes[p]===255)p++;
      const k=bytes[p++];
      if(k===0xda||k===0xd9)break;
      if(k>=0xc0&&k<=0xcf&&![0xc4,0xc8,0xcc].includes(k))
        return valid('image/jpeg',d.getUint16(p+5),d.getUint16(p+3));
      const n=d.getUint16(p);
      if(n<2)break;
      p+=n;
    }
  }
  if(tag(0)==='RIFF'&&tag(8)==='WEBP'){
    const mode=tag(12);
    if(mode==='VP8X'){
      if(bytes[20]&2)throw Error('ANIMATED');
      const u24=i=>bytes[i]+bytes[i+1]*256+bytes[i+2]*65536;
      return valid('image/webp',u24(24)+1,u24(27)+1);
    }
    if(mode==='VP8L') {
      const packed=d.getUint32(21,true);
      return valid('image/webp',1+(packed&0x3fff),1+((packed>>>14)&0x3fff));
    }
    if(mode==='VP8 ')return valid('image/webp',d.getUint16(26,true)&0x3fff,d.getUint16(28,true)&0x3fff);
  }
  throw Error('UNSUPPORTED');
}
