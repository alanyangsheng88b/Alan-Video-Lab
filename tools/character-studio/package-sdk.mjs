import { build } from 'vite';
import { readFile,writeFile,copyFile,mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const dir=resolve(process.argv[2] ?? 'dist/character-sdk');
await mkdir(dir,{recursive:true});
await build({
 configFile:false,publicDir:false,
 build:{
  outDir:dir,emptyOutDir:false,minify:false,
  lib:{entry:{index:resolve('packages/alan-character-sdk/index.mjs'),core:resolve('packages/alan-character-core/index.mjs'),assets:resolve('packages/alan-character-assets/index.mjs')},formats:['es'],fileName:(_format,name)=>name+'.mjs'},
  rollupOptions:{external:id=>/^three(?:\/|$)/.test(id),output:{chunkFileNames:'chunks/[name]-[hash].mjs'}}
 }
});
const declaration=await readFile('packages/alan-character-sdk/index.d.mts','utf8');
await writeFile(dir+'/index.d.mts',declaration.replaceAll('../alan-character-core/index.mjs','./core.mjs').replaceAll('../alan-character-assets/index.mjs','./assets.mjs'));
await copyFile('packages/alan-character-core/index.d.mts',dir+'/core.d.mts');
await copyFile('packages/alan-character-assets/index.d.mts',dir+'/assets.d.mts');
await copyFile('LICENSE',dir+'/LICENSE');
await copyFile('docs/alan-character-sdk.md',dir+'/README.md');
const pkg={name:'alan-character-sdk',version:'1.0.0',type:'module',license:'Apache-2.0',
 description:'Standalone Three.js runtime for authorized Alan character releases (assets not included).',
 main:'./index.mjs',types:'./index.d.mts',
 exports:{'.':{types:'./index.d.mts',import:'./index.mjs'},'./core':{types:'./core.d.mts',import:'./core.mjs'},'./assets':{types:'./assets.d.mts',import:'./assets.mjs'}},
 peerDependencies:{three:'0.170.0','@types/three':'0.170.0'},peerDependenciesMeta:{'@types/three':{optional:true}}};
await writeFile(dir+'/package.json',JSON.stringify(pkg,null,2)+'\n');
