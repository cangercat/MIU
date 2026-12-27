import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync as read,writeFileSync as write,copyFileSync as copy,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {zipSync,unzipSync} from 'fflate';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const sha=data=>createHash('sha256').update(data);
const workflow='.github/workflows/macos-check.yml';
// Regenerate a known, synthetic clip and validate the actual downloaded output.
execFileSync(process.execPath,['tests/video.mjs'],{
  env:{...process.env,MIU_TEST_WIDTH:'1920',MIU_TEST_RATE:'30',MIU_TEST_FORMAT:'mp4',MIU_TEST_SCENE:'cut'},
  stdio:'inherit',windowsHide:true
});
execFileSync('ffmpeg',['-nostdin','-v','error','-y','-i','.qa/motion-1920-30-cut.mp4',
  '-an','-c:v','copy','-movflags','+faststart','dist/MIU-demo.mp4'],{windowsHide:true});
copy('.qa/output-1920-30-cut-mute.mp4','dist/MIU-demo-redacted.mp4');
copy(workflow,'dist/macos-check.yml');
const dir='tools/mac-check/';
const bundle=await build({entryPoints:[dir+'check.mjs'],format:'iife',platform:'browser',bundle:true,write:false,
  minify:true,target:['safari16','chrome115'],legalComments:'none',charset:'utf8'});
const js=bundle.outputFiles[0].text.trim().replace(/<\/script/gi,'<\\/script');
const html=read(dir+'start.html','utf8').replace('APP_HASH',sha(js).digest('base64')).replace('APP_JS',()=>js);
const root='MIU-Mac/';
const tree=Object.fromEntries(['MIU.html','MIU-demo.mp4','THIRD-PARTY.txt','macos-check.yml'].map(f=>[root+f,read('dist/'+f)]));
tree[root+'Start.html']=Buffer.from(html);
tree[root+'LICENSE']=read('LICENSE');
tree[root+'README.txt']=Buffer.from('请解压全部文件，用 Mac 的 Chrome 和 Safari 分别打开 Start.html。无需安装依赖，文件留在本机。\nmacos-check.yml 是可选的 GitHub Actions 工作流，离线测试无需使用。\n');
const kit='MIU-Mac-check.zip';
write('dist/'+kit,zipSync(tree,{level:6}));
const disk=unzipSync(read('dist/'+kit));
assert.deepEqual(Object.keys(disk).sort(),Object.keys(tree).sort());
for(const [name,bytes] of Object.entries(disk))assert(Buffer.from(bytes).equals(tree[name]),name);
const assets=['MIU.html','MIU-Capture.html','MIU-Check.html','MIU.zip','MIU-integrations.zip',kit,'MIU-demo.mp4','MIU-demo-redacted.mp4',
  'MIU-source.zip','miu.js','THIRD-PARTY.txt'];
await import('./overlays.mjs');
assets.push('MIU-OBS.zip');
for(const name of ['MIU-macOS-x64.zip','MIU-macOS-arm64.zip','MIU-Windows-x64.zip','MIU-Windows-arm64.zip']){
  if(existsSync('dist/'+name))assets.push(name);
}
const hashes=assets.map(name=>sha(read('dist/'+name)).digest('hex')+'  '+name);
write('dist/SHA256SUMS.txt',hashes.join('\n')+'\n');
console.log('Verified the Mac kit and wrote checksums for '+assets.length+' files.');
