import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import {pathToFileURL} from 'node:url';

// Only the caller controls the output directory, never a project, URL or upload.
export async function buildCharacter({dir='dist/character-studio',combined=false}={}){
await build({
 configFile:'vite.character-studio.config.mjs',build:{outDir:dir},
 base:combined?'/character-studio/':'/',
 ...(combined?{define:{
   'import.meta.env.VITE_ALAN_VIDEO_BUNDLE':'true',
   'import.meta.env.VITE_ALAN_AVATAR_GAUSSIAN_ONLY':'"0"'
 }}:{})
});
await mkdir(dir+'/avatar',{recursive:true});
await mkdir(dir+'/examples',{recursive:true});
await copyFile(dir+'/apps/alan-character-studio/index.html',dir+'/index.html');
await copyFile(dir+'/apps/alan-character-studio/index.html',dir+'/avatar/index.html');
await copyFile(dir+'/apps/alan-character-examples/index.html',dir+'/examples/index.html');
await mkdir(dir+'/portable',{recursive:true});
await mkdir(dir+'/capture-samples',{recursive:true});
await writeFile(dir+'/capture-samples/catalog.json','[]\n');
await copyFile(dir+'/apps/alan-character-examples/portable.html',dir+'/portable/index.html');
await rm(dir+'/apps',{recursive:true});
await copyFile('node_modules/pinyin-pro/LICENSE',dir+'/LICENSE-pinyin-pro.txt');
const commit=(combined?process.env.CF_PAGES_COMMIT_SHA:null)||process.env.GITHUB_SHA;
if(commit && !/^[0-9a-f]{40}$/i.test(commit)) throw new Error('Invalid build provenance');
await writeFile(dir+'/build-info.json',JSON.stringify({studio:'alan-character-studio',version:'2.5.0-alpha.1',character:'11.3.0-g4',commit:commit?.toLowerCase()??null})+'\n');
await writeFile(dir+'/_headers',`/private/*
  Cache-Control: private, no-store
  X-Content-Type-Options: nosniff
/downloads/*
  X-Content-Type-Options: nosniff
/*
  Referrer-Policy: same-origin
  X-Content-Type-Options: nosniff
`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await buildCharacter();
