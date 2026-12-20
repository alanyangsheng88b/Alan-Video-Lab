import './character-studio.css';
import {createCharacterViewport} from './character-viewport.js';
import {applyCharacterEdits,characterTake,galleryPage,jawIsAuthored,updateCostume} from './character-take.mjs';
import {v11Poses,v11Actions} from './v11-acting.mjs';
import {facePresets} from './face-expressions.mjs';
import {capabilitiesForFace} from './face-pro-commands.mjs';
import {loadVerifiedDesignReference,loadVerifiedPortraitReference} from './face-pro-review.js';
import {loadPortraitReference} from './face-pro-reference.js';
import {cloudTierLabels} from './cloud-reviewed-actor.mjs';

const areas=[
 ['model','模型','M4 21v-1a8 6 0 0 1 16 0v1M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z'],
 ['wardrobe','换装','M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0Z'],
 ['face','表情','M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM8 10h.2M16 10h.2M8 15q4 4 8 0'],
 ['pose','姿势','M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 8l9 2 9-2M12 10v4l-5 7m5-7 5 7'],
 ['motion','动作','M6 3v18l15-9Z'],
 ['render','渲染','M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5']
];
const garments={cap:'棒球帽',shirt:'T 恤',shorts:'短裤',leftShoe:'左鞋',rightShoe:'右鞋'};
const angles={front:'正面',threeQuarter:'45°',profile:'侧面',back:'背面'};
const optics={body:'全身',face:'近景',eyes:'眼睛',brows:'眉毛',nose:'鼻子',mouth:'嘴唇'};
const lights={studio:['摄影棚',{studio:true,shadow:true,exposure:1.1,environment:.4,lut:'neutral'}],
 warm:['暖柔光',{studio:true,shadow:true,exposure:1.19,environment:.58,lut:'warm'}],
 film:['电影感',{studio:true,shadow:true,exposure:.97,environment:.3,lut:'film',vignette:.23}]};
const el=(tag,cls='',label='')=>{
 const n=document.createElement(tag);if(cls)n.className=cls;if(label)n.textContent=label;return n;
};
function button(label,fn,cls=''){
 const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;
}
function icon(path){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
  'stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg;
}
function select(id,title,items,active,change){
 const label=el('label','cs-line',title),input=el('select');input.id=id;
 for(const {id:key,label:name} of items)input.append(new Option(name,key));
 input.value=active;input.onchange=()=>change(input.value,input);label.append(input);return label;
}
function slider(id,title,min,max,step,active,format,change){
 const label=el('label','cs-slider',title),output=el('output','',format(active)),input=el('input');input.type='range';
 Object.assign(input,{min,max,step,value:active,id});input.oninput=()=>{output.textContent=format(+input.value);change(+input.value)};
 label.append(output,input);return label;
}
const set=(node,txt)=>{if(node.textContent!==txt)node.textContent=txt};
const isPhone=()=>matchMedia('(max-width:850px), (max-height:500px)').matches;

// Attach the dedicated entry to the installed studio, not to a parallel
// character model. A removed editor must not retain its project or renderer.
const installed = new WeakMap();
export function openCharacterWorkspace(session) {
 const launcher = document.getElementById('openCharacterStudio');
 if (launcher) installed.get(launcher)?.(session);
}

export function installCharacterStudio({app,nav,ready,sample,pause,guard,insert,notice,models,reviewAssets,leasePreview,currentTake}){
 const launch=button('角色工作室',()=>open());launch.id='openCharacterStudio';
 installed.set(launch,open);
 launch.prepend(icon(areas[0][2]));launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-controls','characterStudio');
 nav.insertBefore(launch,nav.querySelector('#openMotionLibrary'));
 const route=new URLSearchParams(location.search).get('studio')==='character';
 if(!route)return;
 // A character deep link should stay one tap away after returning to the
 // timeline. Move the same button, never create a second editor or shortcut.
 queueMicrotask(()=>{
  const start=app.querySelector('#oneQuick #oneStart');if(!start)return;
  const slot=document.createComment('character tools');launch.before(slot);
  const roomy=matchMedia('(min-width:360px)');
  const place=()=>{
   launch.replaceChildren(icon(areas[0][2]),el('span','',roomy.matches?'角色':'角色工作室'));
   launch.setAttribute('aria-label','角色工作室');launch.title='角色工作室';
   if(roomy.matches)start.after(launch);else slot.after(launch);
  };
  place();roomy.addEventListener('change',place);
 });
 if(!sample){Promise.resolve(ready).then(()=>open());return}
 const loaded=()=>!app.inert&&['ready','local'].includes(app.dataset.sampleState);
 if(loaded())open();
 else new MutationObserver((_,watcher)=>{
  if(loaded()){watcher.disconnect();open()}
  else if(app.dataset.sampleState==='failed')watcher.disconnect();
 }).observe(app,{attributes:true,attributeFilter:['data-sample-state','inert']});

 function open(session){
  if(!guard()||document.getElementById('characterStudio'))return notice('请先结束录制或导出。');
  pause();
  const lifecycle=new AbortController();
  const dialog=el('dialog');dialog.id='characterStudio';dialog.setAttribute('aria-label','Alan 角色工作室');
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  const heading=el('div','cs-heading'),title=el('strong','','Alan 人物工作台'),model=el('span','cs-model');
  const close=button('返回剪辑',()=>dialog.close(),'cs-close');close.id='characterClose';
  const review=reviewAssets?.(),baselineVersion=review?.comparisonVersion,refit=baselineVersion==='V11.2';
  const currentVersion=refit?'V11.3':'V11';
  const target=route&&!session?null:currentTake?.({preserveFrame:!!session});
  let editing=!!target&&!target.unavailable;
  const costume=target?.source.presenter.wardrobe??{};
  const previous=target?.source.presenter.face?.clips?.find(c=>c.id==='character-pose');
  const originalFace={intensity:previous?.intensity??1,expression:previous?.preset,entry:previous?.entry,exit:previous?.exit};
  const drafts={
   append:{duration:4,speed:1,intensity:1,expression:null,wardrobe:{},acting:null,light:lights.studio[1],shot:'wide'},
   current:{duration:target?.source.duration,speed:1,wardrobe:costume,...originalFace}
  };
  const mode=()=>editing?'current':'append';
  let state=drafts[mode()];
  // Recompile from immutable input on every audition. Only the checked IR
  // passed to commit below may enter the shared project / undo history.
  function compile(draft){
   if(!editing)return characterTake(draft);
   const changeFace=Object.keys(originalFace).some(key=>draft[key]!==originalFace[key]);
   const changedCostume=Object.keys(garments).some(key=>draft.wardrobe[key]!==costume[key]);
   return applyCharacterEdits(target.source,{...draft,expression:changeFace?draft.expression:null,
    wardrobe:changedCostume?draft.wardrobe:undefined});
  }
  // Do not stringify a full CAD mesh for every slider event.
  const editable=ir=>JSON.stringify([ir.duration,ir.presenter,ir.camera,ir.cinema]);
  const initial=editing?editable(target.source):null;
  // Switching the edit destination in the dedicated workspace is destructive
  // only after explicit discard. Keep the unmodified append take clean.
  const pristine=session?{...drafts}:null;
  const cleanAppend=session?editable(characterTake(drafts.append)):null;
  let audition=compile(state);
  const hasChange=()=>!editing||editable(audition)!==initial;
  const scope=select('characterTarget','应用位置',[
   ...(editing?[{id:'current',label:'当前 · '+target.range}]:[]),{id:'append',label:'新增至片尾'}
  ],mode(),id=>{
   const switchTo=()=>{
    view.pause();
    drafts[mode()]=session?pristine[mode()]:state;
    editing=id==='current';state=drafts[id];destination.value=id;
    light=Object.keys(lights).find(k=>lights[k][1]===state.light)??'keep';
    refresh({},.88);resetGallery();
   };
   if(!session)return switchTo();
   destination.value=mode();
   if(id!==mode())session.confirmDiscard(switchTo,true);
  });
  scope.hidden=!editing;
  const destination=scope.querySelector('select');
  destination.disabled=true;
  if(target)destination.title=target.name;
  title.prepend(icon(areas[0][2]));heading.append(title,model,close);
  const tabs=el('nav','cs-tabs');tabs.setAttribute('aria-label','角色工具');
  const stage=el('div','cs-stage'),canvas=el('canvas');canvas.id='characterPreview';
  canvas.setAttribute('aria-label','实时三维角色：拖动旋转，按住 Shift 拖动平移，滚轮缩放');canvas.dataset.rendered='false';
  const bar=el('div','cs-angles'),controls=el('div','cs-controls');
  const play=button('播放',()=>view.playing?view.pause():view.play());play.id='characterPlay';
  const clock=el('output','','0.88 s'),seek=el('input');seek.id='characterTime';seek.type='range';seek.min=0;seek.max=4;seek.step=.01;
  seek.setAttribute('aria-label','预览时间（秒）');
  // pause() reports the current clock synchronously. Seek first so keyboard
  // changes cannot be overwritten by the preceding frame's slider value.
  seek.oninput=()=>{view.seek(+seek.value);view.pause()};
  controls.append(play,seek,clock);
  for(const [name,label] of Object.entries(angles)){
   const b=button(label,()=>{view.pause();view.setAngle(name)});b.dataset.csAngle=name;bar.append(b);
  }
  const lens=button('全身',()=>view.useLens(framing==='body'?'face':'body'));lens.id='characterLens';
  bar.append(lens);
  const zoom=el('div','cs-zoom');
  for(const [sign,label,factor] of [['+','放大',1.18],['−','缩小',1/1.18]]){
   const b=button(sign,()=>view.zoom(factor));b.setAttribute('aria-label',label);zoom.append(b);
  }
  const picture=el('div','cs-picture');
  const pan=button('',()=>{panMode=!panMode;pan.setAttribute('aria-pressed',String(panMode))});
  pan.append(icon('M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3'));
  pan.setAttribute('aria-label','平移模式');pan.title='平移模式';pan.setAttribute('aria-pressed','false');zoom.append(pan);
  const compare=button('查看 '+baselineVersion,toggleComparison);compare.id='characterCompare';compare.hidden=!baselineVersion;
  compare.setAttribute('aria-pressed','false');
  const reference=button('角色设定图',toggleReference);reference.id='characterReference';reference.hidden=!refit||!review.referenceUrl;
  reference.setAttribute('aria-pressed','false');
  const comparisons=el('div','cs-compare');comparisons.hidden=compare.hidden&&reference.hidden;comparisons.append(compare,reference);
  const design=el('img','cs-reference');design.id='characterDesignImage';reference.setAttribute('aria-controls',design.id);design.alt='原始角色设定图（视觉参考，不是模型画面）';design.hidden=true;
  const missing=el('div','cs-asset-warning');missing.hidden=true;missing.setAttribute('role','status');
  missing.append(el('strong','','原版 Alan 暂不可用'),el('p','','请在模型面板重试、选择其他原版精度，或主动使用基础模型。'));
  picture.append(canvas,design,zoom,comparisons,missing);stage.append(bar,picture,controls);
  const panel=el('div','cs-panel');panel.id='characterPanel';
  const picker=el('div','cs-picker'),inspector=el('div','cs-inspector');
  const tools=el('div','cs-tune');
  panel.append(picker,inspector);
  const gotoTools=button('调整参数 ↓',()=>{panel.scrollTop=inspector.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop-10},'cs-link');
  inspector.append(button('预设 ↑',()=>{panel.scrollTop=0},'cs-link'));
  const selected=el('b','cs-choice'),summary=el('div','cs-current');
  summary.append(el('span','','正在预览'),selected);
  inspector.append(summary,tools);
  const foot=el('div','cs-foot'),status=el('div','','正在准备 Alan…');status.id='characterStatus';status.setAttribute('role','status');
  const apply=button('添加到片尾',()=>{
   try{
    if(!guard()||pending||!view.ready)throw Error('模型尚未准备好，请稍后再试');
    if(models?.cloudReview?.blocked())throw Error('请选择经过核验的原版，或明确选用基础模型。');
    if(!hasChange())throw Error('请先选择预设或调整参数。');
    if(editing)target.commit(audition);else insert(audition,{preserveFrame:!!session});
    dialog.close('applied');notice(editing?'已更新人物 · '+target.range+'，可撤销。':'已将角色、服装和表演一起添加到片尾，可撤销。');
   }catch(e){fail(e)}
  });
  apply.id='characterApply';apply.disabled=true;foot.append(status,scope,apply);
  dialog.append(heading,tabs,stage,panel,foot);document.body.append(dialog);
  let panMode=false,baseline=null,referenceUrl=null;

  let tab=route&&!session?'model':'face',framing='face',page=0,group='',pending=true,parts=[],caps,pose,light=editing?'keep':'studio',tier=isPhone()?'edit':'preview';
  const info=s=>set(status,s);
  const fail=e=>{info(e?.message||'预览失败');if(!view?.ready){apply.disabled=true;pending=false}};
  function showMissing(active){
   missing.hidden=!active;
   canvas.style.visibility=active?'hidden':'';
   for(const b of [...bar.children,...zoom.children,play,seek])b.disabled=active;
  }
  const view=createCharacterViewport({canvas,onError:fail,
   onReady(capabilities,diagnostic){
    if(!dialog.open)return;
    caps=capabilities;pose=diagnostic;
    parts=(pose.wardrobeParts??[]).filter(p=>Object.hasOwn(garments,p));
    pending=false;apply.disabled=!hasChange()||!!models?.cloudReview?.blocked();destination.disabled=false;seek.max=audition.duration;
    for(const b of tabs.children)b.disabled=false;
    showMissing(false);
    set(model,models?.cloudReview?.historicalReference()?'仅供查看 · 基础参考，不是原版':
     app.dataset.motionDisplayModel||(app.dataset.sampleModel?'Alan '+app.dataset.sampleModel:session?'基础模型 · 非 V11.3':'Alan'));
    if(session&&!parts.length)set(model,model.textContent+' · 此模型不支持换装');
    show();
   },
   onFrame({time,playing,angle,lens:current}){
    framing=current;syncCompare();
    set(lens,current==='body'?'近景':'全身');set(play,playing?'暂停':'播放');play.setAttribute('aria-pressed',String(playing));set(clock,time.toFixed(2)+' s');
    if(!seek.matches(':active'))seek.value=time;
    for(const b of bar.querySelectorAll('[data-cs-angle]'))b.setAttribute('aria-pressed',String(b.dataset.csAngle===angle));
    for(const b of panel.querySelectorAll('[data-cs-lens]'))b.setAttribute('aria-pressed',String(b.dataset.csLens===current));
   }
  });
  const pointers=new Map();
  canvas.onpointerdown=e=>{
   if(pointers.size>=(session?2:1))return;
   canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointermove=e=>{
   const pointer=pointers.get(e.pointerId);
   if(!pointer)return;
   pointers.set(e.pointerId,e);
   const dx=e.clientX-pointer.clientX,dy=e.clientY-pointer.clientY;
   if(pointers.size===2){
    const other=[...pointers.values()].find(p=>p!==e);
    const span=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);
    if(span(pointer)>8&&span(e)>8)view.zoom(span(e)/span(pointer));
    view.pan(dx/2,dy/2);
   }else if(panMode||e.shiftKey||(e.buttons&6))view.pan(dx,dy);
   else view.orbit(dx,dy);
  };
  canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.onwheel=e=>{e.preventDefault();view.zoom(e.deltaY>0?.9:1.11)};
  dialog.addEventListener('close',()=>{lifecycle.abort();view.dispose();baseline?.dispose();if(referenceUrl)URL.revokeObjectURL(referenceUrl);dialog.remove()},{once:true});

  function syncCompare(){
   compare.setAttribute('aria-pressed',String(view.comparing));
   if(!compare.disabled)set(compare,view.comparing?'返回 '+currentVersion:'查看 '+baselineVersion);
  }
  function closeReference(){design.hidden=true;reference.setAttribute('aria-pressed','false')}
  for(const type of ['click','input','change'])dialog.addEventListener(type,e=>{
   if(!design.hidden&&e.target!==reference&&e.target.closest?.('button,input,select,img'))closeReference();
  },{capture:true,signal:lifecycle.signal});
  async function toggleReference(){
   if(reference.hidden||reference.disabled)return;
   if(!design.hidden){closeReference();return}
   view.pause();
   reference.disabled=true;
   try{
    if(!referenceUrl){
     const blob=await loadVerifiedDesignReference(review.referenceUrl,lifecycle.signal);
     if(lifecycle.signal.aborted)return;
     referenceUrl=URL.createObjectURL(blob);design.src=referenceUrl;await design.decode();
    }
    if(lifecycle.signal.aborted)return;
    design.hidden=false;reference.setAttribute('aria-pressed','true');
   }catch(err){if(dialog.open)fail(err);if(referenceUrl)URL.revokeObjectURL(referenceUrl);referenceUrl=null}
   finally{reference.disabled=false}
  }
  async function toggleComparison(){
   if(!review?.comparisonUrl||!view.ready||pending)return;
   view.pause();
   if(!design.hidden)closeReference()
   if(view.comparing){view.compare(baseline,false);syncCompare();return}
   compare.disabled=true;set(compare,'正在加载 '+baselineVersion+'…');
   try{
    if(!baseline){
     const bytes=await loadVerifiedPortraitReference(review.comparisonUrl,lifecycle.signal);
     const result=await loadPortraitReference(bytes,baselineVersion);
     if(lifecycle.signal.aborted){result.dispose();return}
     baseline={...result,version:baselineVersion};
    }
    if(framing==='body')view.useLens('face');
    view.compare(baseline,true);
   }catch(err){if(dialog.open)fail(err)}
   finally{compare.disabled=false;if(dialog.open)syncCompare()}
  }

  function refresh(next,at){
   try{
    const draft={...state,...next},ir=compile(draft);audition=ir;
    const changed=hasChange();apply.disabled=!changed||!!models?.cloudReview?.blocked();
    state=draft;seek.max=ir.duration;view.change(ir,at);
    if(session)dialog.dataset.dirty=String(editing?changed:editable(ir)!==cleanAppend);
    const chosen=state.acting?.pose??state.acting?.action;
    const body=(state.acting?.pose?v11Poses:v11Actions).find(p=>p.id===chosen);
    const mood=facePresets.find(p=>p.id===state.expression);
    info([body?.label??(editing?'原动作':'站立'),mood?.label,state.duration+' 秒'].filter(Boolean).join(' · '));
    mark();
   }catch(e){fail(e)}
  }
  function showStride(){
   const speed=panel.querySelector('#characterSpeed');
   if(speed)speed.disabled=!state.acting?.action;
   const row=panel.querySelector('#characterStride')?.parentElement;
   if(row)row.style.display=['walk','approach','pause'].includes(state.acting?.action)?'':'none';
  }
  function mark(){
   showStride();
   const acting=(state.acting?.pose?v11Poses:v11Actions).find(p=>p.id===(state.acting?.pose??state.acting?.action));
   const mood=facePresets.find(p=>p.id===state.expression);
   set(selected,[acting?.label??(editing?'原动作':'站立'),mood?.label,state.duration+' 秒'].filter(Boolean).join(' · '));
   for(const b of panel.querySelectorAll('.cs-card')){
    const d=b.dataset;
    const active=d.csPart?(state.wardrobe[d.csPart]??'original')===d.csStyle:
     d.csExpression?state.expression===d.csExpression:d.csPose?state.acting?.pose===d.csPose:state.acting?.action===d.csMotion;
    b.setAttribute('aria-pressed',String(active));
   }
  }
  function resetGallery(){page=0;group='';show()}
  for(const [id,label,path] of [areas[2],areas[3],areas[4],areas[1],areas[0],areas[5]]){
   const b=button(session&&id==='wardrobe'?'服装':label,()=>{
    view.pause();tab=id;view.useLens(id==='face'||id==='wardrobe'&&parts[0]==='cap'?'face':id==='model'?framing:'body');resetGallery();
   });
   b.dataset.csTab=id;b.prepend(icon(path));b.disabled=true;
   b.setAttribute('aria-controls',panel.id);tabs.append(b);
  }
  const cloud=models?.cloudReview;
  const cloudState={available:null,checking:false,error:'',loading:null};
  function drawCloud(){
   const box=picker.querySelector('#characterCloudAssets');
   if(!box)return;
   const busy=cloudState.loading!==null;
   const state=el('p','cs-tip',cloudState.error||(cloudState.checking?'正在检查可用的原版模型…':
    cloudState.available?.length?'请选择已开放的 V11.3 档位。未开放的档位不会降级替代。':'暂时没有可加载的私有云端模型。'));
   state.setAttribute('role','status');
   box.replaceChildren(el('h3','','私有云端 Alan V11.3'),state);
   const rescan=button(cloudState.error?'重试检查':'刷新可用档位',checkCloud);
   rescan.disabled=cloudState.checking||busy;
   box.append(rescan);
   if(cloudState.available){
    const activeTier=cloud.current(),options=el('div','cs-options');
    for(const [id,label] of Object.entries(cloudTierLabels)){
     const b=button(activeTier===id?label+'档 · 当前':'加载'+label+'档',()=>switchCloud(id));
     b.disabled=busy||cloudState.checking||activeTier===id||!cloudState.available.includes(id);
     b.title=cloudState.available.includes(id)?'':'此档位未开放或没有原件';
     options.append(b);
    }
    box.append(options);
   }
   if(cloud.blocked())box.append(el('p','cs-tip',cloud.blocked()));
   if(cloud.current()||cloud.blocked()){
    const restore=button('改用公开基础模型',()=>switchCloud(null));
    restore.disabled=busy;box.append(restore);
   }
   if(busy&&cloudState.loading){
    const progress=el('progress');progress.id='characterCloudAssetProgress';progress.max=1;progress.value=0;
    progress.setAttribute('aria-label','原版人物模型下载进度');
    box.append(progress);
   }
   box.append(el('p','cs-tip','本浏览器仅为当前工程记住档位和版本。刷新会重新验证原版，不保存私有云端模型文件，也不上传本机文件。'));
  }
  async function checkCloud(){
   if(!dialog.open||lifecycle.signal.aborted||cloudState.checking||cloudState.loading!==null)return;
   cloudState.checking=true;cloudState.error='';drawCloud();
   try{cloudState.available=await cloud.availability({signal:lifecycle.signal})}
   catch(e){cloudState.available=null;cloudState.error=e?.message||'无法查询私有模型'}
   finally{cloudState.checking=false;if(dialog.open)drawCloud()}
  }
  async function switchCloud(tier){
   if(pending||!guard()||cloudState.loading!==null)return;
   cloudState.loading=tier??'';cloudState.error='';
   pending=true;view.pause();apply.disabled=true;destination.disabled=true;
   for(const b of tabs.children)b.disabled=true;
   const local=picker.querySelector('#characterLocalReviewedActor');
   const localControls=[...(local?.closest('.cs-local-model')?.querySelectorAll('button,input')??[])];
   for(const b of localControls)b.disabled=true;
   drawCloud();info(tier?'正在下载原版模型…':'正在切换基础模型…');
   try{
    if(tier)await cloud.load(tier,{signal:lifecycle.signal,isOpen:()=>dialog.open&&guard(),onProgress(done,total){
     const progress=picker.querySelector('#characterCloudAssetProgress');
     if(progress){progress.max=total;progress.value=done}
     info(done===total?'正在验证原版模型…':'正在下载原版模型 · '+Math.floor(done/total*100)+'%');
    }});else await cloud.clear();
    if(!dialog.open)return;
    await leasePreview?.(lifecycle.signal);await view.load(audition);
   }catch(e){
    if(!dialog.open)return;
    pending=false;apply.disabled=!view.ready||!hasChange()||!!models?.cloudReview?.blocked();destination.disabled=false;
    for(const b of tabs.children)b.disabled=!view.ready;
    cloudState.error=e?.message||'模型加载失败';fail(e);
   }finally{
    cloudState.loading=null;
    if(dialog.open){
     for(const b of localControls)b.disabled=false;
     drawCloud();
    }
   }
  }
  function show(){
   const queue=[];
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.csTab===tab));
   dialog.dataset.section=tab;
   set(apply,editing?'应用到当前片段':session?'添加 Alan 到片尾':'添加到片尾');
   picker.replaceChildren(gotoTools);tools.replaceChildren();panel.scrollTop=picker.scrollTop=inspector.scrollTop=0;
   if(target?.unavailable)tools.append(el('p','cs-tip',target.unavailable));
   const subtitle=txt=>tools.append(el('h3','',txt));
   const note=txt=>tools.append(el('p','cs-tip',txt));
   const hint=s=>picker.append(el('p','cs-tip',s));
   const section=s=>picker.append(el('h3','',s));
   const grid=()=>{const g=el('div','cs-grid');picker.append(g);return g};
   function card(g,label,attrs,scene,choose,face=false,at=.88){
    const b=button('',choose,'cs-card'),image=el('canvas');
    image.width=image.height=140;image.dataset.rendered='false';image.setAttribute('aria-hidden','true');
    b.append(image,el('span','',label));Object.assign(b.dataset,attrs);
    g.append(b);queue.push({canvas:image,scene,at,face});
   }
   const still={wardrobe:state.wardrobe,duration:4,speed:1,intensity:1};
   if(tab==='model'){
    section('人物与镜头');
    if(pose){
     const summary=el('div','cs-stats');
     for(const [num,label] of [[pose.bones.length,'骨骼'],[(caps.arkitCount??0)+'/52','面部通道'],[parts.length,'可换部件']]){
      const item=el('div');item.append(el('b','',String(num)),el('span','',label));summary.append(item);
     }
     tools.append(summary);
    }
    if(models?.choices?.length>1){
     picker.append(select('characterLOD','模型精度',models.choices,models.current(),async(id,input)=>{
      pending=true;view.pause();apply.disabled=true;input.disabled=true;destination.disabled=true;
      for(const b of tabs.children)b.disabled=true;
      info('正在切换模型…');
      try{
       await models.select(id,{signal:lifecycle.signal,isOpen:()=>dialog.open});
       if(dialog.open)await view.load(audition);
      }catch(e){
       if(!dialog.open)return;
       pending=false;input.disabled=false;input.value=models.current();apply.disabled=!view.ready||!hasChange()||!!models?.cloudReview?.blocked();destination.disabled=false;
       for(const b of tabs.children)b.disabled=false;
       fail(e);
      }
     }));
    }
    if(cloud){
     const box=el('section');box.id='characterCloudAssets';picker.append(box);drawCloud();
     if(cloudState.available===null&&!cloudState.error&&!cloudState.checking)queueMicrotask(checkCloud);
    }
    if(models?.localReview){
     const local=models.localReview,pick=el('input');
     pick.id='characterLocalReviewedActor';pick.type='file';pick.accept='.glb';pick.hidden=true;
     const choose=button('使用本机 Alan V11.3',()=>pick.click());
     const controls=[choose];
     async function switchLocal(action){
      pending=true;view.pause();apply.disabled=true;destination.disabled=true;
      for(const b of [...tabs.children,...controls])b.disabled=true;
      info('正在核验与切换模型…');
      try{await action();if(dialog.open){await leasePreview?.(lifecycle.signal);await view.load(audition)}}
      catch(error){
       if(!dialog.open)return;
       pending=false;apply.disabled=!view.ready||!hasChange()||!!models?.cloudReview?.blocked();destination.disabled=false;
       for(const b of tabs.children)b.disabled=!view.ready;
       for(const b of controls)b.disabled=false;
       fail(error);
      }
     }
     pick.onchange=()=>{const file=pick.files?.[0];if(file)switchLocal(()=>local.load(file,()=>dialog.open&&!lifecycle.signal.aborted));pick.value=''};
     if(local.selected()||local.warning())controls.push(button('清除本机角色偏好',()=>switchLocal(()=>local.clear())));
     const localBox=el('div','cs-local-model');localBox.append(...controls,pick);picker.append(localBox);
     hint('明确选择后，已核验模型会仅在当前浏览器保存，并用于此网站的各项目。模型不上传，也不随工程同步。');
     if(local.warning())hint(local.warning());
    }
    if(!pose){
     info('请先选择可用的原版 Alan。');
     return;
    }
    section('观察部位');
    const row=el('div','cs-options');
    for(const [name,label] of Object.entries(optics)){
     const b=button(label,()=>view.useLens(name));b.dataset.csLens=name;
     b.setAttribute('aria-pressed',String(framing===name));row.append(b);
    }
    picker.append(row);note('拖动旋转，滚轮缩放，按住 Shift 拖动或点十字按钮平移。观察视角不改变成片镜头。');
    if(baselineVersion)note('「查看 '+baselineVersion+'」保持相同面部视角、时刻和灯光。最高档是特写候选，不是正式 Ultra。');
    info(session?'点「服装」或「表情」试一试':'点「换装」或「表情」试一试');
   }
   if(tab==='wardrobe'){
    section('服装与配件');
    if(!parts.length){
     hint('此模型没有绑定可拆卸服装。请使用带服装分区的 Alan 模型。');
     info('当前角色不支持换装。');mark();view.cards(queue);return;
    }
    function previewWardrobe(next,part){
     const before=state.wardrobe;
     if(!Object.keys(garments).some(key=>(before[key]??'original')!==(next[key]??'original')))return;
     refresh({wardrobe:next});
     if(before===state.wardrobe)return;
     // Each card overrides its own garment. Changing that garment only
     // invalidates the other rows, not the entire DOM or the focused button.
     view.cards(queue.filter(item=>!part||item.canvas.parentElement?.dataset.csPart!==part),{merge:true});
    }
    for(const part of parts){
     section(garments[part]);const g=grid();
     for(const [style,label] of [['original','原装'],['studio','棚拍'],['off','卸下']]){
      const one=()=>updateCostume(state.wardrobe,part,style);
      card(g,label,{csPart:part,csStyle:style},()=>characterTake({...still,wardrobe:one()}),
       ()=>{view.pause();view.useLens(part==='cap'?'face':'body');const next=one();
        if((state.wardrobe[part]??'original')!==style)previewWardrobe(next,part)},part==='cap');
      g.lastChild.setAttribute('aria-label',garments[part]+' · '+label);
     }
    }
    subtitle('服装搭配');
    note('点卡片切换单件服装。棚拍为换色材质，卸下衣物后部分区域可能露空。');
    const restore=button('恢复试穿前的搭配',()=>{view.pause();previewWardrobe(editing?costume:{})});
    tools.append(restore);info('服装只写入目标片段，其他片段不变。');
   }
   if(tab==='face'){
    section('表情预设');
    subtitle('表情调整');
    const sourceFace=editing?target.source.presenter.face:{};
    const supported=capabilitiesForFace(caps,editing?{ir:target.source}:null);
    const start=editing?previous?.start??0:0,span=editing?previous?.duration??state.duration:state.duration;
    const peakTime=id=>start+Math.min(id==='wink'?.36:.88,span*.5);
    const asPercent=x=>Math.round(x*100)+'%';
    // A first drag can audition a smile immediately. Merely opening a
    // workspace must never overwrite an existing character's performance.
    const suggestSmile=!!session&&!state.expression&&supported.smile?.enabled;
    const intensity=slider('characterIntensity',suggestSmile?'试调微笑强度':'表情强度',0,1,.01,suggestSmile?0:state.intensity,asPercent,value=>{
     const expression=state.expression??'smile';
     view.pause();refresh({intensity:value,expression},peakTime(expression));
     if(session)syncIntensity();
    });
    intensity.querySelector('input').disabled=!state.expression&&!suggestSmile;tools.append(intensity);
    function syncIntensity(){
     intensity.querySelector('input').disabled=false;
     intensity.firstChild.textContent='表情强度';
     intensity.querySelector('input').value=state.intensity;
     set(intensity.querySelector('output'),asPercent(state.intensity));
     for(const input of advanced.querySelectorAll('.cs-slider input'))input.disabled=false;
    }
    if(caps.arkitChannels?.includes('jawOpen')){
     if(!jawIsAuthored(sourceFace)){
      tools.append(slider('characterJaw','下颌开合',0,1,.01,state.jaw??sourceFace?.controls?.jawOpen?.[0]?.value??0,
       asPercent,value=>{view.pause();refresh({jaw:value})}));
     }else note('保留已有语音口型与下颌曲线。');
    }
    if(caps.gaze)tools.append(slider('characterGaze','注视目标',0,1,.01,state.gaze??sourceFace?.gaze??0,
     asPercent,gaze=>{view.pause();refresh({gaze})}));
    const advanced=el('details','cs-advanced');
    advanced.append(el('summary','','过渡与眨眼'));
    for(const [key,name] of [['entry','渐入'],['exit','渐出']]){
     const timing=slider('character'+key,name,0,Math.min(5,span),.01,
      state[key]??(state.expression==='wink'?(key==='entry'?.19:.24):(key==='entry'?.31:.34)),
      v=>v.toFixed(2)+' 秒',value=>{
       view.pause();const length=state.expression==='wink'?Math.min(.79,span):span;
       refresh({[key]:value},start+(key==='entry'?Math.min(length,value)*.5:length-Math.min(length,value)*.5));
      });
     timing.querySelector('input').disabled=!state.expression;advanced.append(timing);
    }
    if(caps.blink){
     const label=el('label','cs-line','自然眨眼'),blink=el('input');
     blink.type='checkbox';blink.checked=state.blink??sourceFace?.blink??true;
     blink.onchange=()=>refresh({blink:blink.checked});label.append(blink);advanced.append(label);
    }
    tools.append(advanced,button('还原表情',()=>{
     view.pause();refresh({jaw:null,gaze:null,blink:null,...(editing?originalFace:{entry:null,exit:null,intensity:1,expression:null})});show();
    }));
    const list=facePresets.filter(item=>supported[item.id]?.enabled);
    if(list.length<facePresets.length)hint('当前模型支持 '+list.length+' 种表情。未绑定的预设不会展示。');
    if(list.length<facePresets.length&&models?.localReview){
     hint('当前不是受控的完整 Alan V11.3。可通过「模型」选取原始 GLB，以使用真正绑定的预设。');
     picker.append(button('前往模型并选择本机 Alan V11.3',()=>tabs.querySelector('[data-cs-tab=model]')?.click()));
    }
    if(list.length<facePresets.length&&cloud)
     picker.append(button('前往模型查看私有云端 Alan V11.3',()=>tabs.querySelector('[data-cs-tab=model]')?.click()));
    const g=grid();
    for(const {id,label} of list){
     const peak=id==='wink'?.36:.88;
     card(g,label,{csExpression:id},()=>characterTake({...still,expression:id}),()=>{
      view.pause();view.useLens('face');refresh({expression:id},peakTime(id));
      if(session)syncIntensity();
      else for(const input of [intensity,...advanced.querySelectorAll('.cs-slider')])input.querySelector('input').disabled=false;
     },true,peak);
    }
    info('选预设看效果，返回剪辑可逐帧微调。');
   }
   if(tab==='pose'||tab==='motion'){
    const moving=tab==='motion',type=moving?'action':'pose',list=moving?v11Actions:v11Poses;
    section(moving?'动作与节奏':'姿势库');
    if(moving&&baselineVersion){
     const check=el('div','cs-options');
     for(const id of ['explain','point','walk','pivot','chip']){
      const item=list.find(p=>p.id===id);
      if(item)check.append(button(id==='chip'?'捏取器件（示意）':item.label,()=>{
       view.pause();view.useLens('body');refresh({acting:{action:id}},0);view.play();
      }));
     }
     subtitle('常用动作');tools.append(check);
    }
    if(moving){
     subtitle('节奏调整');tools.append(slider('characterSpeed','动作速度',.25,2,.05,state.speed,x=>x.toFixed(2)+'×',speed=>refresh({speed})),
      slider('characterStride','行走步幅',.65,1.2,.05,state.stride??1,x=>Math.round(x*100)+'%',stride=>refresh({stride})));
     showStride();
    }
    const groups=[...new Set(list.map(p=>p.group).filter(Boolean))];
    if(groups.length>1)picker.append(select('characterGroup','分类',[{id:'',label:'全部 · '+list.length},...groups.map(id=>({id,label:id}))],
     group,id=>{group=id;page=0;show()}));
    const batch=galleryPage(group?list.filter(p=>p.group===group):list,page);
    if(batch.pages>1){
     const nav=el('div','cs-pager'),prev=button('上一页',()=>{page--;show()}),next=button('下一页',()=>{page++;show()});
     prev.disabled=batch.index===0;next.disabled=batch.index+1===batch.pages;
     nav.append(prev,el('span','',(batch.index+1)+' / '+batch.pages),next);picker.append(nav);
    }
    const g=grid();
    for(const {id,label} of batch.items){
     const acting={[type]:id};
     card(g,label,moving?{csMotion:id}:{csPose:id},()=>characterTake({...still,acting}),()=>{
      view.pause();view.useLens('body');refresh({acting},moving?0:.88);if(moving)view.play();
     });
    }
    if(!moving){
     subtitle('姿势预演');
     note('选择姿势后，可在表情和换装中继续搭配。选择动作会替换当前姿势。');
     const reset=button(editing?'恢复原动作':'恢复站立',()=>{view.pause();refresh({acting:null},.88)});
     tools.append(reset);
    }
    info(moving?'点卡片播放，拖动时间条逐帧查看':'应用后可在剪辑台微调手脚位置');
   }
   if(tab==='render'){
    section('成片设置');
    const options=o=>Object.entries(o).map(([id,label])=>({id,label}));
    const keep=editing?[{id:'keep',label:'保留原设置'}]:[];
    picker.append(select('characterShot','成片景别',[...keep,...options({wide:'全身',medium:'中景',close:'近景'})],state.shot??'keep',shot=>{
      view.pause();view.useLens('body');view.setAngle('front');refresh({shot:shot==='keep'?null:shot});
     }),
     select('characterLighting','灯光与调色',[...keep,...Object.entries(lights).map(([id,[label]])=>({id,label}))],light,id=>{
      light=id;view.pause();view.useLens('body');refresh({light:lights[id]?.[1]});
     }));
    if(editing)hint('沿用原片段时长。如需裁剪，请返回剪辑台。');
    else picker.append(slider('characterDuration','片段时长',1,12,.5,state.duration,x=>x+' 秒',duration=>refresh({duration})));
    subtitle('预览质量');
    tools.append(select('characterQuality','预览质量',options({edit:'流畅',preview:'均衡',hd:'高清静帧',final:'高质量静帧'}),tier,id=>{
     tier=id;view.setQuality(id);
    }));
    note('高清静帧在暂停时提高角色预览分辨率，播放仍使用实时预算。最终导出画质请在主编辑器设置。');
    info('景别、灯光和时长会写入片段');
   }
   mark();view.cards(queue);
  }
  if(session){
   dialog.dataset.alpha3View='character';
   dialog.dataset.dirty='false';
   session.element=dialog;
   session.suspend=active=>view.suspend(active);
   session.dirty=()=>dialog.dataset.dirty==='true';
  }
  dialog.showModal();
  Promise.resolve(ready).then(async()=>{
   if(!dialog.open||lifecycle.signal.aborted)return;
   if(models?.cloudReview?.blocked()&&!models.cloudReview.historicalReference()){
    pending=false;tab='model';set(model,'原版 Alan 未加载');showMissing(true);show();
    return;
   }
   await leasePreview?.(lifecycle.signal);
   if(dialog.open&&!lifecycle.signal.aborted)await view.load(audition);
  }).catch(fail);
 }
}
