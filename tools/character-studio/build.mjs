import {execFileSync} from 'node:child_process';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import { build as pack } from 'esbuild';
await build({configFile:'vite.character-studio.config.mjs'});
const dir='dist/character-studio';
const unified=process.env.VITE_ALAN_UNIFIED_V51==='1';
const gaussianV53=unified&&process.env.VITE_ALAN_GAUSSIAN_V53==='1';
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
if(unified){
 execFileSync(process.execPath,['apps/alan-v4-studio/bundle.mjs',dir+'/neural'],{stdio:'inherit'});
 execFileSync(process.execPath,['tools/character-studio/stage-identity-demo.mjs',dir,'--synthetic-only'],{stdio:'inherit'});
 const spark='tools/character-studio/spark-v51',viewer=dir+'/gaussian';
 await mkdir(viewer,{recursive:true});
 const source=gaussianV53?spark+'/v53':spark;
 for(const f of ['index.html','viewer.css',...(gaussianV53?['ply-worker.mjs','ply.mjs','spz.mjs']:[])])await copyFile(source+'/'+f,viewer+'/'+f);
 await pack({entryPoints:[source+'/spark-viewport.mjs'],outfile:viewer+'/viewer.mjs',format:'esm',platform:'browser',bundle:true,minify:true,legalComments:'eof'});
 await copyFile(spark+'/node_modules/@sparkjsdev/spark/LICENSE',viewer+'/LICENSE-Spark.txt');
 await copyFile(spark+'/node_modules/three/LICENSE',viewer+'/LICENSE-Three.txt');
}
const commit=process.env.GITHUB_SHA;
if(commit && !/^[0-9a-f]{40}$/.test(commit)) throw new Error('Invalid build provenance');
await writeFile(dir+'/build-info.json',JSON.stringify({studio:'alan-character-studio',version:gaussianV53?'5.3.0-alpha.1':unified?'5.1.0-alpha.1':'2.5.0-alpha.1',character:'11.3.0-g4',commit:commit??null})+'\n');
await writeFile(dir+'/_headers',`/private/*
  Cache-Control: private, no-store
  X-Content-Type-Options: nosniff
/downloads/*
  X-Content-Type-Options: nosniff
/*
  Referrer-Policy: same-origin
  X-Content-Type-Options: nosniff
`);
