import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {backupScript} from './bundle-backup.mjs';
const read=file=>readFile('desktop/'+file,'utf8');
const panel=(await read('settings.html')).match(/<section id="backup">[\s\S]*?<\/section>/)[0].replace('<details>','<details open>');
const css=await read('settings.css'),js=await backupScript();
const html=`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>雾喵 MIU · 备份核对</title>
<style>${css}header{max-width:820px;margin:auto}main{padding-top:32px}summary{font-size:18px!important}</style>
<header><b>雾喵 MIU</b><span class="spacer"></span><button id="en">EN</button></header><main>${panel}</main>
<script>${js}
document.getElementById('en').onclick=function(){const root=document.documentElement;root.lang=root.lang==='en'?'zh-CN':'en';this.textContent=root.lang==='en'?'中文':'EN'};
</script></html>`;
await mkdir('dist',{recursive:true});
await writeFile('dist/MIU-Check.html',html);
