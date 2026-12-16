import {fileURLToPath} from 'node:url';
import {resolve, dirname, join} from 'node:path';
import {mkdir, copyFile} from 'node:fs/promises';
import {build} from 'esbuild';
const here=dirname(fileURLToPath(import.meta.url));
const out=resolve(process.argv[2] ?? join(here,'../../dist/alan-v4-studio'));
await mkdir(out,{recursive:true});
for(const file of ['index.html','studio-neural.css','studio-neural.mjs','worker-client.mjs']) {
  await copyFile(join(here,'neural',file),join(out,file));
}
await build({absWorkingDir:here,bundle:true,minify:true,format:'esm',platform:'browser',target:'es2020',
  entryPoints:['neural/preview-source.mjs'],outfile:join(out,'preview-webgl.mjs'),legalComments:'eof'});
