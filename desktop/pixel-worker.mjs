import {parentPort as port} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {PNG} from 'pngjs';
import factory from 'tesseract.js-core/tesseract-core-lstm.js';
import {createScanner} from '../src/engine.mjs';
import {rules,appendDetections} from '../src/screenshot.mjs';
import {inspect} from '../src/formats.mjs';
import {redact,validate} from '../src/core.mjs';

let scanner;
async function scan(image){
  port.postMessage({phase:'scan'});
  try{
    scanner??=await createScanner(factory,readFileSync(join(__dirname,'ocr.wasm')),
      gunzipSync(readFileSync(join(__dirname,'eng.traineddata.gz'))));
    return scanner.scan(image,{scope:'auto'});
  }catch{throw Error('OCR_FAILED')}
  finally{port.postMessage({phase:'scanned'})}
}
function decode(api,bytes){
  if(api.format==='encoded'){
    const {type,width,height}=inspect(bytes);
    if(type!=='image/png')throw Error('UNSUPPORTED');
    try{
      const image=PNG.sync.read(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength));
      if(image.width!==width||image.height!==height)throw Error();
      return {width,height,data:image.data};
    }catch{throw Error('DECODE')}
  }
  const frame={width:api.width,height:api.height,data:bytes};
  validate(frame);
  if(api.format==='bgra'){
    for(let p=0;p<bytes.length;p+=4){
      const b=bytes[p];bytes[p]=bytes[p+2];bytes[p+2]=b;
    }
  }
  return frame;
}
port.on('message',async({api,bytes})=>{
  try{
    if(api.op==='prepare'){
      await scan({width:160,height:90,data:new Uint8Array(160*90*4)});
      port.postMessage({status:'ready'});return;
    }
    const image=decode(api,bytes),{data,width,height}=image;
    // Do not preserve invisible RGB from a fully transparent source pixel.
    for(let i=3;i<data.length;i+=4)if(!data[i])data[i-3]=data[i-2]=data[i-1]=0;
    const boxes=rules(api,width,height);
    if(api.mode!=='fixed')appendDetections(boxes,await scan(image));
    const output=redact(image,boxes);
    const buffer=PNG.sync.write({...output,data:Buffer.from(output.data.buffer)},
      {deflateLevel:2,filterType:1});
    const result={status:'masked',review:false,width,height,boxes,masks:boxes.length,bytes:buffer};
    port.postMessage(result,buffer.buffer.byteLength===buffer.length?[buffer.buffer]:[]);
  }catch(e){port.postMessage({error:e.message||'PROCESSING_FAILED'})}
});
port.postMessage({phase:'loaded'});
