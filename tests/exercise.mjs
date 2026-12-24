import {join} from 'node:path';
import {readFile,writeFile,stat,mkdir,copyFile,readdir} from 'node:fs/promises';
import {Inbox} from './watch.mjs';

export async function exercise(run,root){
  const source=join(root,'input');
  const reports=[];
  await mkdir(source,{recursive:true});
  const list=JSON.parse(await readFile(join(root,'inputs.json'),'utf8'));
  let finish;
  const done=new Promise(r=>finish=r);
  const box=new Inbox({delay:240,history:join(root,'history.json'),
    run:async(entry,options,signal)=>{
      const before=Date.now();
      const result=await run(entry,options,signal);
      reports.push({name:entry.name,ms:Date.now()-before,stats:result.stats,masks:result.masks,ext:result.ext,review:result.review});
      return result;
    },
    notify:r=>{
      if(['saved','review','error','miss','limit'].includes(r.state)){
        console.log(r.name,r.state);
        if(r.state==='error')process.exitCode=1;
        if(--remaining===0)finish()
      }
    }});
  let remaining=list.length;
  await box.init();
  await box.configure({enabled:true,profile:'auto',mode:'auto',folders:[{dir:source,since:0}]});
  for(const f of list)await copyFile(f.path,join(source,f.name));
  await done;box.stop();
  await writeFile(join(root,'report.json'),JSON.stringify(reports));
  console.log('Desktop auto',JSON.stringify(reports));
  if(reports.length!==list.length-1)throw Error('unexpected results');
}
