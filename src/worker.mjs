import {gunzipSync} from 'fflate';
import {createScanner} from './engine.mjs';

function decode(text){
  const raw=atob(text),a=new Uint8Array(raw.length);
  for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i);
  return a;
}
let scanner;
self.onmessage=async ({data})=>{
  const {id,image,options}=data;
  try{
    scanner??=EMBED_WASM===null
      ?createScanner(self.TesseractCore,data.weights.wasm,data.weights.language)
      :createScanner(self.TesseractCore,decode(EMBED_WASM),gunzipSync(decode(EMBED_ENG)));
    const response=(await scanner).scan(image,options);
    self.postMessage({id,response});
  }catch{
    self.postMessage({id,error:'OCR_FAILED'});
  }
};
