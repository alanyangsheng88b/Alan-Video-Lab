// Owner-only, disposable dist staging. Never run against a live web root.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath,mkdir,open,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {MANIFEST_SHA256,validateManifest,verifyGLB} from '../packages/alan-character-assets/index.mjs';

async function original(root,name,max) {
  const p=join(root,name),s=await lstat(p);
  if(!s.isFile()||s.size<1||s.size>max||await realpath(p)!==p)throw Error('Missing or invalid canonical file: '+name);
  return readFile(p);
}
export async function stageJoinedActor({site,siteId,source}) {
  if(!/^appgprj_[a-z0-9_-]+$/i.test(siteId??''))throw Error('Expected a previously verified owner-only Site');
  site=await realpath(site); source=await realpath(source);
  const config=JSON.parse(await original(site,'.openai/hosting.json',32768));
  if(config.project_id!==siteId||config.static?.directory!=='dist')throw Error('Site manifest does not match staged distribution');
  const dist=join(site,'dist');
  if(await realpath(dist)!==dist)throw Error('Invalid distribution path');
  await original(dist,'character-studio/index.html',2**20);
  const base=join(dist,'private');
  await mkdir(base,{recursive:true,mode:0o700});
  if(await realpath(base)!==base)throw Error('Invalid private distribution path');
  const content=await original(source,'manifest.json',256*1024);
  if(createHash('sha256').update(content).digest('hex')!==MANIFEST_SHA256)throw Error('Canonical manifest SHA mismatch');
  const m=validateManifest(JSON.parse(content));
  const files=new Map([['manifest.json',content]]);
  for(const model of Object.values(m.models)){
    const {url,bytes}=model;
    const name=url.slice('/private/'.length);
    const b=await original(source,name,bytes);
    await verifyGLB(b,model);
    files.set(name,b);
  }
  // Exclusively create new staged files, and remove only our writes on failure.
  const made=[];
  try{
    for(const [name,b] of files){
      const p=join(base,name),fd=await open(p,'wx',0o600);
      made.push(p);
      try{await fd.writeFile(b)}finally{await fd.close()}
    }
  }catch(e){await Promise.all(made.map(p=>rm(p,{force:true})));throw e}
  return {phase:'staged-not-published',manifest:MANIFEST_SHA256,tiers:Object.keys(m.models)};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [, , flag,site,siteId,source]=process.argv;
  if(flag!=='--previously-verified-owner-only-site'||!source)
    throw Error('Usage: node scripts/stage-joined-actor.mjs --previously-verified-owner-only-site SITE_DIR SITE_ID CANONICAL_ASSET_DIR');
  console.log(JSON.stringify(await stageJoinedActor({site,siteId,source})));
}
