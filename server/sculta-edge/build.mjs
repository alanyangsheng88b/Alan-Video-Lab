// SPDX-License-Identifier: GPL-3.0-or-later
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {copyFile,mkdir,readFile,realpath,writeFile} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const [output,projectId,front,candidate,appSha]=process.argv.slice(2);
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const exactOrigin=front&&new URL(front);
if(!output||!/^appgprj_[a-z0-9]+$/.test(projectId??'')||!exactOrigin||
  exactOrigin.protocol!=='https:'||exactOrigin.origin!==front||!/^[a-f0-9]{40}$/.test(appSha??'')){
 throw Error('Usage: node server/sculta-edge/build.mjs NEW_EXTERNAL_DIRECTORY PROJECT_ID HTTPS_FRONTEND_ORIGIN SCULTA_INSTALLED_PACKAGE SOURCE_SHA');
}
const out=resolve(output),rel=relative(root,out);
if(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep))throw Error('Output must be outside the public app checkout');
const pkg=await realpath(candidate??join(root,'server/sculta/node_modules/sculta-3d'));
const meta=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
const wasm=join(pkg,'wasm/sculta.wasm');
const edge=join(pkg,'lib/edge.mjs'),licenseFile=join(pkg,'LICENSE');
const shaFile=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
const [integrity,glue,notice]=await Promise.all([wasm,edge,licenseFile].map(shaFile));
if(meta.name!=='sculta-3d'||meta.version!=='0.4.6'||meta.license!=='GPL-3.0-or-later'||
  integrity!=='ecc2059dc9b40a2a5a0be4de0147a12227dbd45405714ecfccac6bb23f4513d3'||
  glue!=='4c73b5e9549e013d5504ea6e3fe70de6c7cf0b5a159bd4196a613e59f2d7ee1f'||
  notice!=='3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986')throw Error('Unexpected engine bytes or metadata');
await mkdir(out,{mode:0o700});await mkdir(join(out,'.openai'));await mkdir(join(out,'server'));
await writeFile(join(out,'.openai/hosting.json'),JSON.stringify({project_id:projectId})+'\n');
await copyFile(wasm,join(out,'server/sculta.wasm'));
const quote=JSON.stringify;
const src=`
 import wasm from "./sculta.wasm";
 import { loadSculta } from ${quote(edge)};
 import { createCadWorker } from ${quote(join(root,'server/sculta-edge/api.mjs'))};
 import { compileScultaRequest } from ${quote(join(root,'src/sculta-model.mjs'))};
 const service=createCadWorker({frontendOrigin:${quote(front)},compile:compileScultaRequest,loadEngine:()=>loadSculta(wasm)});
 const provenance={
  engine:"sculta-3d@0.4.6",
  license:"GPL-3.0-or-later",
  wasmSha256:${quote(integrity)},
  upstreamSource:"https://github.com/wrong-nebula/sculta/tree/c2d1aa94b5be42c4445678d0114efd30eaaed51a",
  serviceSource:${quote("https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/"+appSha+"/server/sculta-edge")},
  validationSource:${quote("https://github.com/alanyangsheng88b/Alan-Video-Lab/blob/"+appSha+"/server/sculta/checks.mjs")},
  compilerSource:${quote("https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/"+appSha+"/src")}
 };
 const COPYING=${quote(await readFile(licenseFile,'utf8'))};
 export default {fetch(request){
  const path=new URL(request.url).pathname;
  if(request.method==="GET"&&path==="/about")return Response.json(provenance,{headers:{"Cache-Control":"private, no-store"}});
  if(request.method==="GET"&&path==="/license")return new Response(COPYING,{headers:{"Content-Type":"text/plain;charset=utf-8","Cache-Control":"private, no-store"}});
  return service.fetch(request);
 }};
`;
await build({
 stdin:{contents:src,resolveDir:out,sourcefile:'sculta-server-entry.mjs'},bundle:true,
 platform:'browser',format:'esm',target:'es2022',external:['./sculta.wasm'],
 outfile:join(out,'server/index.js'),minify:true,legalComments:'inline',
 banner:{js:'/*! Separate Sculta service · GPL-3.0-or-later; see /about and /license. */'}
});
console.log(JSON.stringify({engine:meta.version,wasm:integrity,appSha,out}));
