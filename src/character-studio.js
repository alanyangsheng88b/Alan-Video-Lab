import './character-studio.css';
import {createCharacterViewport} from './character-viewport.js';
import {characterTake,galleryPage,updateCostume} from './character-take.mjs';
import {v11Poses,v11Actions} from './v11-acting.mjs';
import {facePresets} from './face-expressions.mjs';
import {capabilitiesForFace} from './face-pro-commands.mjs';
import {loadVerifiedDesignReference,loadVerifiedPortraitReference} from './face-pro-review.js';
import {loadPortraitReference} from './face-pro-reference.js';

const areas=[
 ['model','人物','M4 21v-1a8 6 0 0 1 16 0v1M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z'],
 ['wardrobe','换装','M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0Z'],
 ['face','表情','M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM8 10h.2M16 10h.2M8 15q4 4 8 0'],
 ['pose','姿势','M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 8l9 2 9-2M12 10v4l-5 7m5-7 5 7'],
 ['motion','动画','M6 3v18l15-9Z'],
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

export function installCharacterStudio({app,nav,ready,sample,pause,guard,insert,notice,models,reviewAssets,leasePreview}){
 const launch=button('角色工作室',open);launch.id='openCharacterStudio';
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
 if(!sample){Promise.resolve(ready).then(open);return}
 const loaded=()=>!app.inert&&['ready','local'].includes(app.dataset.sampleState);
 if(loaded())open();
 else new MutationObserver((_,watcher)=>{
  if(loaded()){watcher.disconnect();open()}
  else if(app.dataset.sampleState==='failed')watcher.disconnect();
 }).observe(app,{attributes:true,attributeFilter:['data-sample-state','inert']});

 function open(){
  if(!guard()||document.getElementById('characterStudio'))return notice('请先结束录制或导出。');
  pause();
  const lifecycle=new AbortController();
  const dialog=el('dialog');dialog.id='characterStudio';dialog.setAttribute('aria-label','Alan 角色工作室');
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  const heading=el('div','cs-heading'),title=el('strong','','角色工作室'),model=el('span','cs-model');
  const close=button('返回剪辑',()=>dialog.close(),'cs-close');close.id='characterClose';
  const review=reviewAssets?.(),baselineVersion=review?.comparisonVersion,refit=baselineVersion==='V11.2';
  const currentVersion=refit?'V11.3':'V11';
  if(baselineVersion)set(title,currentVersion+' 私有验收');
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
  const pan=button('✥',()=>{panMode=!panMode;pan.setAttribute('aria-pressed',String(panMode))});
  pan.setAttribute('aria-label','平移模式');pan.title='平移模式';pan.setAttribute('aria-pressed','false');zoom.append(pan);
  const compare=button('查看 '+baselineVersion,toggleComparison);compare.id='characterCompare';compare.hidden=!baselineVersion;
  compare.setAttribute('aria-pressed','false');
  const reference=button('角色设定图',toggleReference);reference.id='characterReference';reference.hidden=!refit||!review.referenceUrl;
  reference.setAttribute('aria-pressed','false');
  const comparisons=el('div','cs-compare');comparisons.hidden=compare.hidden&&reference.hidden;comparisons.append(compare,reference);
  const design=el('img','cs-reference');design.id='characterDesignImage';reference.setAttribute('aria-controls',design.id);design.alt='原始角色设定图（视觉参考，不是模型画面）';design.hidden=true;
  picture.append(canvas,design,zoom,comparisons);stage.append(bar,picture,controls);
  const panel=el('div','cs-panel');panel.id='characterPanel';
  const foot=el('div','cs-foot'),status=el('div','','正在准备 Alan…');status.id='characterStatus';status.setAttribute('role','status');
  const apply=button('添加到片尾',()=>{
   try{
    if(!guard()||pending||!view.ready)throw Error('模型尚未准备好，请稍后再试');
    insert(characterTake(state));dialog.close();notice('已将角色、服装和表演一起添加到片尾，可撤销。');
   }catch(e){fail(e)}
  });
  apply.id='characterApply';apply.disabled=true;foot.append(status,apply);
  dialog.append(heading,tabs,stage,panel,foot);document.body.append(dialog);
  let panMode=false,baseline=null,referenceUrl=null;
  let state={duration:4,speed:1,intensity:1,expression:null,wardrobe:{},acting:null,light:lights.studio[1],shot:'wide'};
  let tab='model',framing='face',page=0,group='',pending=true,parts=[],caps,pose,light='studio',tier=isPhone()?'edit':'preview';
  const info=s=>set(status,s);
  const fail=e=>{info(e?.message||'预览失败');if(!view?.ready){apply.disabled=true;pending=false}};
  const view=createCharacterViewport({canvas,onError:fail,
   onReady(capabilities,diagnostic){
    if(!dialog.open)return;
    caps=capabilities;pose=diagnostic;
    parts=(pose.wardrobeParts??[]).filter(p=>Object.hasOwn(garments,p));
    pending=false;apply.disabled=false;
    for(const b of tabs.children)b.disabled=false;
    set(model,app.dataset.motionDisplayModel||(app.dataset.sampleModel?'Alan '+app.dataset.sampleModel:'Alan'));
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
  let pointer=null;
  canvas.onpointerdown=e=>{if(pointer)return;canvas.setPointerCapture(e.pointerId);pointer=e};
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointermove=e=>{
   if(pointer?.pointerId!==e.pointerId)return;
   const dx=e.clientX-pointer.clientX,dy=e.clientY-pointer.clientY;
   if(panMode||e.shiftKey||(e.buttons&6))view.pan(dx,dy);else view.orbit(dx,dy);pointer=e;
  };
  canvas.onlostpointercapture=e=>{if(pointer?.pointerId===e.pointerId)pointer=null};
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
    const draft={...state,...next},ir=characterTake(draft);
    state=draft;seek.max=ir.duration;view.change(ir,at);
    const chosen=state.acting?.pose??state.acting?.action;
    const body=(state.acting?.pose?v11Poses:v11Actions).find(p=>p.id===chosen);
    const mood=facePresets.find(p=>p.id===state.expression);
    info([body?.label??'站立',mood?.label,state.duration+' 秒'].filter(Boolean).join(' · '));
    mark();
   }catch(e){fail(e)}
  }
  function showStride(){
   const row=panel.querySelector('#characterStride')?.parentElement;
   if(row)row.style.display=['walk','approach','pause'].includes(state.acting?.action)?'':'none';
  }
  function mark(){
   showStride();
   for(const b of panel.querySelectorAll('.cs-card')){
    const d=b.dataset;
    const active=d.csPart?(state.wardrobe[d.csPart]??'original')===d.csStyle:
     d.csExpression?state.expression===d.csExpression:d.csPose?state.acting?.pose===d.csPose:state.acting?.action===d.csMotion;
    b.setAttribute('aria-pressed',String(active));
   }
  }
  function resetGallery(){page=0;group='';show()}
  for(const [id,label,path] of areas){
   const b=button(label,()=>{
    view.pause();tab=id;view.useLens(id==='face'||id==='wardrobe'&&parts[0]==='cap'?'face':id==='model'?framing:'body');resetGallery();
   });
   b.dataset.csTab=id;b.prepend(icon(path));b.disabled=true;
   b.setAttribute('aria-controls',panel.id);tabs.append(b);
  }
  function show(){
   const queue=[];
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.csTab===tab));
   panel.replaceChildren();panel.scrollTop=0;
   const hint=s=>panel.append(el('p','cs-tip',s));
   const section=s=>panel.append(el('h3','',s));
   const grid=()=>{const g=el('div','cs-grid');panel.append(g);return g};
   function card(g,label,attrs,scene,choose,face=false,at=.88){
    const b=button('',choose,'cs-card'),image=el('canvas');
    image.width=image.height=140;image.dataset.rendered='false';image.setAttribute('aria-hidden','true');
    b.append(image,el('span','',label));Object.assign(b.dataset,attrs);
    g.append(b);queue.push({canvas:image,scene,at,face});
   }
   const still={...state,expression:null,acting:null,duration:4,speed:1,intensity:1};
   if(tab==='model'){
    section('人物与镜头');
    const summary=el('div','cs-stats');
    for(const [num,label] of [[pose.bones.length,'骨骼'],[(caps.arkitCount??0)+'/52','面部通道'],[parts.length,'可换部件']]){
     const item=el('div');item.append(el('b','',String(num)),el('span','',label));summary.append(item);
    }
    panel.append(summary);
    if(models?.choices?.length>1){
     panel.append(select('characterLOD','模型精度',models.choices,models.current(),async(id,input)=>{
      pending=true;view.pause();apply.disabled=true;input.disabled=true;
      for(const b of tabs.children)b.disabled=true;
      info('正在切换模型…');
      try{
       await models.select(id,{signal:lifecycle.signal,isOpen:()=>dialog.open});
       if(dialog.open)await view.load(characterTake(state));
      }catch(e){
       if(!dialog.open)return;
       pending=false;input.disabled=false;input.value=models.current();apply.disabled=!view.ready;
       for(const b of tabs.children)b.disabled=false;
       fail(e);
      }
     }));
    }
    section('观察部位');
    const row=el('div','cs-options');
    for(const [name,label] of Object.entries(optics)){
     const b=button(label,()=>view.useLens(name));b.dataset.csLens=name;
     b.setAttribute('aria-pressed',String(framing===name));row.append(b);
    }
    panel.append(row);hint('拖动旋转，滚轮缩放，按住 Shift 拖动或点十字按钮平移。观察视角不改变成片镜头。');
    if(baselineVersion)hint('「查看 '+baselineVersion+'」保持相同面部视角、时刻和灯光。最高档是特写候选，不是正式 Ultra。');
    info('点「换装」或「表情」试一试');
   }
   if(tab==='wardrobe'){
    section('服装与配件');
    if(!parts.length)hint('此模型没有绑定可拆卸服装。请使用带服装分区的 Alan 模型。');
    for(const part of parts){
     section(garments[part]);const g=grid();
     for(const [style,label] of [['original','原装'],['studio','棚拍'],['off','卸下']]){
      const one=()=>updateCostume(state.wardrobe,part,style);
      card(g,label,{csPart:part,csStyle:style},()=>characterTake({...still,wardrobe:one()}),
       ()=>{view.pause();view.useLens(part==='cap'?'face':'body');refresh({wardrobe:one()})},part==='cap');
      g.lastChild.setAttribute('aria-label',garments[part]+' · '+label);
     }
    }
    info('仅更换新片段服装。棚拍为换色材质。');
   }
   if(tab==='face'){
    section('表情强度');
    panel.append(slider('characterIntensity','强度',0,1,.01,state.intensity,x=>Math.round(x*100)+'%',intensity=>{
     view.pause();refresh({intensity},state.expression==='wink'?.36:.88);
    }));
    if(caps.arkitChannels?.includes('jawOpen')){
     const jaw=slider('characterJaw','下颌开合',0,1,.01,state.jaw??0,x=>Math.round(x*100)+'%',value=>{
      view.pause();refresh({jaw:value});
     });
     jaw.append(button('恢复表情默认',()=>{refresh({jaw:null});show()}));panel.append(jaw);
    }
    const supported=capabilitiesForFace(caps,null);
    const list=facePresets.filter(item=>supported[item.id]?.enabled);
    if(list.length<facePresets.length)hint('当前模型支持 '+list.length+' 种表情。未绑定的预设不会展示。');
    const g=grid();
    for(const {id,label} of list){
     const peak=id==='wink'?.36:.88;
     card(g,label,{csExpression:id},()=>characterTake({...still,expression:id}),()=>{
      view.pause();view.useLens('face');refresh({expression:id},peak);
     },true,peak);
    }
    info('添加后可在「人物表情」逐帧微调');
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
     panel.append(check);
    }
    if(moving){
     panel.append(slider('characterSpeed','动作速度',.25,2,.05,state.speed,x=>x.toFixed(2)+'×',speed=>refresh({speed})),
      slider('characterStride','行走步幅',.65,1.2,.05,state.stride??1,x=>Math.round(x*100)+'%',stride=>refresh({stride})));
     showStride();
    }
    const groups=[...new Set(list.map(p=>p.group).filter(Boolean))];
    if(groups.length>1)panel.append(select('characterGroup','分类',[{id:'',label:'全部 · '+list.length},...groups.map(id=>({id,label:id}))],
     group,id=>{group=id;page=0;show()}));
    const batch=galleryPage(group?list.filter(p=>p.group===group):list,page);
    if(batch.pages>1){
     const nav=el('div','cs-pager'),prev=button('上一页',()=>{page--;show()}),next=button('下一页',()=>{page++;show()});
     prev.disabled=batch.index===0;next.disabled=batch.index+1===batch.pages;
     nav.append(prev,el('span','',(batch.index+1)+' / '+batch.pages),next);panel.append(nav);
    }
    const g=grid();
    for(const {id,label} of batch.items){
     const acting={[type]:id};
     card(g,label,moving?{csMotion:id}:{csPose:id},()=>characterTake({...still,acting}),()=>{
      view.pause();view.useLens('body');refresh({acting},moving?0:.88);if(moving)view.play();
     });
    }
    info(moving?'点卡片预演，暂停后可拖动时间':'添加后可在主视口调整骨骼与 IK');
   }
   if(tab==='render'){
    section('成片设置');
    const options=o=>Object.entries(o).map(([id,label])=>({id,label}));
    panel.append(select('characterShot','成片景别',options({wide:'全身',medium:'中景',close:'近景'}),state.shot,shot=>{
      view.pause();view.useLens('body');view.setAngle('front');refresh({shot});
     }),
     select('characterLighting','灯光与调色',Object.entries(lights).map(([id,[label]])=>({id,label})),light,id=>{
      light=id;view.pause();view.useLens('body');refresh({light:lights[id][1]});
     }),
     slider('characterDuration','片段时长',1,12,.5,state.duration,x=>x+' 秒',duration=>refresh({duration})));
    section('预览质量');
    panel.append(select('characterQuality','预览质量',options({edit:'流畅',preview:'均衡',hd:'高清静帧',final:'高质量静帧'}),tier,id=>{
     tier=id;view.setQuality(id);
    }));
    hint('高清静帧在暂停时提高角色预览分辨率，播放仍使用实时预算。最终导出画质请在主编辑器设置。');
    info('景别、灯光和时长会写入片段');
   }
   mark();view.cards(queue);
  }
  dialog.showModal();
  Promise.resolve(leasePreview?.(lifecycle.signal)).then(()=>{
   if(dialog.open&&!lifecycle.signal.aborted)return view.load(characterTake(state));
  }).catch(fail);
 }
}
