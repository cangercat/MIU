#!/usr/bin/env node
// The external action passes only specific local files. No folder or upload API.
import {createServer} from 'node:http';
import {stat,readFile} from 'node:fs/promises';
import {basename,extname,resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspect,FILE_LIMIT} from './formats.mjs';
const movieTypes={'.mp4':'video/mp4','.m4v':'video/mp4','.mov':'video/quicktime','.webm':'video/webm'};

export async function handoff(files,{timeout=90000}={}){
  if(!files.length||files.length>50)throw Error('Select 1–50 images or a single video.');
  let total=0;
  const pages=[];
  for(const path of files) {
    if(process.platform==='win32'&&/^[\\/]{2}/.test(path))throw Error('Use local files.');
    const info=await stat(path);
    const video=movieTypes[extname(path).toLowerCase()];
    if(!info.isFile() || (video?files.length!==1||info.size>64*1024*1024:info.size>FILE_LIMIT) || (total+=info.size)>96*1024*1024)
      throw Error('Select up to 96 MB of still images or a single clip up to 64 MB.');
    const bytes=await readFile(path);
    if(bytes.length!==info.size)throw Error('File changed.');
    if(video && (bytes.length<16 || (video==='video/webm'?bytes.readUInt32BE(0)!==0x1a45dfa3:
        !['ftyp','moov','mdat','wide','free'].includes(bytes.toString('ascii',4,8)))))throw Error('Invalid container.');
    const type=video||inspect(bytes).type;
    pages.push({name:basename(path),type,contents:bytes.toString('base64')});
  }
  const app=await readFile(new URL('../dist/MIU.html',import.meta.url),'utf8');
  // Untrusted names remain JSON, outside the executable script and the markup.
  const payload=JSON.stringify(pages).replaceAll('<','\\u003c').replaceAll('&','\\u0026');
  const html=app.replace('<body>',()=>'<body><template id="incoming">'+payload+'</template>');
  const secret='/'+randomBytes(24).toString('hex');
  let timer,host,served=false;
  const server=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store, private');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Connection','close');
    if(served||req.url!==secret||req.method!=='GET'||req.headers.host!==host){
      res.writeHead(404);res.end();return;
    }
    served=true;
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.end(html,()=>{clearTimeout(timer);server.close()});
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
  host='127.0.0.1:'+server.address().port;
  timer=setTimeout(()=>{server.close();server.closeAllConnections()},timeout);
  timer.unref();
  return {url:'http://'+host+secret,close(){clearTimeout(timer);server.close();server.closeAllConnections()}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const session=await handoff(process.argv.slice(2));
    const [cmd,...args]=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler',session.url]:
      [process.platform==='darwin'?'open':'xdg-open',session.url];
    const child=spawn(cmd,args,{windowsHide:true,stdio:'ignore',shell:false});
    child.once('error',()=>{session.close();console.error('Could not open the default browser.');process.exitCode=1});
    child.unref();
  }catch{console.error('MIU: supply 1–50 local images up to 96 MB total, or one video up to 64 MB.');process.exitCode=1}
}
