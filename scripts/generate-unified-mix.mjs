// Export exactly the two projects authored by the editor library, without HTTP.
// Usage: node scripts/generate-unified-mix.mjs <output-directory>
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createUnifiedMix} from '../src/unified-mix.mjs';

const folder=process.argv[2];
if(!folder||process.argv.length!==3)throw Error('Usage: node scripts/generate-unified-mix.mjs <output-directory>');
const packet=JSON.parse(await readFile(new URL('../public/sculta-examples/gan.json',import.meta.url),'utf8'));
await mkdir(folder,{recursive:true});
for(const layout of ['landscape','portrait']){
 const project=await createUnifiedMix(layout,{packet});
 const file=join(folder,'unified-'+layout+'.json');
 await writeFile(file,JSON.stringify(project),{flag:'wx'});
 console.log(file);
}
