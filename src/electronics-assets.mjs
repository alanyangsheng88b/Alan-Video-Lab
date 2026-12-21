import {VARIANT_ASSETS,resolveVariantPin,variantCatalogPath,variantCatalogSchema} from './electronics-variants.mjs';
// Catalog describes authorized, separately staged releases. Nothing in this
// module ships model bytes or user-supplied URLs in the public source tree.
export const electronicsCatalog=[
 {id:'electronics.esp32-s3-devkitc-1-v1.1.claude',label:'Claude 原版',title:'ESP32-S3-DevKitC-1 v1.1 · Claude',stem:'claude',background:'#121619'},
 {id:'electronics.esp32-s3-devkitc-1-v1.1.dot',label:'Dot 原版',title:'ESP32-S3-DevKitC-1 v1.1 · Dot',stem:'dot',background:'#101726'},
];
export const assemblyVersion='1.1-runtime.1';
export const electronicsManifest='/electronics/manifest.json';
export const canonicalElectronicsManifest='/electronics/standard/manifest.json';
export const canonicalElectronicsEntry=Object.freeze({
 id:'electronics.esp32-s3-devkitc-1-v1.1',
 version:'1.1-standard.1', stem:'esp32-s3-devkitc-1-v11',
 title:'ESP32-S3-DevKitC-1 v1.1', label:'统一开发板',
 background:'#101726',
});
const standardEntries=new Map([[canonicalElectronicsEntry.id,canonicalElectronicsEntry]]);
const byId=new Map([...electronicsCatalog, ...standardEntries.values()].map(e=>[e.id,e]));
const standardSchema='electronics-asset-catalog/standard-v1';
const legacySchema='electronics-asset-catalog/v1';
const versionFor=id=>standardEntries.get(id)?.version??assemblyVersion;
export const isStandardElectronics=id=>standardEntries.has(id);
export const isVariantElectronics=id=>VARIANT_ASSETS.some(row=>row.id===id);
const hex=/^[0-9a-f]{64}$/;
export function validateElectronics(raw){
 const fields=['id','version','sha256','anchor','motion'];
 if(raw&&isVariantElectronics(raw.id)){
  fields.push('variant');
  if(Object.keys(raw).some(k=>!fields.includes(k))||raw.anchor!=='productAsset')throw Error('电子资产引用无效');
  resolveVariantPin(raw);
  return Object.fromEntries(fields.map(k=>[k,raw[k]]));
 }
 if(!raw||typeof raw!=='object'||Object.keys(raw).some(k=>!fields.includes(k))||!byId.has(raw.id)||raw.version!==versionFor(raw.id)||!hex.test(raw.sha256)||raw.anchor!=='productAsset'||!['still','turn','disassemble','assemble','lesson'].includes(raw.motion))throw Error('电子资产版本、校验值或动画无效');
 return Object.fromEntries(fields.map(k=>[k,raw[k]]));
}
function validateStandardParts(parts){
 if(!Array.isArray(parts)||!parts.length||parts.length>128)throw Error('电子资产部件树无效');
 const index=new Map(), picks=new Set(), key=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
 for(const p of parts){
  if(!p||!key.test(p.id??'')||!key.test(p.selectionId??'')||index.has(p.id)||picks.has(p.selectionId)||
   !['official-documented','measured','typical','teaching','unknown'].includes(p.evidence)||
   [p.label,p.labelEn,p.explanation].some(x=>typeof x!=='string'||!x.trim()||x.length>1500)||
   !(p.parentId===null||(typeof p.parentId==='string'&&key.test(p.parentId))))throw Error('电子资产部件属性无效');
  index.set(p.id,p);picks.add(p.selectionId);
 }
 for(const p of index.values()){
  let current=p;const seen=new Set();
  while(current.parentId!==null){
   if(seen.has(current.id))throw Error('电子资产部件树有循环');
   seen.add(current.id);current=index.get(current.parentId);
   if(!current)throw Error('电子资产部件缺少父级');
  }
 }
}
export function resolveElectronics(manifest,requested){
 const entry=byId.get(requested?.id);
 if(!entry)throw Error('未知电子资产');
 const standard=isStandardElectronics(entry.id);
 if(manifest?.schema!==(standard?standardSchema:legacySchema)||!Array.isArray(manifest.assets))throw Error('电子资产目录不可用');
 const matches=manifest.assets.filter(a=>a?.id===entry.id&&a.version===versionFor(entry.id));
 if(matches.length>1)throw Error('电子资产目录有重复的版本记录');
 const [r]=matches;
 const dir=(standard?'/electronics/standard/':'/electronics/')+entry.stem;
 const file=dir+'/model.glb',poster=dir+'/assembled.webp';
 if(!r||r.model?.path!==file||r.thumbnail?.path!==poster||!hex.test(r.model.sha256)||!Number.isInteger(r.model.bytes)||r.model.bytes<32||r.model.bytes>8*1024*1024)throw Error('电子资产文件未配置');
 if(standard){
  if(r.status!=='verified'||r.visibility!=='owner-only'||r.runtimeUnit!=='m'||r.upAxis!=='Y'||
   !hex.test(r.thumbnail.sha256)||!Number.isInteger(r.thumbnail.bytes)||r.thumbnail.bytes<32||r.thumbnail.bytes>1024*1024||
   r.capabilities?.circuitSimulation!==false||!Array.isArray(r.capabilities?.animationClips)||!r.capabilities.animationClips.includes('explode'))throw Error('电子资产尚未通过发布核验');
  validateStandardParts(r.parts);
 }
 return {...r,path:file,poster,sha256:r.model.sha256,bytes:r.model.bytes};
}
export function listDiscoverableElectronics(standard,legacy){
 const read=(manifest,entries)=>entries.flatMap(entry=>{
  try{return [{entry,record:resolveElectronics(manifest,entry)}]}catch{return []}
 });
 const primary=read(standard,[...standardEntries.values()]);
 return [...primary,...read(legacy,electronicsCatalog).filter(({entry})=>!primary.some(x=>entry.id.startsWith(x.entry.id+'.')))];
}
// Do not fall back by product/category when reopening a pinned project.
export function resolvePinnedElectronics(manifest,raw){
 const spec=validateElectronics(raw);
 if(isVariantElectronics(spec.id))return getVerifiedVariant(manifest,spec);
 const record=resolveElectronics(manifest,byId.get(spec.id));
 if(record.sha256!==spec.sha256)throw Error('工程锁定的电子资产版本与当前库不符');
 return record;
}
function getVerifiedVariant(manifest,spec){
 const d=resolveVariantPin(spec);
 if(manifest?.schema!==variantCatalogSchema||!Array.isArray(manifest.assets)||manifest.assets.length>8)throw Error('电子资产视图清单无效');
 const hits=manifest.assets.filter(r=>r.id===spec.id&&r.version===spec.version);
 const row=hits[0],m=row?.variants?.[spec.variant],path=variantCatalogPath.replace('/manifest.json','/')+d.stem+'/'+spec.variant;
 if(hits.length!==1||row?.visibility!=='owner-only'||!(row.status==='verified'||(import.meta.env?.DEV&&row.status==='review-candidate'))||
  m?.model?.path!==path+'.glb'||m.model.sha256!==d.model.sha256||m.model.bytes!==d.model.bytes||
  m.thumbnail?.path!==path+'.png'||m.thumbnail.sha256!==d.thumb.sha256||m.thumbnail.bytes!==d.thumb.bytes)throw Error('电子资产视图未通过核验');
 const parts=m.parts.map(p=>({...p,explanation:p.explanation??d.note,evidence:'typical'}));
 return {...m,path:m.model.path,poster:m.thumbnail.path,sha256:d.model.sha256,bytes:d.model.bytes,declaration:d,
   version:spec.version,variant:spec.variant,parts,sources:d.sources};
}
export function getImportedVariant(manifest,entry,variant=entry.defaultVariant){
 const asset=VARIANT_ASSETS.find(a=>a.id===entry.id);
 if(!asset||!Object.hasOwn(asset.variants,variant))throw Error('未知电子资产视图');
 return getVerifiedVariant(manifest,{id:asset.id,version:asset.version,variant,motion:'still',sha256:asset.variants[variant].model.sha256});
}
export function findImportedVariantAssets(manifest){
 return VARIANT_ASSETS.flatMap(asset=>{
  const entry={id:asset.id,title:asset.label,background:'#101726',defaultVariant:asset.defaultVariant,
   views:Object.entries(asset.variants).map(([id,v])=>[id,v.label])};
  try{return [{entry,record:getImportedVariant(manifest,entry)}]}catch{return []}
 });
}
export function importedVariantCatalogProblem(reviewed){
 return reviewed.length===VARIANT_ASSETS.length?'':'有器件未通过版本校验';
}
export function fetchVariantElectronicsManifest(){return fetchCatalog(variantCatalogPath,variantCatalogSchema)}
export function fetchElectronicsManifest(){return fetchCatalog(electronicsManifest,legacySchema)}
export function fetchCanonicalElectronicsManifest(){return fetchCatalog(canonicalElectronicsManifest,standardSchema)}
async function fetchCatalog(endpoint,schema){
 let r;
 try{r=await fetch(endpoint,{credentials:'same-origin',redirect:'error',cache:'no-store'})}
 catch{throw Error('无法连接电子元器件资产库，请检查网络或登录状态。')}
 if(r.status===401)throw Error('请登录后重新读取电子元器件资产库。');
 if(r.status===403)throw Error('当前账号没有读取权限，请检查资产库授权。');
 if(r.status===404)throw Error('当前发布没有部署电子元器件资产库。');
 if(r.status!==200)throw Error('电子元器件资产库暂不可用（HTTP '+r.status+'）。');
 if(!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')??''))throw Error('资产库地址返回了网页而不是资产清单，请检查部署。');
 const m=await r.json().catch(()=>{throw Error('电子元器件资产清单不是有效 JSON。')});
 if(m?.schema!==schema||!Array.isArray(m.assets))throw Error('电子元器件资产清单版本不匹配。');
 return m;
}
export function createElectronicsScene(entry,record,motion='lesson',duration=30){
 const v=(t,n,ease)=>({time:t,value:n,...(ease?{ease}:{})});
 const keys=motion==='turn'||motion==='lesson'?[v(0,[0,0,0],'smooth'),v(duration*(motion==='lesson'?.23:1),[0,motion==='lesson'?2*Math.PI-.003:2*Math.PI-.003,0])]:[];
 const part={id:'productAsset',name:entry.title,shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#ffffff',opacity:1,metalness:0,roughness:.5};
 return {version:2,title:entry.title,duration,background:entry.background,camera:{position:[3.35,3.2,4.65],target:[0,0,0],fov:35},
   objects:[part],tracks:[...(keys.length?[{object:part.id,property:'rotation',keys}]:[]),...(motion==='lesson'?[
     {object:'@camera',property:'position',keys:[v(0,[3.35,3.2,4.65],'smooth'),v(duration*8/30,[3.35,3.2,4.65],'smooth'),v(duration*11/30,[2.85,3.85,2.9],'smooth'),v(duration*17.8/30,[2.9,3.95,3.1],'smooth'),v(duration*24/30,[3.7,3,4.6],'smooth'),v(duration,[3.35,3.2,4.65])]},
   ]:[])],captions:[],signals:[],labels:[],
   review:[['thickfilm','trench','film'].includes(record.declaration?.model?.source)?record.declaration.note:'精细外观与原网页拆装演示；教学可视化，不代表真实电路仿真。','以资产版本和 SHA-256 锁定模型；原始源码与派生件分开保管。'],
   cinema:{studio:true,environment:.86,shadow:true,exposure:1.05},
   electronics:validateElectronics({id:entry.id,version:record.version,sha256:record.sha256,anchor:part.id,motion,...(record.variant?{variant:record.variant}:{})})};
}
export function assemblyProgress(mode,t,duration){
 const x=Math.max(0,Math.min(1,t/duration));
 if(mode==='disassemble')return x;
 if(mode==='assemble')return 1-x;
 if(mode!=='lesson')return 0;
 if(x<.2)return 0;
 if(x<.31)return (x-.2)/.11;
 if(x<.79)return 1;
 if(x<.92)return (.92-x)/.13;
 return 0;
}
