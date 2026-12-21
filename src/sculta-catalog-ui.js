import {canonicalElectronicsEntry,fetchCanonicalElectronicsManifest,fetchVariantElectronicsManifest,findImportedVariantAssets,importedVariantCatalogProblem,resolveElectronics} from './electronics-assets.mjs';

// Fixed line icons, never provider-supplied SVG. All model data is rendered
// as text. The cards open proposals, not timeline insertions.
const glyphs={
 mosfet:'M20 7h24v12H20z M29 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M16 19h32v21H16z M22 40v17m10-17v17m10-17v17',
 gan:'M7 23l22-11 28 12-22 12z M7 23v12l28 13 22-12V24 M35 36v12 M15 28v10m6-8v11m6-8v11m15-11v11m6-14v11',
 igbt:'M10 13h44v34H10z M16 18h32v17H16z M21 23h7v7h-7z M36 23h7v7h-7z M16 47v8m8-8v8m16-8v8m8-8v8',
 diode:'M3 32h13m32 0h13 M16 21h32v22H16z M37 21v22m4-22v22 M23 28h7',
 resistor:'M2 32h12m36 0h12 M14 26l4-6h6l4 3h8l4-3h6l4 6v12l-4 6h-6l-4-3h-8l-4 3h-6l-4-6z M22 21v22m8-20v18m6-18v18m7-21v24',
 capacitor:'M15 15a17 6 0 0 0 34 0 17 6 0 0 0-34 0 M15 15v29a17 6 0 0 0 34 0V15 M22 20v29m5-21h8m-4-4v8 M25 50v8m14-8v6',
 inductor:'M4 44h9V29c0-18 12-18 12 0v6c0 8-6 8-6 0v-6c0-18 12-18 12 0v6c0 8-6 8-6 0v-6c0-18 12-18 12 0v6c0 8-6 8-6 0v-6c0-18 12-18 12 0v6c0 8-6 8-6 0v-6c0-18 12-18 12 0v15h11 M11 11h40',
 ic:'M15 15h34v34H15z M21 21h22v22H21z M21 8v7m7-7v7m8-7v7m7-7v7 M21 49v7m7-7v7m8-7v7m7-7v7 M8 21h7m-7 7h7m-7 8h7m-7 7h7 M49 21h7m-7 7h7m-7 8h7m-7 7h7',
 pcb:'M7 11h50v42H7z M13 17h4v4h-4z M47 43h4v4h-4z M24 22h16v16H24z M28 38v8H15m20-8v6m5-14h8l4-4 M24 28H13m22-6v-6h11',
 connector:'M7 15h50v27H7z M12 20h40v16H12z M18 25v5m7-5v5m7-5v5m7-5v5m7-5v5 M18 42v10m7-10v10m7-10v10m7-10v10m7-10v10',
 flange:'M5 17h54v30H5z M25 32a7 7 0 1 0 14 0 7 7 0 1 0-14 0 M11 23h2v2h-2z M51 23h2v2h-2z M11 39h2v2h-2z M51 39h2v2h-2z'
};
const names={mosfet:'MOSFET',gan:'GaN HEMT',igbt:'IGBT',diode:'二极管',resistor:'电阻',capacitor:'电容',inductor:'电感',ic:'IC 封装',pcb:'PCB',connector:'连接器',flange:'五孔法兰'};
export function installCatalog({catalog,api,by,node,run,home,openElectronics}){
 const query=by('LibrarySearch'),cards=by('Cards');
 let standard=null,pending=null,reviewed=[],extraJob=null,extraProblem='',state='idle',problem='';
 const fixedThumbnail='/electronics/standard/'+canonicalElectronicsEntry.stem+'/assembled.webp';
 function canonicalCard(keyword){
  const text=[canonicalElectronicsEntry.title,'ESP32 开发板 MCU USB 统一资产',...(Array.isArray(standard?.keywords)?standard.keywords:[])].join(' ').toLowerCase();
  if(!text.includes(keyword))return;
  const card=node('button');card.type='button';card.dataset.cadAsset=canonicalElectronicsEntry.stem.replace(/-v11$/,'');
  card.dataset.catalogStatus=state;
  card.title='在科学 CAD 内预览 ESP32-S3-DevKitC-1 v1.1、21 个部件与拆装动画';
  const cover=node('span');cover.className='sculta-standard-cover';
  const photo=node('img');photo.alt='';photo.decoding='async';photo.hidden=true;
  const label=node('small','ESP32');label.className='sculta-standard-cover-label';
  cover.append(photo,label);
  // Do not offer a stale or unverified preview when the manifest is missing.
  if(standard?.poster===fixedThumbnail){
   photo.onload=()=>{photo.hidden=false;label.hidden=true};
   photo.onerror=()=>{photo.hidden=true;label.hidden=false;card.dataset.thumbnailStatus='unavailable'};
   photo.src=fixedThumbnail;
  }
  const detail=node('small',state==='verified'?'21 个部件 · 可拆装 GLB':state==='unavailable'?'读取失败 · 点击重试':state==='loading'?'正在核验版本…':'点击核验并打开');
  card.append(cover,node('b',canonicalElectronicsEntry.title),detail);
  card.onclick=run(async()=>{
   const record=standard??await discover();
   if(record)return openElectronics(canonicalElectronicsEntry,record);
   const failure=cards.querySelector('[data-cad-standard-error]');
   failure?.focus({preventScroll:true});
  });
  cards.append(card);
  if(state==='unavailable'){
   const failure=node('div');failure.dataset.cadStandardError='';failure.classList.add('sculta-catalog-error');failure.tabIndex=-1;
   const retry=node('button','重试加载 ESP32');retry.type='button';retry.onclick=()=>void discover();
   const message=node('p',problem);message.setAttribute('role','status');failure.append(message,retry);cards.append(failure);
  }
 }
 function paint(){
  const keyword=query.value.trim().toLowerCase();
  cards.replaceChildren();
  const showStandard=[canonicalElectronicsEntry.title,'ESP32 开发板 MCU USB 统一资产',...(Array.isArray(standard?.keywords)?standard.keywords:[])].join(' ').toLowerCase().includes(keyword);
  canonicalCard(keyword);
  let extraCount=0;
  for(const {entry,record} of reviewed){
   if(![entry.title,record.declaration.labelEn,record.label].join(' ').toLowerCase().includes(keyword))continue;
   const card=node('button');card.type='button';card.dataset.cadAsset=record.declaration.stem;
   const cover=node('span');cover.className='sculta-standard-cover sculta-variant-cover';
   const photo=node('img');photo.alt='';photo.decoding='async';photo.hidden=true;
   const label=node('small','3D');
   photo.onload=()=>{photo.hidden=false;label.hidden=true};photo.onerror=()=>{photo.hidden=true;label.hidden=false};
   photo.src=record.poster;cover.append(photo,label);
   card.append(cover,node('b',entry.title),node('small',record.label+' · 版本锁定'));
   card.onclick=run(()=>openElectronics(entry,record));cards.append(card);extraCount++;
  }
  if(extraProblem&&!keyword){
   const notice=node('div');notice.dataset.cadVariantsError='';notice.classList.add('sculta-catalog-error');
   const message=node('p','补充器件读取失败：'+extraProblem);message.setAttribute('role','status');
   const retry=node('button','重试补充器件');retry.type='button';retry.onclick=()=>void discoverExtras();
   notice.append(message,retry);cards.append(notice);
  }
  let schematicCount=0;
  for(const [id,entry] of Object.entries(catalog)){
   const text=[id,names[id],entry.name,entry.keywords,entry.category,entry.description].join(' ').toLowerCase();
   if(!text.includes(keyword))continue;
   const card=node('button');card.type='button';card.dataset.cadAsset=id;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('aria-hidden','true');
   const p=document.createElementNS(svg.namespaceURI,'path');
   p.setAttribute('d',glyphs[id]||glyphs.ic);svg.append(p);
   card.append(svg,node('b',names[id]||entry.name),node('small',entry.category||entry.name));
   card.title=entry.description||entry.name;
   card.onclick=run(()=>{
    const model=api.read().model;
    if(model.template===id&&Object.entries(entry.parameters).every(([k,f])=>model.parameters[k]===f.default)){home();return}
    api.template(id);
   });
   cards.append(card);schematicCount++;
  }
  const count=schematicCount+extraCount+(showStandard?1:0);
  by('LibraryCount').textContent=count?count+' 种'+(showStandard?(state==='verified'?' · 含正式 ESP32':state==='unavailable'?' · ESP32 加载失败':' · 正在核验 ESP32'):' · 可编辑示意模型'):'没有匹配的器件，试试“ESP32”或“GaN”';
 }
 function discoverExtras(){
  if(!openElectronics||extraJob)return extraJob;
  extraProblem='';
  extraJob=fetchVariantElectronicsManifest().then(m=>{
   reviewed=findImportedVariantAssets(m);
   extraProblem=importedVariantCatalogProblem(reviewed);
  }).catch(e=>{
   reviewed=[];extraProblem=e?.message||'无法读取补充器件清单';
  }).finally(()=>{extraJob=null;paint()});
  return extraJob;
 }
 function discover(){
  if(!openElectronics)return Promise.resolve(null);
  if(pending)return pending;
  state='loading';problem='';cards.dataset.standardCatalog=state;paint();
  pending=fetchCanonicalElectronicsManifest().then(manifest=>{
   standard=resolveElectronics(manifest,canonicalElectronicsEntry);state='verified';return standard;
  }).catch(e=>{
   standard=null;state='unavailable';problem=e?.message||'无法读取正式 ESP32 资产，请重试。';return null;
  }).finally(()=>{
   cards.dataset.standardCatalog=state;pending=null;paint();
  });
  return pending;
 }
 query.oninput=paint;
 by('LibraryClear').onclick=()=>{query.value='';paint();query.focus()};
 paint();
 return {discover(){void discoverExtras();return discover()}};
}
