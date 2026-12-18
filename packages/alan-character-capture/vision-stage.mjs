// Run after Vite: node packages/alan-character-capture/vision-stage.mjs dist/character-studio [verified-model-directory]
// Optional model directory supports air-gapped builds. Neither directory is included in Git.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {VISION_ASSETS,VISION_SOURCE} from './pose.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const [stage,cache]=process.argv.slice(2);
if(!stage)throw Error('Missing character-studio build output path');
const root=resolve(stage,'vision'), pkg=dirname(fileURLToPath(import.meta.resolve('@mediapipe/tasks-vision')));
if(JSON.parse(await readFile(join(pkg,'package.json'),'utf8')).version!==VISION_SOURCE.version)throw Error('Vision version mismatch');
await mkdir(root,{recursive:true});
const files=[];
async function verified(file,buf,sha256){
  if(createHash('sha256').update(buf).digest('hex')!==sha256)throw Error('Unexpected SHA-256: '+file);
  await writeFile(join(root,file),buf);
  files.push({file,bytes:buf.length,sha256});
}
for(const f of ['vision-worker.mjs','pose.mjs'])await copyFile(join(here,f),join(root,f));
for(const f of ['LICENSE','NOTICE'])await copyFile(join(pkg,f),join(root,f+'.txt'));
await verified('vision_bundle.mjs',await readFile(join(pkg,'vision_bundle.mjs')),'17897aaa970254b67480e15e574a07eefff881b837e64e686e0b09ccd1db80e6');
await verified('vision_wasm_module_internal.js',await readFile(join(pkg,'wasm','vision_wasm_module_internal.js')),'046d9379701c7dfe637daa64abfa9a7202b5600ce1ea59a8fed86a57bb7a35e7');
for(const [id,s] of Object.entries(VISION_ASSETS)){
  const source=id==='wasm'?null:'https://storage.googleapis.com/mediapipe-models/'+s.family+'/'+s.file.slice(0,-5)+'/'+VISION_SOURCE.modelRevision+'/'+s.file;
  const buf=id==='wasm'?await readFile(join(pkg,'wasm',s.file)):cache?await readFile(join(cache,s.file)):
    (await promisify(execFile)('curl',['-fsS','--proto','=https','--max-time','90','--retry','2',source],{encoding:'buffer',maxBuffer:s.bytes+1})).stdout;
  if(buf.length!==s.bytes)throw Error('Vision asset length mismatch: '+s.file);
  await verified(s.file,buf,s.sha256);
  if(source)files.at(-1).source=source;
}
await writeFile(join(root,'manifest.json'),JSON.stringify({...VISION_SOURCE,files},null,2)+'\n');
console.log('Verified and staged local vision runtime:',files.length,'resources,',files.reduce((a,f)=>a+f.bytes,0),'bytes');
