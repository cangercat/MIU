import {build} from 'esbuild';
import {readFileSync} from 'node:fs';

// Both versions must remain offline, including ZIP export and its license.
export async function backupScript(){
  const license=readFileSync('node_modules/fflate/LICENSE','utf8').replaceAll('\r','');
  const {outputFiles}=await build({
    entryPoints:['desktop/backup.js'],bundle:true,platform:'browser',format:'iife',
    target:'es2022',write:false,minify:true,banner:{js:'/*!\n'+license+'\n*/'}
  });
  return outputFiles[0].text;
}
