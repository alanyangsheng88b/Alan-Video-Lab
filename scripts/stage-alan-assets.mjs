import {readFile, lstat, mkdir, mkdtemp, rename, writeFile, rm, realpath} from 'node:fs/promises';
import {resolve, join, dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyReviewedActor} from '../src/local-reviewed-actor.mjs';
import {DEFAULT_ACTOR_META,DEFAULT_ACTOR_CONTENT} from '../src/cloud-reviewed-actor.mjs';

export function withDefaultAlanActor(html){
  if(html.includes(DEFAULT_ACTOR_META)||!/<\/head>/i.test(html))
    throw Error('Expected a fresh HTML index for the default Alan actor');
  return html.replace(/<\/head>/i,'<meta name="'+DEFAULT_ACTOR_META+'" content="'+DEFAULT_ACTOR_CONTENT+'">$&');
}

export async function stageAlanAssets({source,site,siteId,tiers,defaultMedium=false}){
  if(!/^appgprj_[a-z0-9_-]+$/i.test(siteId??'')||!Array.isArray(tiers)||!tiers.length||
     new Set(tiers).size!==tiers.length||tiers.some(x=>!['low','medium','closeup'].includes(x)))
    throw Error('Invalid owner-only Site identifier or tier list');
  if(defaultMedium&&!tiers.includes('medium'))throw Error('The original Medium GLB must be staged to enable the default Alan actor');
  source=await realpath(source);
  site=await realpath(site);
  const manifest=JSON.parse(await readFile(join(site,'.openai','hosting.json'),'utf8'));
  if(manifest.project_id!==siteId||manifest.static?.directory!=='dist')throw Error('Unexpected hosting manifest (owner-only Site required)');
  const dist=join(site,'dist');
  if(await realpath(dist)!==dist||!(await lstat(join(dist,'index.html'))).isFile())throw Error('Expected fresh Site build');
  const index=join(dist,'index.html');
  const markedIndex=defaultMedium?withDefaultAlanActor(await readFile(index,'utf8')):null;
  const parent=join(dist,'private'), dest=join(parent,'alan-assets');
  await mkdir(parent,{mode:0o700,recursive:true});
  if(await realpath(parent)!==parent)throw Error('Private directory cannot be a symlink');
  // Never update an existing release in place. Stage and verify all requested files first.
  if(await lstat(dest).then(()=>true,e=>e.code==='ENOENT'?false:Promise.reject(e)))throw Error('Destination already has an asset release');
  const temp=await mkdtemp(join(parent,'.alan-stage-'));
  try {
    await mkdir(join(temp,'v11.3'),{mode:0o700});
    for(const tier of tiers){
      const file=join(source,tier+'.glb'), stats=await lstat(file);
      if(!stats.isFile()||stats.size<20||stats.size>20_000_000)throw Error(tier+': source file bounds rejected');
      const buf=await readFile(file);
      const bytes=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
      let entry;
      try{entry=await verifyReviewedActor(bytes)}catch{throw Error(tier+': source SHA-256 or byte length/structure rejected')}
      if(entry.id!==tier)throw Error(tier+': source tier mismatch');
      await writeFile(join(temp,'v11.3',tier+'.glb'),buf,{mode:0o600,flag:'wx'});
    }
    await writeFile(join(temp,'availability.json'),JSON.stringify({schemaVersion:1,available:tiers})+'\n',{mode:0o600,flag:'wx'});
    if(markedIndex!==null)await writeFile(join(temp,'index.html'),markedIndex,{mode:0o600,flag:'wx'});
    await rename(temp,dest);
    // Advertise the default only after the requested original assets have
    // passed validation; the owner-only Site policy still protects the GLBs.
    if(markedIndex!==null)await rename(join(dest,'index.html'),index);
    return {tiers:[...tiers],state:'locally-staged-not-a-publication',...(markedIndex!==null?{defaultActor:DEFAULT_ACTOR_CONTENT}:{})};
  } finally {await rm(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [, , confirmation, site, siteId, source, ...options]=process.argv;
 if(confirmation!=='--previously-verified-owner-only-site')throw Error('Inspect audience and anonymous route denial before staging');
 const defaultMedium=options.includes('--default-medium');
 const tiers=options.filter(option=>option!=='--default-medium');
 console.log(JSON.stringify(await stageAlanAssets({site,siteId,source,tiers,defaultMedium})));
}
