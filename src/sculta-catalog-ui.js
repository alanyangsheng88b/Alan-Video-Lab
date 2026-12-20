import {canonicalElectronicsEntry,fetchCanonicalElectronicsManifest,fetchVariantElectronicsManifest,findImportedVariantAssets,resolveElectronics} from './electronics-assets.mjs';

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
 let standard=null,pending=null,reviewed=[];
 function paint(){
  const keyword=query.value.trim().toLowerCase();
  cards.replaceChildren();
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
   cards.append(card);
  }
  const printCount=cards.childElementCount;
  const text=[canonicalElectronicsEntry.title,'ESP32 开发板 MCU USB 统一资产',...(Array.isArray(standard?.keywords)?standard.keywords:[])].join(' ').toLowerCase();
  if(standard&&text.includes(keyword)){
   const card=node('button');card.type='button';card.dataset.cadAsset=canonicalElectronicsEntry.stem.replace(/-v11$/,'');
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('aria-hidden','true');
   const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',glyphs.pcb);svg.append(p);
   card.append(svg,node('b','ESP32-S3-DevKitC-1 v1.1'),node('small','版本锁定 · 可拆装 GLB'));
   card.title='在科学 CAD 内预览标准开发板、部件说明与拆装动画；资产需授权';
   const seen=standard;
   card.onclick=run(()=>openElectronics(canonicalElectronicsEntry,seen));cards.append(card);
  }
  for(const {entry,record} of reviewed){
   if(![entry.title,record.declaration.labelEn,record.label].join(' ').toLowerCase().includes(keyword))continue;
   const card=node('button');card.type='button';card.dataset.cadAsset=record.declaration.stem;
   const img=node('img');img.src=record.poster;img.alt='';img.loading='lazy';img.width=60;img.height=48;
   card.append(img,node('b',entry.title),node('small','版本锁定 · '+record.label));
   card.onclick=run(()=>openElectronics(entry,record));cards.append(card);
  }
  by('LibraryCount').textContent=cards.childElementCount>printCount?
   cards.childElementCount+' 种 · 含已核验的标准 GLB':cards.childElementCount?cards.childElementCount+' 种 · 可编辑示意模型':
   cards.dataset.standardCatalog==='loading'?'正在检查授权器件…':'没有匹配的已授权器件，试试“电”或“GaN”';
 }
 query.oninput=paint;
 by('LibraryClear').onclick=()=>{query.value='';paint();query.focus()};
 paint();
 return {discover(){
  if(!openElectronics||pending)return pending;
  standard=null;cards.dataset.standardCatalog='loading';paint();
  const extras=fetchVariantElectronicsManifest().then(m=>{reviewed=findImportedVariantAssets(m)}).catch(()=>{reviewed=[]});
  const board=fetchCanonicalElectronicsManifest().then(manifest=>{
   standard=resolveElectronics(manifest,canonicalElectronicsEntry);cards.dataset.standardCatalog='verified';
  }).catch(()=>{
   cards.dataset.standardCatalog='unavailable';
  });
  pending=Promise.all([board,extras]).finally(()=>{
   pending=null;paint();
  });
  return pending;
 }};
}
