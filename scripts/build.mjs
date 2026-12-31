import {build} from 'esbuild';
import {readFileSync as read,mkdirSync,writeFileSync as write,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {VERSION} from '../src/core.mjs';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const text=p=>read(p,'utf8').replace(/\r\n/g,'\n');
const base='node_modules/tesseract.js-core/';
const mit=text('node_modules/fflate/LICENSE');
const model='node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz';
const notices=[
  'pngjs 7.0.0 · https://github.com/pngjs/pngjs',text('node_modules/pngjs/LICENSE'),
  'Mediabunny · https://github.com/Vanilagy/mediabunny · MPL-2.0 · source version '+JSON.parse(text('node_modules/mediabunny/package.json')).version,
  text('node_modules/mediabunny/LICENSE'),
  'Tesseract.js Core 6.0.0 · https://github.com/naptha/tesseract.js-core · Apache-2.0',
  'English fast model · https://github.com/tesseract-ocr/tessdata_fast · Apache-2.0',
  text(base+'LICENSE'),
  '@tesseract.js-data/eng 1.0.0 · https://github.com/naptha/tessdata',
  mit.replace('2023 Arjun Barrett','Balearica and contributors'),
  'fflate 0.8.2 · https://github.com/101arrowz/fflate',mit,
];
for(const pkg of ['jxl','avif']){
  const dir='node_modules/@jsquash/'+pkg+'/';
  if(existsSync(dir+'package.json')){
    const p=JSON.parse(text(dir+'package.json'));
    notices.push(p.name+' '+p.version+' · https://github.com/jamsinclair/jSquash · '+p.license);
    for(const path of ['LICENSE','LICENSE.md','codec/LICENSE','codec/LICENSE.txt','codec/dec/LICENSE'])if(existsSync(dir+path))notices.push(text(dir+path));
  }
}
mkdirSync('dist',{recursive:true});
const credits=notices.join('\n\n');
write('dist/THIRD-PARTY.txt',credits);
const encode=p=>read(p).toString('base64');
const pack=async (entry,defs={},extra={})=>{
  const result=await build({entryPoints:[entry],platform:'browser',target:['safari16','chrome105','firefox110'],
    bundle:true,minify:true,legalComments:'none',write:false,format:'iife',charset:'utf8',
    define:{'import.meta.url':'"file:///miu/"',...Object.fromEntries(Object.entries(defs).map(([k,v])=>[k,JSON.stringify(v)]))},...extra});
  return result.outputFiles[0].text.trim();
};
const core=text(base+'tesseract-core-lstm.js')+'\n';
const worker=core+await pack('src/worker.mjs',{EMBED_WASM:encode(base+'tesseract-core-lstm.wasm'),EMBED_ENG:encode(model)});
const defines={EMBED_WORKER:worker,EMBED_JXL:encode('node_modules/@jsquash/jxl/codec/dec/jxl_dec.wasm'),EMBED_AVIF:encode('node_modules/@jsquash/avif/codec/dec/avif_dec.wasm'),LOCAL_ASSETS:false};
// Only the desktop processor has a private binary asset channel. The browser
// SDK and single-file pages stay entirely self-contained.
const localWorker=core+await pack('src/worker.mjs',{EMBED_WASM:null,EMBED_ENG:null});
const processor=await pack('src/sdk.mjs',{EMBED_WORKER:localWorker,EMBED_JXL:null,EMBED_AVIF:null,LOCAL_ASSETS:true},{globalName:'MIU'});
write('dist/processor-sdk.js',processor+'\n');
const app=(await pack('src/app.mjs',defines)).replace(/<\/script/gi,'<\\/script');
const sdk=await pack('src/sdk.mjs',defines,{globalName:'MIU'});
write('dist/miu.js',sdk+'\n');
const html=text('src/index.html')
  .replace('APP_VERSION',VERSION)
  .replace('APP_HASH',createHash('sha256').update(app).digest('base64'))
  .replace('APP_STYLE',()=>text('src/style.css'))
  .replace('NOTICES_TEXT',()=>('MIU\n'+text('LICENSE')+'\n\n'+credits).replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('APP_SCRIPT',()=>app);
if(VERSION!==JSON.parse(text('package.json')).version)throw Error('Release version mismatch');
write('dist/MIU.html',html);
const capture=(await pack('src/capture-page.mjs',defines)).replace(/<\/script/gi,'<\\/script');
write('dist/MIU-Capture.html',text('src/capture.html')
  .replace('APP_VERSION',VERSION)
  .replace('MIU_ICON',text('src/index.html').match(/<svg viewBox="0 0 40 40"[\s\S]*?<\/svg>/)[0])
  .replace('APP_HASH',createHash('sha256').update(capture).digest('base64'))
  .replace('NOTICES_TEXT',()=>('MIU\n'+text('LICENSE')+'\n\n'+credits).replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('APP_SCRIPT',()=>capture));
console.log('MIU.html '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB');
