import {mkdirSync,writeFileSync} from 'node:fs';
import {zipSync} from 'fflate';
import {corner} from '../src/core.mjs';
// Local browser sources for streams. Transparent, no scripts and no network.
const files={};
const area=corner(1920,1080);
mkdirSync('dist/OBS',{recursive:true});
for(const [name,sides] of [['Genshin',['right']],['StarRail',['left']],['Both',['right','left']]]){
 const html='<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'"><title>MIU · '+name+'</title>'+
  '<style>html,body{background:transparent;margin:0;overflow:hidden}div{position:fixed;bottom:0;width:max('+100*area.width/1920+'vw,31vh);height:8vh;background:black}</style></head><body>'+
  sides.map(s=>'<div style="'+s+':0"></div>').join('')+'</body></html>';
 const file='MIU-'+name+'.html';
 files[file]=new TextEncoder().encode(html);
 writeFileSync('dist/OBS/'+file,html);
}
files['README.txt']=new TextEncoder().encode([
 'MIU · OBS','',
 '在场景中添加浏览器源并勾选本地文件。选择 Genshin（右下）、StarRail（左下）或 Both（左右下角）。',
 '宽高设为游戏源的宽高，放在游戏源上方并对齐。开播前请检查预览和录制结果。',
 '这是固定黑框，不会跟踪直播画面中的移动 UID。','',
 'In OBS, add a Browser source, enable Local file and choose Genshin (bottom right), StarRail (bottom left) or Both.',
 'Match the game source dimensions and position. Place the mask above it. Check a test recording before streaming.',
 'These are fixed overlays. They do not track moving IDs in live video.'
].join('\r\n'));
writeFileSync('dist/MIU-OBS.zip',zipSync(files));
