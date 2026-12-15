import { build } from 'vite';
import { readFile,writeFile,copyFile,mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const dir=resolve(process.argv[2] ?? 'dist/character-sdk');
const entries=['core','assets','rig','timeline','viseme','export','command','director','acting','interaction','composer','library','tools'];
const refs=Object.fromEntries(entries.map(name=>[name,'packages/alan-character-'+name+'/index.mjs']));
refs.index='packages/alan-character-sdk/index.mjs';
await mkdir(dir,{recursive:true});
await build({
 configFile:false,publicDir:false,
 build:{
  outDir:dir,emptyOutDir:true,minify:false,
  lib:{entry:Object.fromEntries(Object.entries(refs).map(([k,v])=>[k,resolve(v)])),formats:['es'],fileName:(_format,name)=>name+'.mjs'},
  rollupOptions:{external:id=>/^three(?:\/|$)/.test(id),output:{chunkFileNames:'chunks/[name]-[hash].mjs'}}
 }
});
for(const [name,file] of Object.entries(refs)){
 let declaration=await readFile(file.replace(/\.mjs$/,'.d.mts'),'utf8');
 for(const target of entries)declaration=declaration.replaceAll('../alan-character-'+target+'/index.mjs','./'+target+'.mjs');
 declaration=declaration.replaceAll('../alan-character-sdk/index.mjs','./index.mjs');
 await writeFile(dir+'/'+name+'.d.mts',declaration);
}
await copyFile('LICENSE',dir+'/LICENSE');
await copyFile('node_modules/pinyin-pro/LICENSE',dir+'/LICENSE-pinyin-pro');
await copyFile('docs/alan-character-sdk.md',dir+'/README.md');
const exportsFor=name=>({types:'./'+name+'.d.mts',import:'./'+name+'.mjs'});
const pkg={name:'alan-character-sdk',version:'1.2.0',type:'module',license:'Apache-2.0',
 description:'Standalone Three.js runtime for authorized Alan character releases (assets not included).',
 main:'./index.mjs',types:'./index.d.mts',
 exports:{'.':exportsFor('index'),...Object.fromEntries(entries.map(name=>['./'+name,exportsFor(name)]))},
 peerDependencies:{three:'0.170.0','@types/three':'0.170.0'},peerDependenciesMeta:{'@types/three':{optional:true}}};
await writeFile(dir+'/package.json',JSON.stringify(pkg,null,2)+'\n');
