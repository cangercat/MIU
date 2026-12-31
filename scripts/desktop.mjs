import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,cpSync,copyFileSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadImage,createCanvas} from '@napi-rs/canvas';
import {backupScript} from './bundle-backup.mjs';
import {build} from 'esbuild';
const require=createRequire(import.meta.url);
const electron=require('electron');
const version=JSON.parse(readFileSync('package.json')).version;
const mac=process.platform==='darwin',pack=process.argv.includes('--package');
const stage=resolve('dist/desktop');
mkdirSync(stage,{recursive:true});
await build({entryPoints:['desktop/pixel-worker.mjs'],platform:'node',format:'cjs',target:'node22',
  bundle:true,minify:true,legalComments:'none',outfile:join(stage,'pixels.cjs')});
copyFileSync('desktop/pixels.mjs',join(stage,'pixels.mjs'));
const icon=readFileSync('src/index.html','utf8').match(/<svg viewBox="0 0 40 40"[\s\S]*?<\/svg>/)[0]
 .replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('"38"','"256"');
const canvas=createCanvas(256,256);
canvas.getContext('2d').drawImage(await loadImage(Buffer.from(icon)),0,0,256,256);
writeFileSync(join(stage,'mark.png'),canvas.toBuffer('image/png'));
for(const file of ['main.mjs','runner.mjs','startup.mjs','watch.mjs','bridge.mjs','wire.mjs','preview.mjs','preload.cjs','processor.cjs','processor.html','process.js','settings.html','settings.js','settings.css'])
 copyFileSync('desktop/'+file,join(stage,file));
writeFileSync(join(stage,'backup.js'),await backupScript());
for(const file of ['MIU.html','miu.js','processor-sdk.js','THIRD-PARTY.txt'])copyFileSync('dist/'+file,join(stage,file));
for(const name of ['avif','jxl'])copyFileSync('node_modules/@jsquash/'+name+'/codec/dec/'+name+'_dec.wasm',join(stage,name+'.wasm'));
copyFileSync('node_modules/tesseract.js-core/tesseract-core-lstm.wasm',join(stage,'ocr.wasm'));
copyFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',join(stage,'eng.traineddata.gz'));
copyFileSync('LICENSE',join(stage,'LICENSE'));
writeFileSync(join(stage,'package.json'),JSON.stringify({name:'miu-desktop',productName:'MIU',main:'main.mjs',
 version}));
if(!pack)copyFileSync('tests/exercise.mjs',join(stage,'exercise.mjs'));
if(pack){
 const name='MIU-'+(mac?'macOS':'Windows')+'-'+process.arch;
 const path=resolve('dist/'+name);
 mkdirSync(path,{recursive:true});
 const out=mac?join(mkdtempSync(join(path,'stage-')),'MIU.app'):path;
 if(!mac&&process.platform!=='win32')throw Error('Unsupported desktop OS');
 if(mac){
  execFileSync('ditto',[resolve(dirname(electron),'../..'),out]);
  // Electron checks the executable name to decide whether this app is packaged.
  // Keep the executable, plist and helper bundle names consistent before signing.
  function brand(bundle,from,to,identifier){
    const contents=join(bundle,'Contents');
    renameSync(join(contents,'MacOS',from),join(contents,'MacOS',to));
    for(const [k,v] of Object.entries({CFBundleName:to,CFBundleDisplayName:to,
      CFBundleExecutable:to,CFBundleIdentifier:identifier,CFBundleShortVersionString:version,CFBundleVersion:version}))
      execFileSync('plutil',['-replace',k,'-string',v,join(contents,'Info.plist')]);
  }
  const id='com.cangercat.miu';
  brand(out,'Electron','MIU',id);
  for(const type of ['','GPU','Plugin','Renderer']){
    const suffix=' Helper'+(type?' ('+type+')':'');
    const from='Electron'+suffix,to='MIU'+suffix;
    const helpers=join(out,'Contents/Frameworks'),bundle=join(helpers,to+'.app');
    renameSync(join(helpers,from+'.app'),bundle);
    brand(bundle,from,to,id+'.helper'+(type?'.'+type.toLowerCase():''));
  }
 }else{
  cpSync(dirname(electron),out,{recursive:true});
  renameSync(join(out,'electron.exe'),join(out,'MIU.exe'));
 }
 const target=join(out,mac?'Contents/Resources/app':'resources/app');
 cpSync(stage,target,{recursive:true,filter:s=>!s.endsWith('exercise.mjs')});
 if(mac){
  execFileSync('codesign',['--force','--deep','--sign','-',out]);
  execFileSync('codesign',['--verify','--deep',out]);
  execFileSync('ditto',['-c','-k','--sequesterRsrc','--keepParent',out,path+'.zip']);
 }else execFileSync('tar.exe',['-a','-c','-f',name+'.zip',name],{cwd:resolve('dist')});
 console.log(path+'.zip');
}
