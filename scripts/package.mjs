import {zipSync,unzipSync} from 'fflate';
import {createHash} from 'node:crypto';
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const modulePaths=(folder,names)=>names.split(' ').map(name=>folder+'/'+name+'.mjs');
const docs=['README.md','README.en.md','LICENSE','docs/media/MIU-zh.srt','docs/media/MIU-en.srt','examples/MiuAction.cs',
  'examples/MiuClient.cs','examples/MiuClient.md','examples/miu_client.py','docs/screenshot-api.md',
  'docs/automatic.md','docs/integration.md','docs/compatibility.md','docs/verification.md','docs/video.png','docs/ranking.json','docs/samples.json','docs/measurements.json'];
const app=['dist/MIU.html','dist/MIU-Capture.html','dist/miu.js','dist/THIRD-PARTY.txt'];
const source=[...docs,'.gitignore','.gitattributes','.github/workflows/macos-check.yml','.github/workflows/windows-check.yml','package.json','package-lock.json','src/index.html','src/style.css',
  'tools/mac-check/start.html','tools/mac-check/check.mjs',
  'tests/fixtures/batch.png','tests/fixtures/uid.avif','tests/fixtures/uid.jxl','tests/fixtures/uid.bmp.gz',
  'src/capture.html','tests/screenshot.py','tests/client-timeout.py','tests/dotnet/MiuClient.Tests.csproj','tests/dotnet/Program.cs',
  ...modulePaths('src','app automatic browser capture-page chunks cli codec core demo engine formats images locale locate motion open review screenshot sdk video worker'),
  ...modulePaths('scripts','backup-page build bundle-backup desktop overlays package release'),
  ...modulePaths('desktop','bridge main pixels pixel-worker preview runner startup watch wire'),
  ...'preload.cjs processor.cjs processor.html process.js settings.html settings.js settings.css backup.js'.split(' ').map(f=>'desktop/'+f),
  ...modulePaths('tests','backup benchmark bundle capture-ui core.test desktop exercise interop ocr preview-browser preview.test public screenshot startup.test stream ui video watch.test window-capture window-fixture')];
const bridge=[...docs,...app,'dist/MIU-Check.html',...modulePaths('src','core formats open')];
function pack(name,files){
  const tree={};
  for(const f of files){
    const contents=read(f);
    assert(contents.length>0,f);
    const path=name==='MIU'?f.replace(/^dist\//,''):f;
    tree['MIU/'+path]=new Uint8Array(contents);
  }
  const path='dist/'+name+'.zip';
  write(path,zipSync(tree,{level:6}));
  const recovered=unzipSync(read(path));
  assert.deepEqual(Object.keys(recovered).sort(),Object.keys(tree).sort());
  for(const [k,v] of Object.entries(recovered))assert(Buffer.from(v).equals(tree[k]),k);
  console.log(name,files.length,'files verified');
  return path;
}
const artifacts=[...app,'dist/MIU-Check.html',pack('MIU-source',source),pack('MIU-integrations',bridge),pack('MIU',['dist/MIU.html','dist/MIU-Capture.html','dist/MIU-Check.html','dist/THIRD-PARTY.txt','LICENSE'])];
const sums=artifacts.map(path=>createHash('sha256').update(read(path)).digest('hex')+'  '+path.slice(5));
write('dist/SHA256SUMS.txt',sums.join('\n')+'\n');
