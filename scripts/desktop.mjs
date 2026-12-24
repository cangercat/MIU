import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,cpSync,copyFileSync,renameSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadImage,createCanvas} from '@napi-rs/canvas';
const require=createRequire(import.meta.url);
const electron=require('electron');
const mac=process.platform==='darwin',pack=process.argv.includes('--package');
const stage=resolve('dist/desktop');
mkdirSync(stage,{recursive:true});
const icon=readFileSync('src/index.html','utf8').match(/<svg viewBox="0 0 40 40"[\s\S]*?<\/svg>/)[0]
 .replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('"38"','"256"');
const canvas=createCanvas(256,256);
canvas.getContext('2d').drawImage(await loadImage(Buffer.from(icon)),0,0,256,256);
writeFileSync(join(stage,'mark.png'),canvas.toBuffer('image/png'));
for(const file of ['main.mjs','runner.mjs','watch.mjs','preload.cjs','processor.cjs','processor.html','process.js','settings.html','settings.js','settings.css'])
 copyFileSync('desktop/'+file,join(stage,file));
for(const file of ['MIU.html','miu.js','THIRD-PARTY.txt'])copyFileSync('dist/'+file,join(stage,file));
copyFileSync('LICENSE',join(stage,'LICENSE'));
writeFileSync(join(stage,'package.json'),JSON.stringify({name:'miu-desktop',productName:'MIU',main:'main.mjs',
 version:JSON.parse(readFileSync('package.json')).version}));
if(!pack)copyFileSync('tests/exercise.mjs',join(stage,'exercise.mjs'));
if(pack){
 const name='MIU-'+(mac?'macOS':'Windows')+'-'+process.arch;
 const path=resolve('dist/'+name);
 const out=mac?join(path,'MIU.app'):path;
 if(!mac&&process.platform!=='win32')throw Error('Unsupported desktop OS');
 if(mac){
  mkdirSync(path,{recursive:true});
  execFileSync('ditto',[resolve(dirname(electron),'../..'),out]);
  const plist=join(out,'Contents/Info.plist');
  for(const [k,v] of Object.entries({CFBundleName:'MIU',CFBundleDisplayName:'MIU',CFBundleIdentifier:'com.cangercat.miu'}))
    execFileSync('plutil',['-replace',k,'-string',v,plist]);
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
