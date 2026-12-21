import {canonicalElectronicsEntry,createElectronicsScene,fetchCanonicalElectronicsManifest,fetchVariantElectronicsManifest,getImportedVariant,isVariantElectronics,resolveElectronics} from './electronics-assets.mjs';
import {validateScene} from './scene-ir.mjs';

const official='https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html';
const evidence={'official-documented':'官方资料',measured:'已测量',typical:'典型参考',teaching:'教学示意',unknown:'未核实'};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const motions=[['lesson','完整拆装 · 30 秒'],['reveal','揭示与复装 · 10 秒'],['charge','充放电（定性） · 10 秒'],['conduction','竖直沟道（定性） · 10 秒'],['still','组装态 · 10 秒'],['turn','旋转 · 10 秒'],['disassemble','拆解 · 10 秒'],['assemble','复装 · 10 秒']];

// A pinned GLB uses the native Sculta stage. The existing procedural state
// remains intact and no review/size controls are claimed for imported geometry.
export function installScultaImported({by,dialog,node,status,back,insert,lesson,append,canAppend,done}){
 const stage=by('Viewport'), panel=node('section'), tools=node('div'), list=node('div');
 panel.id='scultaImportedPanel';panel.hidden=true;tools.id='scultaImportedTools';tools.hidden=true;
 list.id='scultaImportedParts';list.setAttribute('aria-label','电子部件列表');
 const button=(id,label)=>{const b=node('button',label);b.id='scultaImported'+id;b.type='button';return b};
 const returning=button('Back','返回器件库'),retry=button('Retry','重试加载');
 retry.hidden=true;returning.onclick=back;
 const summary=node('p'),detail=node('section'),dimensions=node('p');
 const selectedCard=node('section'),selectedThumb=node('img'),selectedTitle=node('strong',canonicalElectronicsEntry.title);
 selectedCard.className='sculta-imported-asset-card';selectedThumb.alt='';selectedThumb.hidden=true;
 selectedThumb.onload=()=>{selectedThumb.hidden=false};selectedThumb.onerror=()=>{selectedThumb.hidden=true};
 selectedCard.append(selectedThumb,selectedTitle,node('small','器件库 · 当前器件'));
 detail.id='scultaImportedPart';detail.setAttribute('aria-live','polite');
 const guide=node('a','乐鑫官方 v1.1 引脚及原理图');
 guide.href=official;guide.target='_blank';guide.rel='noopener noreferrer';
 const motion=node('select');motion.id='scultaImportedMotion';motion.setAttribute('aria-label','入轨动画');
 for(const [id,label] of motions)motion.add(new Option(label,id));
 const views=node('select');views.id='scultaImportedViews';views.setAttribute('aria-label','器件视图');
 const narrated=button('Lesson','加入 30 秒有声科普示例');narrated.hidden=!lesson;
 const add=button('Insert','加入 3D 时间轴');add.hidden=true;add.disabled=true;
 const together=button('Together','加入选中场景同框');together.hidden=true;
 by('Status').nextElementSibling.append(add,together);
 const header=node('div');header.className='cad-row';header.append(returning,retry);
 panel.append(header,selectedCard,summary,dimensions,views,node('strong','部件名称与属性'),detail,list,guide);
 if(insert){const label=node('label','入轨动画');label.htmlFor=motion.id;panel.append(label,motion)}
 if(lesson)panel.append(narrated);
 by('Body').querySelector('.cad-editor').append(panel);
 const mode=node('div');mode.className='cad-strip';mode.setAttribute('role','group');mode.setAttribute('aria-label','开发板预览');
 const buttons=new Map([['assemble',button('Assemble','复装')],['explode',button('Explode','爆炸拆解')],['turn',button('Turn','360°')],['demo',button('Demo','演示')]]);
 for(const b of buttons.values())mode.append(b);
 const controls=node('div');controls.className='cad-row';
 const seek=node('input');seek.type='range';seek.min='0';seek.max='100';seek.value='0';
 seek.id='scultaImportedProgress';seek.setAttribute('aria-label','拆装进度');
 const value=node('output','0%');value.htmlFor=seek.id;
 const reset=button('Reset','还原视角'),out=button('Out','拉远'),ins=button('In','拉近');
 controls.append(seek,value,out,ins,reset);tools.append(mode,controls);stage.after(tools);

 const canvas=node('canvas');canvas.id='scultaImportedCanvas';canvas.setAttribute('aria-label','开发板三维预览');
 canvas.tabIndex=0;canvas.title='拖动旋转，滚轮缩放，点击部件查看';
 const ctx=canvas.getContext('2d',{alpha:false});
 let serial=0,work=0,rt=null,current=null,asset=null,ir=null,ready=false,inserting=false,drag=null;
 let progress=0,rotation=0,active='assemble',view={yaw:0,pitch:0,zoom:1};
 const resize=new ResizeObserver(()=>queue());
 const isOpen=()=>!!current;
 const time=()=>{seek.value=String(Math.round(progress*100));value.textContent=seek.value+'%'};
 function update(){
  const variant=current&&isVariantElectronics(current.entry.id), clip=asset?.clips?.[0];
  views.disabled=inserting||!ready;guide.hidden=!!variant;
  narrated.hidden=!lesson||!!variant;
  buttons.get('explode').style.display=variant?'none':'';
  buttons.get('assemble').style.display=variant?'none':'';
  buttons.get('demo').style.display=variant&&!clip?'none':'';
  buttons.get('demo').textContent=variant?(clip?.mode==='charge'?'充放电演示':clip?.mode==='conduction'?'演示电子漂移（定性）':'揭示与复装'):'演示';
  seek.hidden=value.hidden=!!(variant&&!clip);
  for(const [id,b] of buttons){b.setAttribute('aria-pressed',String(active===id));b.disabled=!ready||inserting}
  for(const b of [seek,out,ins,reset,motion,...list.querySelectorAll('button')])b.disabled=!ready||inserting;
  add.hidden=!current||!insert;together.hidden=!current||!append||!canAppend?.();
  add.disabled=together.disabled=narrated.disabled=!ready||inserting;
  returning.disabled=retry.disabled=inserting;time();
 }
 function metadata(r){
  selectedThumb.src=r.poster;
  summary.textContent=r.variant?r.version+' · '+r.label+' · '+r.declaration.note:r.version+' · GLB 原材质 · 几何版本锁定，可拆装与入轨；非参数化固体或电路仿真。';
  const boards=r.hardware?.pcbOutlineMm,pitch=r.hardware?.headerPitchMm,bounds=r.declaration?.visualBoundsMm??r.visualBoundsMm??r.dimensions?.visualMm,body=r.declaration?.nominalBodyMm,pinPitch=r.declaration?.nominalPinPitchMm;
  const isTuple=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(x=>Number.isFinite(x)&&x>0);
  dimensions.textContent=[isTuple(boards,2)?'官方 PCB 外形：'+boards.map(x=>x.toFixed(2)).join(' × ')+' mm':'',
   Number.isFinite(pitch)&&pitch>0?'官方排针间距：'+pitch+' mm':'',
   isTuple(bounds,3)?'模型外包络：'+bounds.join(' × ')+' mm':'',
   isTuple(body,3)?'厂家标称封装（长×宽×高，不含引线）：'+body.join(' × ')+' mm':'',
   Number.isFinite(pinPitch)&&pinPitch>0?'标称引线间距：'+pinPitch+' mm':''].filter(Boolean).join(' ｜ ');
  dimensions.hidden=!dimensions.textContent;
 }
 function showPart(id){
  const p=asset?.parts.find(n=>n.id===id||n.selectionId===id);
  for(const el of list.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.dataset.selection===p?.selectionId));
  if(!p){detail.replaceChildren(node('p','点选三维部件，或从列表选择。'));return}
  detail.replaceChildren(node('strong',p.label+' / '+p.labelEn),node('small',evidence[p.evidence]||evidence.unknown),node('p',p.explanation));
  const parent=asset?.parts.find(n=>n.id===p.parentId);
  if(parent)detail.append(node('small','上级部件：'+parent.label));
  for(const href of (Array.isArray(p.sources)?p.sources:asset?.sources??[]).slice(0,4)){
   if(typeof href!=='string'||!/^https:\/\/(?:(?:docs|dl)\.espressif\.com|www\.infineon\.com|fscdn\.rohm\.com|www\.murata\.com|article\.murata\.com|www\.vishay\.com|www\.koaspeer\.com|toshiba\.semicon-storage\.com|(?:www\.)?wima\.de)\/[^\s]+$/.test(href))continue;
   const a=node('a',href.includes('/schematics/')?'官方电路图':'官方部件资料');
   a.href=href;a.target='_blank';a.rel='noopener noreferrer';detail.append(a);
  }
  if(['thickfilm','film'].includes(asset?.declaration?.model?.source)){
   const port=asset.ports?.find(item=>item.partId===p.id);
   if(port)detail.append(node('p','电气端子：'+port.label+(asset.declaration.model.source==='film'?'':'（无极性）')));
  }
  if(Array.isArray(p.pins)&&p.pins.length&&p.pins.every(n=>typeof n==='string'))
   detail.append(node('p','引脚：'+p.pins.map((n,i)=>(i+1)+': '+n).join(' · ')));
 }
 function paint(){
  if(!ready||!current||!dialog.open)return;
  const w=Math.min(820,Math.max(320,Math.round(stage.getBoundingClientRect().width*devicePixelRatio))),h=Math.round(w*9/16);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  try{
   ctx.drawImage(rt.render(ir,progress*10,w,h,'beauty',{...view,yaw:view.yaw+rotation}),0,0,w,h);
   canvas.dataset.progress=progress.toFixed(3);
   canvas.dataset.frame=String(1+(Number(canvas.dataset.frame)||0));
  }catch(e){ready=false;halt();update();retry.hidden=false;status('三维预览中断：'+e.message,true)}
 }
 function halt(){cancelAnimationFrame(work);work=0}
 function queue(){if(ready&&!work)work=requestAnimationFrame(()=>{work=0;paint()})}
 const ease=x=>x*x*(3-2*x);
 function animate(next){
  if(!ready||inserting)return;
  halt();active=next;update();
  const begin=performance.now(),old=progress,base=rotation;
  const duration=next==='demo'?4800:next==='turn'?4700:1550;
  function tick(now){
   work=0;if(!ready||!current||!dialog.open)return;
   const x=clamp((now-begin)/duration,0,1);
   progress=next==='demo'?(asset?.variant?x:ease(x<=.5?x*2:(1-x)*2)):next==='turn'?old:old+((next==='explode'?1:0)-old)*ease(x);
   rotation=next==='turn'?base+2*Math.PI*x:base;
   paint();time();
   if(ready&&x<1)work=requestAnimationFrame(tick);
  }
  work=requestAnimationFrame(tick);
 }
 for(const [id,b] of buttons)b.onclick=()=>animate(id);
 seek.oninput=()=>{halt();progress=seek.valueAsNumber/100;active=progress===1?'explode':progress===0?'assemble':'scrub';update();queue()};
 reset.onclick=()=>{halt();view={yaw:0,pitch:0,zoom:1};rotation=0;queue()};
 const zoom=f=>{if(ready){view.zoom=clamp(view.zoom*f,.5,2);queue()}};
 out.onclick=()=>zoom(1.18);ins.onclick=()=>zoom(1/1.18);
 canvas.onpointerdown=e=>{if(!ready||!e.isPrimary||e.button!==0)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY}};
 canvas.onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  view.yaw+=dx*.012;view.pitch=clamp(view.pitch+dy*.012,-1.18,1.18);queue();
 };
 canvas.onpointerup=e=>{
  if(ready&&drag&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<5){
   const r=canvas.getBoundingClientRect(),id=rt.pickElectronics((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
   if(id)showPart(id);
  }
  drag=null;
 };
 canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null};
 canvas.onkeydown=e=>{const d={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key];
  if(ready&&d){e.preventDefault();view.yaw+=d[0];view.pitch=clamp(view.pitch+d[1],-1.18,1.18);queue()}};
 canvas.addEventListener('wheel',e=>{if(ready){e.preventDefault();zoom(Math.exp(e.deltaY*.001))}},{passive:false});
 function disposeRuntime(){halt();resize.disconnect();rt?.dispose();rt=null;ready=false;drag=null}
 async function open(entry=canonicalElectronicsEntry,expected,variant=expected?.variant??entry.defaultVariant,explodeOnReady=false){
  const isVariant=isVariantElectronics(entry.id);
  if(!isVariant&&entry.id!==canonicalElectronicsEntry.id)throw Error('此入口仅打开已标准化的电子资产');
  const token=++serial;disposeRuntime();current={entry,expected,variant,explodeOnReady};asset=ir=null;
  views.replaceChildren(...(isVariant?entry.views.map(([id,label])=>new Option(label,id)):[]));views.value=variant??'';views.style.display=isVariant?'':'none';
  progress=0;rotation=0;view={yaw:0,pitch:0,zoom:1};active='assemble';motion.value='lesson';
  selectedThumb.hidden=true;selectedThumb.removeAttribute('src');
  dialog.dataset.cadImported='true';panel.hidden=tools.hidden=false;retry.hidden=true;
  selectedTitle.textContent=entry.title;canvas.setAttribute('aria-label',entry.title+' 三维预览');
  by('Name').textContent=entry.title;by('SourceLabel').textContent='版本锁定 · 3D';
  const placeholder=node('p','正在核对模型版本与 GLB…');placeholder.setAttribute('role','status');
  stage.replaceChildren(placeholder);summary.textContent='正在读取授权资产。';dimensions.hidden=true;list.replaceChildren();showPart();update();
  returning.focus({preventScroll:true});
  const live=()=>token===serial&&current&&dialog.open;
  try{
   const rec=isVariant?getImportedVariant(await fetchVariantElectronicsManifest(),entry,variant):resolveElectronics(await fetchCanonicalElectronicsManifest(),entry);
   if(!live())return;
   if(expected&&(!isVariant||expected.variant===variant)&&rec.sha256!==expected.sha256)throw Error('资产目录已变化，请返回器件库重新选择');
   const initial=isVariant?(rec.clips?.[0]?.mode??'still'):'disassemble';
   const options=isVariant?rec.declaration.modes:motions.filter(([mode])=>!['reveal','charge','conduction'].includes(mode)).map(([mode])=>mode);
   motion.replaceChildren(...motions.filter(([mode])=>options.includes(mode)).map(([mode,label])=>new Option(label,mode)));
   motion.value=isVariant?initial:'lesson';
   const loaded=validateScene(createElectronicsScene(entry,rec,initial,10));
   const {makeGeneratedRuntime}=await import('./generated-runtime.js');
   if(!live())return;
   const engine=makeGeneratedRuntime({mobile:matchMedia('(max-width: 760px)').matches});rt=engine;
   engine.setQuality('edit');await engine.prepare(loaded);
   if(!live())return;
   asset=rec;ir=loaded;metadata(rec);
   const modelParts=new Map(rec.parts.map(p=>[p.id,p]));
   for(const p of rec.parts){
    const item=node('button',p.label);item.type='button';item.title=p.labelEn;
    item.dataset.selection=p.selectionId;item.setAttribute('aria-pressed','false');
    let depth=0,parent=p;while(parent.parentId&&depth<4){depth++;parent=modelParts.get(parent.parentId)}
    item.style.paddingInlineStart=(11+depth*14)+'px';item.onclick=()=>showPart(p.selectionId);list.append(item);
   }
   delete canvas.dataset.progress;delete canvas.dataset.frame;
   stage.replaceChildren(canvas);ready=true;resize.observe(stage);update();paint();
   if(ready){
    status(isVariant?'可旋转，选中部件查看属性。仅展示此视图已核验的动画。':'可拆解或旋转，选中部件查看属性。');
    if(explodeOnReady&&!isVariant)animate('explode');
   }
  }catch(e){
   if(!live())return;
   disposeRuntime();update();retry.hidden=false;
   placeholder.textContent='未加载标准模型，未替换为旧资产。';summary.textContent='可重试或返回器件库。';status(e.message,true);
  }
 }
 retry.onclick=()=>{if(current)void open(current.entry,current.expected,current.variant,current.explodeOnReady)};
 views.onchange=()=>{if(current)void open(current.entry,current.expected,views.value)};
 async function apply(asLesson,asTogether=false){
  if(!ready||inserting||!current||!asset)return;
  inserting=true;halt();update();
  try{
   const kind=asLesson?'lesson':motion.value;
   await (asTogether?append:asLesson?lesson:insert)(validateScene(createElectronicsScene(current.entry,asset,kind,kind==='lesson'?30:10)));
   done();
  }catch(e){status(e.message,true)}
  finally{inserting=false;update()}
 }
 add.onclick=()=>apply(false);together.onclick=()=>apply(false,true);narrated.onclick=()=>apply(true);
 return {open,isOpen,busy:()=>inserting,close(){
  ++serial;current=asset=ir=null;disposeRuntime();delete dialog.dataset.cadImported;
  panel.hidden=tools.hidden=true;update();
 }};
}

