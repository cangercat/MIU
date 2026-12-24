import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {landscape} from '../src/demo.mjs';
const require=createRequire(import.meta.url);
mkdirSync('.qa',{recursive:true});
const root=mkdtempSync(resolve('.qa/desktop-'));
const c=createCanvas(1920,1080),g=c.getContext('2d');
const write=(name,data)=>writeFileSync(join(root,name),data);
g.fillStyle='#162340';g.fillRect(0,0,c.width,c.height);write('negative.png',c.toBuffer('image/png'));
const art=[false,true].map(n=>{const a=createCanvas(c.width,c.height);landscape(a,n);return a});
const m=process.env.MIU_FPS?Number(process.env.MIU_FPS):30,n=m*5,cut=Math.round(n*.46);
const pos=i=>[80+Math.round(90*i/m)+(i>=cut?160:0),158+Math.round(46*Math.sin(i*30/m/32))+(i>=cut?176:0)];
const enc=spawn('ffmpeg',['-v','error','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080','-framerate',String(m),'-i','pipe:0','-c:v','libx264','-preset','ultrafast','-crf','15','-pix_fmt','yuv420p',join(root,'move.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']});
const exited=once(enc,'exit');
for(let i=0;i<n;i++){
 const [x,y]=pos(i);
 g.drawImage(art[+(i>=cut)],-100*i/n,0,2020,1080);
 g.save();g.scale(2,2);g.fillStyle='#132235';
 g.fillRect(x,y,202,44);g.fillRect(761,490,181,39);
 g.font='bold 20px Arial';g.fillStyle='white';g.fillText('UID 800112233',772,518);
 if(!i)write('picture.png',c.toBuffer('image/png'));
 g.font='bold 24px Arial';g.fillText('UID 800123456',x+10,y+30);g.restore();
 if(!enc.stdin.write(c.data()))await once(enc.stdin,'drain');
}
enc.stdin.end();assert.equal((await exited)[0],0);
write('inputs.json',JSON.stringify(['picture.png','negative.png','move.mp4'].map(name=>({name,path:join(root,name)}))));
execFileSync(require('electron'),[resolve('dist/desktop')],{env:{...process.env,MIU_CHECK_DIR:root},stdio:'inherit',timeout:180000,windowsHide:true});
const out=join(root,'input','MIU');
const files=readdirSync(out,{recursive:true}).map(s=>join(out,s));
const picture=files.find(p=>p.endsWith('.png')),movie=files.find(p=>/\.(mp4|webm)$/.test(p));
assert(picture&&movie,'Missing exports');assert.equal(files.filter(p=>p.endsWith('.png')).length,1);
g.drawImage(await loadImage(readFileSync(picture)),0,0);
const pixels=g.getImageData(1548,1008,280,28).data;
assert(pixels.every((p,i)=>p===(i%4===3?255:0)),'uncovered screenshot UID');
const raw=execFileSync('ffmpeg',['-v','error','-i',movie,'-vf','scale=960:540','-pix_fmt','gray','-f','rawvideo','pipe:1'],{maxBuffer:960*540*(n+4)});
assert.equal(raw.length,n*960*540);
let peak=0;
for(let i=0;i<n;i++){
 const [x,y]=pos(i),off=i*960*540;
 assert(raw[off+120*960+120]>18,'Background was lost');
 for(const [l,t,w,h] of [[x+8,y+10,177,23],[774,504,140,14]])
  for(let j=t;j<t+h;j++)for(let k=l;k<l+w;k++)peak=Math.max(peak,raw[off+j*960+k]);
 assert(peak<55,'uncovered at '+i+' peak '+peak);
}
const report=JSON.parse(readFileSync(join(root,'report.json')));
console.log('Desktop verified',n,'frames, peak gray',peak);
writeFileSync('.qa/desktop-report.json',JSON.stringify({report,peak,frames:n}));
