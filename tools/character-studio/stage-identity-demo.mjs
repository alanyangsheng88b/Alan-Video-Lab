// Public source illustrations; release hosting is still set to owner-only.
import sharp from 'sharp';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [destination,legacy]=process.argv.slice(2);
if(!destination||!legacy)throw Error('Usage: node stage-identity-demo.mjs <static-root> <authorized canonical V2 chibi.webp | --synthetic-only>');
const target=resolve(destination,'demo');
await mkdir(target,{recursive:true});
if(legacy!=='--synthetic-only'){
 const data=await readFile(legacy);
 if(createHash('sha256').update(data).digest('hex')!=='b7509e2849e10e273382bda602cac3f3e98226274fc4e762cc4c5daa20fc5b40')
  throw Error('V2 demo differs from the actual shipped comparison image.');
 await writeFile(join(target,'chibi.webp'),data);
}
const root=new URL('./fixtures/identity/',import.meta.url);
for(const name of ['synthetic-hood','synthetic-short','synthetic-profile']){
 const svg=await readFile(new URL(name+'.svg',root));
 await sharp(svg).resize(480,825).webp({quality:94}).toFile(join(target,name+'.webp'));
}
