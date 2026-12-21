import {lstat,readFile,realpath,rename,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,dirname,join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {VARIANT_ASSETS,variantDeclaration,inspectVariantGLTF,variantCatalogSchema,variantCatalogPath} from '../src/electronics-variants.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const need=(ok,m)=>{if(!ok)throw Error(m)};
const missing=async p=>{try{await lstat(p);return false}catch(e){if(e.code==='ENOENT')return true;throw e}};
async function sourceExact(item,sources){
 const base=await realpath(sources[item.source]);
 const path=join(base,item.input);
 need(basename(item.input)===item.input,'资产源文件名无效');
 const s=await lstat(path);
 need(s.isFile()&&s.size===item.bytes&&await realpath(path)===path,'资产源文件类型或大小不匹配：'+item.input);
 const b=await readFile(path);
 need(b.length===item.bytes&&sha(b)===item.sha256,'资产源文件 SHA 不匹配：'+item.input);
 return b;
}
const encode=m=>Buffer.from(JSON.stringify(m,null,2)+'\n');
const typeName=id=>id.startsWith('electronics.capacitor.')?'capacitor':id.startsWith('electronics.resistor.')?'resistor':'mosfet';
const notes={
 'terminal.a':'分属 A 板组；非极性 MLCC 中 A/B 只是观察标签。',
 'terminal.b':'分属 B 板组；非极性 MLCC 中 A/B 只是观察标签。',
 'ceramic.body':'陶瓷提供电介质并隔开两组交错电极。',
 'film.helical-region':'电阻膜沉积于陶瓷芯；浅色螺旋槽是被去除的金属膜，不是绕线。槽宽与膜厚非定量。',
 'ceramic.core':'绝缘陶瓷芯承托电阻膜。',
 'lacquer.body':'保护涂层，五环为 1 kΩ ±1% 教学示例。',
 'cap.a':'金属端帽将 A 引线与电阻膜端相连。','cap.b':'金属端帽将 B 引线与电阻膜端相连。',
 'lead.a':'镀锡铜制轴向引线 A。','lead.b':'镀锡铜制轴向引线 B。'
};
function labels(d,proof,meta){
 const type=typeName(d.id);
 if(type==='mosfet'&&d.model.source!=='trench'){
  need(meta.id===d.id&&meta.version===d.version,'封装目录身份不匹配');
  const index=new Map(meta.parts.map(p=>[p.id,p]));
  return {parts:proof.parts.map(p=>({...p,evidence:p.id.endsWith('_terminal')?'official-documented':'typical',
    explanation:index.get(p.id)?.function??d.note,sources:d.sources})),
   ports:meta.ports.map(p=>{
    const target=proof.parts.find(x=>x.id===p.node);
    need(target,'封装端子未绑定');
    return {id:p.symbol,partId:target.id,label:p.label,labelEn:p.labelEn,number:p.pin};
   })};
 }
 need(meta.assetId===d.id&&(d.model.source!=='film'||meta.version===d.version),'元器件目录身份不匹配');
 const index=new Map(meta.parts[d.group].map(p=>[p.id??p.partId,p]));
 need(index.size===proof.parts.length,'元器件目录部件集不匹配');
 const parts=proof.parts.map(p=>{
  const m=index.get(p.id),label=m?.zh??m?.nameZh,labelEn=m?.en??m?.nameEn;
  need(m?.node===p.nodeName&&typeof label==='string'&&label&&typeof labelEn==='string'&&labelEn,'元器件部件目录未能绑定');
  const explanation=(['thickfilm','trench','film'].includes(d.model.source)?m.explanation:undefined)??notes[p.id]??(p.id.startsWith('section.electrode.')?('电极只接'+m.connectsTo?.split('.').at(-1)?.toUpperCase()+'端，另一端由陶瓷隔开。'):d.note);
  return {...p,label,labelEn,explanation,evidence:'typical',sources:d.sources};
 });
 const ports=d.model.source==='film'?meta.ports.map(p=>({id:p.id,partId:p.partId,label:p.label,labelEn:p.labelEn,number:null})):type==='capacitor'?['a','b'].map(k=>({id:k.toUpperCase(),partId:'terminal.'+k,label:'端头 '+k.toUpperCase(),labelEn:'Terminal '+k.toUpperCase(),number:null}))
  :meta.ports.map(p=>({id:p.id,partId:p.partId,label:d.model.source==='trench'?p.label:(d.model.source==='thickfilm'?'端电极 ':'引线 ')+p.id.at(-1).toUpperCase(),labelEn:d.model.source==='trench'?p.labelEn:(d.model.source==='thickfilm'?'Termination ':'Lead ')+p.id.at(-1).toUpperCase(),number:null}));
 need(ports.every(p=>parts.some(q=>p.partId===q.id)),'元器件端子未绑定');
 if(d.model.source==='film')need(ports.length===2&&['A','B'].every(k=>ports.some(p=>p.id===k&&p.partId==='terminal.'+k.toLowerCase()&&typeof p.label==='string'&&p.label.includes('无极性')&&typeof p.labelEn==='string'&&p.labelEn.includes('nonpolar'))),'薄膜电容非极性端子未绑定');
 return {parts,ports};
}
export async function stageVariants({outputDir,sources}){
 const dir=resolve(outputDir);
 need(await missing(dir),'拒绝覆盖已有资产目录');
 const queued=new Map(),assets=[];
 const pathRoot=variantCatalogPath.replace(/\/manifest\.json$/,'');
 for(const a of VARIANT_ASSETS){
  const metadata=JSON.parse(await sourceExact(a.metadata,sources));
  const versions={};
  for(const key of Object.keys(a.variants)){
   const d=variantDeclaration(a.id,a.version,key),glm=await sourceExact(d.model,sources),thumb=await sourceExact(d.thumb,sources);
   need(thumb.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'参考图格式无效');
   const proof=inspectVariantGLTF(d,glm),{parts,ports}=labels(d,proof,metadata);
   let charge;
   if(d.animationMetadata){
    charge=JSON.parse(await sourceExact(d.animationMetadata,sources));
    need(charge.assetId===a.id&&charge.clipName===proof.clips[0].name&&charge.duration===proof.clips[0].duration
      &&charge.artifacts?.chargeGlb?.sha256===d.model.sha256,'充放电动画合同不匹配');
   }
   const rel=d.stem+'/'+key;
   queued.set(rel+'.glb',glm);queued.set(rel+'.png',thumb);
   versions[key]={label:d.label,modes:d.modes,
    model:{path:pathRoot+'/'+rel+'.glb',bytes:glm.length,sha256:d.model.sha256},
    thumbnail:{path:pathRoot+'/'+rel+'.png',bytes:thumb.length,sha256:d.thumb.sha256},
    clips:proof.clips,parts,ports,ignoreNodes:proof.ignoreNodes,
    ...(d.fitPart?{fitPartId:d.fitPart}:{}),
    ...(charge?{science:charge.science,phases:charge.phases,animationProvenance:{metadataSHA256:d.animationMetadata.sha256,sourceBlendSHA256:d.animationSourceBlendSHA256}}:{})};
  }
  assets.push({id:a.id,version:a.version,label:a.label,labelEn:a.labelEn,note:a.note,defaultVariant:a.defaultVariant,
   runtimeUnit:'m',upAxis:'Y',visibility:'owner-only',status:'review-candidate',circuitSimulation:false,
   provenance:{sources:a.sources,sourceBlendSHA256:a.sourceBlendSHA256,partsSHA256:a.metadata.sha256},
   variants:versions});
 }
 const catalog={schema:variantCatalogSchema,visibility:'owner-only',status:'review-candidate',assets},bytes=encode(catalog);
 queued.set('manifest.json',bytes);
 const receipt={schema:'electronics-asset-variant-receipt/v1',manifestSHA256:sha(bytes),files:Object.fromEntries([...queued].map(([n,b])=>[n,{bytes:b.length,sha256:sha(b)}]))};
 // Validate all intake bytes and structure before creating a package. One same-volume rename.
 const tmp=await mkdtemp(join(dirname(dir),'.variants-stage-'));
 try{
  for(const [name,b] of queued){const p=join(tmp,name);await mkdir(dirname(p),{recursive:true});await writeFile(p,b,{flag:'wx'})}
  need(await missing(dir),'拒绝覆盖已有资产目录');
  await rename(tmp,dir);
 }catch(e){await rm(tmp,{recursive:true,force:true});throw e}
 return receipt;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [dir,to220,mlcc,charge,mrs25,thickfilm,trench,film]=process.argv.slice(2);
 if(!dir||!to220||!mlcc||!charge||!mrs25||!thickfilm||!trench||!film)throw Error('Usage: node stage-variants.mjs OUTPUT_DIR TO220_SOURCE MLCC_SOURCE CHARGE_SOURCE MRS25_SOURCE THICKFILM_SOURCE TRENCH_SOURCE FILM_SOURCE');
 process.stdout.write(encode(await stageVariants({outputDir:dir,sources:{to220,mlcc,charge,mrs25,thickfilm,trench,film}})));
}
