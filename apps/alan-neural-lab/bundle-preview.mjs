/** Usage: node apps/alan-neural-lab/bundle-preview.mjs ../repo (reporoot defaults to parent checkout). */
import {fileURLToPath} from 'node:url';
import {resolve,join,dirname} from 'node:path';
import {createRequire} from 'node:module';
const here=dirname(fileURLToPath(import.meta.url)),repo=process.argv[2]?resolve(process.argv[2]):resolve(here,'../..');
const require=createRequire(join(repo,'package.json')),{build}=require('esbuild');
await build({
 absWorkingDir:here,bundle:true,minify:true,format:'esm',platform:'browser',target:'es2020',
 nodePaths:[join(repo,'node_modules')],entryPoints:['neural/preview-source.mjs'],
 outfile:'neural/preview-webgl.mjs',legalComments:'eof'
});
