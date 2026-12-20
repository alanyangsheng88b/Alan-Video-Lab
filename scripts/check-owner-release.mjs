// Verify the staged owner artifact as well as the application revision.
// This is NOT evidence that a production login can read the files.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {MANIFEST_SHA256,RELEASE,validateManifest,verifyGLB} from '../packages/alan-character-assets/index.mjs';
import {DEFAULT_ACTOR_CONTENT} from '../src/cloud-reviewed-actor.mjs';
import {canonicalElectronicsEntry,canonicalElectronicsManifest,electronicsCatalog,resolveElectronics} from '../src/electronics-assets.mjs';

import {VARIANT_ASSETS,variantCatalogPath,variantCatalogSchema,variantDeclaration,inspectVariantGLTF} from '../src/electronics-variants.mjs';

const electronicsPins=Object.freeze({
  claude:'4fa0519ba35d887c6d2ed24bfa5c9cc7d437f95742c206cdbf34fee81d99e5d9',
  dot:'1994fcea39f5b84cc41407c51243569caebc8bc06dfb970dc1006ea9ee631521',
});
const electronicsExtras=Object.freeze({
 '/electronics/claude/assembled.webp':'e3da5b66f6d6999cf828acbaa06bc05c35d997a48372dec95ce2cc7603e6617f',
 '/electronics/dot/assembled.webp':'8fedc0500dd356a4f49996843041633af9aa79902c38f65573c81e45d788453e',
 '/electronics/lesson.json':'85b62af96e2149383e1491e39c001ec392def56097f1f6f58146d9015ae80d77',
 '/electronics/narration.wav':'d2683897bd2cf287f44a4d6302c2bb153097045902a2e902f5e45770bdc79b05',
});
const tiers=['low','medium','closeup'];
const meta='<meta name="alan-default-actor" content="'+DEFAULT_ACTOR_CONTENT+'">';
const comment=/<!--[\s\S]*?-->/g;
const isOverlay=path=>/^\/(private|electronics|production-voice)\//.test(path);
const hash=b=>createHash('sha256').update(b).digest('hex');
function require(ok){if(!ok)throw Object.assign(Error('mismatch'),{code:'MISMATCH'})}
export async function tryOwnerRelease(dist,commit,{trustedDist,standardReceipt,variantReceipt}={}) {
  if(!/^[0-9a-f]{40}$/.test(commit??''))throw Error('Expected exact application commit');
  const root=await realpath(dist);
  const verified=[],failures=[];
  async function check(path,max,verify) {
    try {
      const file=join(root,path),stat=await lstat(file);
      require(stat.isFile()&&stat.size>0&&stat.size<=max&&await realpath(file)===file);
      const b=await readFile(file); const result=await verify(b); verified.push({path,bytes:b.length,sha256:hash(b)});
      return result;
    }catch(e){
      failures.push({path,code:e.code==='ENOENT'?'MISSING':e.code==='MISMATCH'?'MISMATCH':'INVALID'});
    }
  }
  await check('/build-info.json',32768,b=>require(JSON.parse(b).commit===commit));
  await check('/character-studio/build-info.json',32768,b=>{
    const m=JSON.parse(b);require(m.commit===commit&&m.studio==='alan-character-studio');
  });
  for(const path of ['/index.html','/character-studio/index.html']){
    const tags=await check(path,2**20,b=>{
      const html=b.toString().replace(comment,'');
      if(path==='/index.html')require(html.split(meta).length===2);
      const urls=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)].map(m=>m[1]);
      require(urls.length&&urls.every(u=>/^\/(?:character-studio\/)?assets\/[a-zA-Z0-9_.-]+\.js$/.test(u)));
      return urls;
    });
    for(const u of new Set(tags??[]))await check(u,25*2**20,()=>{});
  }
  await check('/private/alan-assets/availability.json',4096,b=>{
    const m=JSON.parse(b); require(m?.schemaVersion===1&&Object.keys(m).length===2&&Array.isArray(m.available)&&m.available.length===tiers.length&&tiers.every(x=>m.available.includes(x)));
  });
  for(const tier of tiers)await check('/private/alan-assets/v11.3/'+tier+'.glb',20*2**20,b=>require(hash(b)===RELEASE[tier]));
  const actor=await check('/private/manifest.json',256*1024,b=>{
    const m=JSON.parse(b);require(hash(b)===MANIFEST_SHA256);return validateManifest(m);
  });
  for(const [tier,digest] of Object.entries(RELEASE))await check('/private/'+digest+'.glb',20*2**20,async b=>{
    require(hash(b)===digest); if(actor)await verifyGLB(b,actor.models[tier]);
  });
  const electronics=await check('/electronics/manifest.json',1024*1024,b=>{
    const m=JSON.parse(b);
    require(Array.isArray(m.assets) && m.assets.length===electronicsCatalog.length);
    for(const e of electronicsCatalog){
      require(m.assets.filter(x=>x.id===e.id).length===1);
      const r=resolveElectronics(m,e);
      require(r.visibility==='owner-only'&&r.sha256===electronicsPins[e.stem]);
    }
    return m;
  });
  for(const e of electronicsCatalog){
    await check('/electronics/'+e.stem+'/model.glb',8*2**20,b=>{
      require(b.readUInt32LE()===0x46546c67&&hash(b)===electronicsPins[e.stem]);
      if(electronics)require(b.length===resolveElectronics(electronics,e).bytes);
    });

  }
  for(const [path,digest] of Object.entries(electronicsExtras))
    await check(path,8*2**20,b=>require(hash(b)===digest));
  // A pre-release overlay may not appear in any owner publication. Accepted release
  // requires independent identities for both the manifest and immutable GLB.
  const standardPresent=await lstat(join(root,canonicalElectronicsManifest)).then(()=>true,e=>{
    if(e.code==='ENOENT')return false;throw e;
  });
  if(standardPresent||standardReceipt){
    const standard=await check(canonicalElectronicsManifest,512*1024,b=>{
      const expected=standardReceipt?.manifestSHA256;
      require(/^[0-9a-f]{64}$/.test(expected??'')&&hash(b)===expected);
      const m=JSON.parse(b);
      require(m.assets.length===1);
      const r=resolveElectronics(m,canonicalElectronicsEntry);
      require(r.fixture===false&&r.sha256===standardReceipt?.modelSHA256);
      return r;
    });
    if(standard){
      await check(standard.path,8*2**20,b=>require(b.readUInt32LE()===0x46546c67&&b.length===standard.bytes&&hash(b)===standard.sha256));
      await check(standard.poster,2**20,b=>require(b.length===standard.thumbnail.bytes&&hash(b)===standard.thumbnail.sha256));
    }
  }
  const variantDir=variantCatalogPath.slice(0,-'/manifest.json'.length);
  const variantPresent=await lstat(join(root,variantDir)).then(()=>true,e=>{
    if(e.code==='ENOENT')return false;throw e;
  });
  if(variantPresent||variantReceipt){
    const contents=await check(variantCatalogPath,512*1024,b=>{
      require(/^[0-9a-f]{64}$/.test(variantReceipt?.manifestSHA256??'')&&hash(b)===variantReceipt.manifestSHA256);
      const m=JSON.parse(b);require(m.schema===variantCatalogSchema&&m.assets.length===VARIANT_ASSETS.length);
      const files=[];
      for(const asset of VARIANT_ASSETS){
        const hits=m.assets.filter(r=>r.id===asset.id&&r.version===asset.version);
        require(hits.length===1&&hits[0].visibility==='owner-only'&&hits[0].status==='verified'&&hits[0].fixture!==true&&
          Object.keys(hits[0].variants).length===Object.keys(asset.variants).length);
        for(const variant of Object.keys(asset.variants)){
          const d=variantDeclaration(asset.id,asset.version,variant),row=hits[0].variants[variant];
          const base=variantDir+'/'+asset.stem+'/'+variant;
          require(row.model.path===base+'.glb'&&row.thumbnail.path===base+'.png'&&row.model.sha256===d.model.sha256&&row.thumbnail.sha256===d.thumb.sha256);
          files.push([row.model.path,d.model,b=>inspectVariantGLTF(d,b)],[row.thumbnail.path,d.thumb,()=>{}]);
        }
      }
      return files;
    });
    for(const [path,pin,inspect] of contents??[])await check(path,pin.bytes,b=>{require(b.length===pin.bytes&&hash(b)===pin.sha256);return inspect(b);});
  }
  if(trustedDist){
    const trusted=await realpath(trustedDist);
    if(trusted===root)throw Error('Trusted clean compilation must be separate from the owner overlay');
    const info=JSON.parse(await readFile(join(trusted,'build-info.json'),'utf8'));
    if(info.commit!==commit)throw Error('Trusted clean compilation has a different commit');
    const compare=async (relative='')=>{
      for(const item of await readdir(join(trusted,relative),{withFileTypes:true})){
        const path=relative+'/'+item.name;
        if(isOverlay(path+'/'))continue;
        // Hosting can add these platform-specific control files; they do not carry app code.
        if(path==='/_headers'||path==='/_redirects')continue;
        if(item.isDirectory()){await compare(path);continue}
        if(!item.isFile())throw Error('Non-file in trusted clean compilation: '+path);
        const expected=await readFile(join(trusted,path));
        const actual=await readFile(join(root,path)).catch(()=>null);
        if(!actual){failures.push({path,code:'TRUSTED_BUILD_FILE_MISSING'});continue}
        const source=path==='/index.html'?actual.toString().replace(meta,''):actual;
        if(!expected.equals(Buffer.from(source)))failures.push({path,code:'TRUSTED_BUILD_BYTES_DIFFER'});
      }
    };
    await compare();
  }
  return {phase:'packaged-file-check-only',commit,pass:!!trustedDist&&!failures.length,
    trustedCompilationCompared:!!trustedDist,verified,failures};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [, , dist,commit,trustedDist]=process.argv;
  if(!dist)throw Error('Usage: node scripts/check-owner-release.mjs STAGED_DIST APP_COMMIT [TRUSTED_CLEAN_DIST]');
  const standardReceipt=process.env.ALAN_ELECTRONICS_STANDARD_REQUIRED==='1'?{manifestSHA256:process.env.ALAN_ELECTRONICS_STANDARD_MANIFEST_SHA256,modelSHA256:process.env.ALAN_ELECTRONICS_STANDARD_MODEL_SHA256}:undefined;
  const variantReceipt=process.env.ALAN_ELECTRONICS_VARIANTS_MANIFEST_SHA256?{manifestSHA256:process.env.ALAN_ELECTRONICS_VARIANTS_MANIFEST_SHA256}:undefined;
  const report=await tryOwnerRelease(dist,commit,{trustedDist,standardReceipt,variantReceipt});
  console.log(JSON.stringify(report,null,2));
  if(!report.pass)process.exitCode=1;
}
