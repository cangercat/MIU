#!/usr/bin/env node
import {createRequire} from 'node:module';
import {readFile,writeFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {inspect,FILE_LIMIT} from './formats.mjs';
import {redact,VERSION} from './core.mjs';
import {createScanner} from './engine.mjs';
import {readFileSync} from 'node:fs';
import {decodeSpecial} from './codec.mjs';

const require=createRequire(import.meta.url);
const print=v=>process.stdout.write(JSON.stringify(v)+'\n');
const readLimited=async (file,max)=>{
  if((await stat(file)).size>max)throw new Error('FILE_SIZE');
  return readFile(file);
};
async function main(){
  const [cmd,path,...args]=process.argv.slice(2);
  if(cmd==='--version')return print({version:VERSION});
  if(!cmd||cmd==='--help'){
    console.log('miu-redact scan <image> [--corner]\nmiu-redact apply <image> <reviewed.json> <new.png> --reviewed');
    return;
  }
  const scan=cmd==='scan' && (args.length===0 || (args.length===1&&args[0]==='--corner'));
  const apply=cmd==='apply' && args.length===3 && args[2]==='--reviewed' && /\.png$/i.test(args[1]);
  if(!path||(!scan&&!apply))throw new Error('INVALID_ARGUMENTS');
  const raw=await readLimited(path,FILE_LIMIT);
  const {type}=inspect(new Uint8Array(raw));
  const hash=createHash('sha256').update(raw).digest('hex');
  const {loadImage,createCanvas,ImageData}=await import('@napi-rs/canvas');
  const special=await decodeSpecial(type,new Uint8Array(raw),key=>readFileSync(require.resolve('@jsquash/'+key+'/codec/dec/'+key+'_dec.wasm')));
  const image=special||await loadImage(raw),{width,height}=image;
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
  if(special)ctx.putImageData(new ImageData(new Uint8ClampedArray(special.data),width,height),0,0);
  else ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,width,height);
  if(scan){
    const sdk=await createScanner(require('tesseract.js-core/tesseract-core-lstm.js'),
      await readFile(require.resolve('tesseract.js-core/tesseract-core-lstm.wasm')),
      gunzipSync(await readFile(require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'))));
    try{print({...sdk.scan(pixels,{scope:args[0]?'corner':'full'}),sha256:hash})}
    finally{sdk.close()}
  }else{
    const report=JSON.parse((await readLimited(args[0],1024*1024)).toString('utf8').replace(/^\uFEFF/,''));
    if(report.sha256!==hash || report.width!==width || report.height!==height)
      throw new Error('IMAGE_MISMATCH');
    const result=redact(pixels,report.boxes);
    pixels.data.set(result.data);
    ctx.putImageData(pixels,0,0);
    await writeFile(args[1],canvas.toBuffer('image/png'),{flag:'wx'});
    print({version:VERSION,width,height,count:report.boxes.length,format:'png'});
  }
}
main().catch(e=>{
  const error=/^[A-Z_]+$/.test(e.code||'')?e.code:/^[A-Z_]+$/.test(e.message)?e.message:'PROCESSING_FAILED';
  process.stderr.write(JSON.stringify({error})+'\n');process.exitCode=1;
});
