import './motion-library-ui.css';

const symbols={
 edit:'M3 8h18v13H3zM3 8l2-5h16l-2 5M10 3 8 8M16 3l-2 5m-4 4 5 3-5 3z',
 film:'M3 3h18v18H3zM7 3v18M17 3v18M3 8h4m10 0h4M3 16h4m10 0h4M7 12h10',
 photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM3 17l5-5 4 4 5-6 4 5M9 8a1.4 1.4 0 1 0 0 .1',
 person:'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-1q0-6 8-6t8 6v1',
 run:'M15 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 10l4-3 5 2 3 3h4M13 9l-3 5 5 2-1 6m-4-8-3 4-5 1',
 face:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M8 9v1m8-1v1M8 14q4 5 8 0',
 hand:'M8 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7q0 7-7 7-5 0-7-4l-3-5a1.5 1.5 0 0 1 2-2z',
 lab:'M8 3h8M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 13h8M10 17h.01',
 box:'M12 2 22 7v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5v4',
 chip:'M6 6h12v12H6zM10 10h4v4h-4zM9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4',
 folder:'M3 6q0-2 2-2h5l3 3h6q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6zM3 10h18',
 ai:'M10 5q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8zM19 2v6m-3-3h6',
 layers:'M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5',
 star:'M12 2l3.1 6.1 6.8 1-4.9 4.8 1.2 6.8L12 17.5l-6.2 3.2L7 14 2 9.1l6.9-1z',
 video:'M3 5h12v14H3zM15 10l6-4v12l-6-4',
 school:'M3 4h18v13H3zM12 17v4m-4 0h8M7 9h6m-6 4h3',
 levels:'M3 5h4m4 0h10M3 12h10m4 0h4M3 19h6m4 0h8M7 3h4v4H7zM13 10h4v4h-4zM9 17h4v4H9z',
 undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',redo:'m15 5 6 6-6 6M21 11H10a6 6 0 0 0-6 6v2',
 export:'M12 15V3m-4 4 4-4 4 4M7 10H4q-1 0-1 1v9h18v-9q0-1-1-1h-3',
 import:'M12 3v12m-4-4 4 4 4-4M3 15v5h18v-5',
 play:'M6 4l14 8-14 8Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',
 previous:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',minus:'M5 12h14',plus:'M5 12h14m-7-7v14',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',restore:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
 orbit:'M20 3v6h-6M4 21v-6h6M3 10a9 9 0 0 1 16-3l1 2M21 14a9 9 0 0 1-16 3l-1-2',
 check:'M5 12l4 4L19 6',close:'M5 5l14 14M19 5 5 19',chevron:'M5 9l7 7 7-7',
 combine:'M3 7h2q4 0 7 5t7 5h2m-4-4 4 4-4 4M3 17h2q3 0 4-2m6-6q2-2 4-2h2m-4-4 4 4-4 4',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 record:'M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14'
};
const icon=key=>`<svg class="ml-icon ml-i-${key}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${symbols[key]}"/></svg>`;
const press=(button,value)=>button.setAttribute('aria-pressed',String(value));
const clock=n=>{
 const tenths=Math.round(n*10);
 const whole=[Math.floor(tenths/600),Math.floor(tenths/10)%60].map(x=>String(x).padStart(2,'0')).join(':');
 return whole+'.'+tenths%10;
};
const limit=(x,min,max)=>Math.min(max,Math.max(min,x));
const common=['idle','walk','run','wave','explain','point','think','show'];
const sceneGroups=[['all','star','推荐场景'],['lab','lab','科学实验室'],['electronics','chip','电子器件'],['classroom','school','教室讲堂'],['studio','video','演播室'],['background','photo','简洁背景']];
const motionGroups=[['all','star','常用'],['move','run','移动',['walk','run','turn','jump']],['talk','person','讲解',['idle','explain','think','show','point']],['gesture','hand','手势',['wave','point','show','ok','pinch','grip','lift','flip']],['count','grid','数字',['number1','number2','number3','number4','number5']]];
const steps=[['photo','选择场景','先选一个合适的背景'],['run','选择动作','为 Alan 添加自然的动作'],['levels','调整与添加','设置动作并添加到时间轴']];
const layout=()=>{
 const button=(key,symbol,label,text='',cls='')=>`<button type="button" class="${cls}" data-ml="${key}" title="${label}" aria-label="${label}">${icon(symbol)}${text?`<span>${text}</span>`:''}</button>`;
 const heading=i=>`<div class="ml-heading">${icon(steps[i][0])}<div><h3><b>${i+1}</b>${steps[i][1]}</h3><small>${steps[i][2]}</small></div></div>`;
 const quick=(id,symbol,label,hint)=>`<button type="button" data-ml="${id}">${icon(symbol)}<span>${label}<small>${hint}</small></span></button>`;
 const pose=(key,name)=>`<label><span>${name}</span><span class="ml-select"><select data-ml="${key}" aria-label="${name}"></select>${icon('chevron')}</span></label>`;
 return `<div class="ml-shell">
  <div class="ml-top">
   <div class="ml-brand"><svg viewBox="0 0 38 40" aria-hidden="true"><path d="M1 39 18 1h9l10 38h-9L21 12 10 39z" fill="#ff444b"/></svg>
    <strong>Alan Video Lab</strong><span>大A 科普视频工作室</span><span class="ml-version">V1.3 · Alpha 17</span></div>
   <span class="ml-wide-status" aria-hidden="true"></span>
   ${button('undo','undo','撤销')}${button('redo','redo','重做')}${button('preview','play','预览时间轴','预览')}${button('export','export','导出 MP4','导出 MP4','ml-action')}
  </div>
  <nav class="ml-rail" aria-label="编辑工作区">
   ${button('close','edit','返回视频编辑','视频编辑')}
   <strong aria-current="page">${icon('run')}场景与动作</strong>
   ${button('cad','box','科学 CAD','科学 CAD')}${button('import','folder','素材库','素材库')}${button('ai','ai','AI 创作','AI 创作')}
  </nav>
  <div class="ml-workspace">
   <div class="ml-title">${icon('run')}<h2 id="motionLibraryTitle">场景与动作库</h2><span data-ml="status" role="status" aria-live="polite">选择场景和动作，预览后添加到时间轴</span></div>
   <div class="ml-steps" role="group" aria-label="创作步骤">${steps.map(([,label],i)=>`<button type="button" data-ml-step="${i+1}"><b>${i+1}</b>${label}</button>`).join('')}</div>
   <div class="ml-board">
    <section class="ml-scenes ml-panel" aria-label="选择场景">
     ${heading(0)}
     <div class="ml-scene-body">
      <div class="ml-filter ml-scene-filters" role="group" aria-label="场景分类"></div>
      <div class="ml-scene-tiles">
       <div class="ml-scene-grid"></div>
       <div class="ml-custom">
        ${button('custom','photo','自定义背景','自定义背景')}
        <label class="ml-color" title="自定义背景颜色"><input type="color" data-ml="color" aria-label="自定义背景颜色"></label>
        <div class="ml-file" hidden>${button('backgroundImage','import','选择本地背景图片','本地图片')}${button('clearBackgroundImage','close','移除背景图片')}</div>
       </div>
      </div>
     </div>
    </section>
    <section class="ml-motions ml-panel" aria-label="选择动作">
     ${heading(1)}
     <div class="ml-catalog">
      <div class="ml-filter ml-motion-filters" role="group" aria-label="动作分类"></div>
      <div class="ml-motion-grid"></div>
      <div class="ml-pages" role="group" aria-label="动作翻页">${button('prevPage','previous','上一页动作')}<div></div>${button('nextPage','next','下一页动作')}</div>
     </div>
     <div class="ml-preview">
      <div class="ml-view">
       <canvas id="motionLibraryPreview" data-ml="canvas" width="480" height="600" aria-label="Alan 实时动作预览。拖动或用方向键调整视角" tabindex="0"></canvas>
       <div class="ml-camera">${button('zoomOut','minus','拉远镜头')}${button('zoomIn','plus','拉近镜头')}${button('resetView','orbit','重置视角')}</div>
       <span class="ml-view-hint">拖动旋转视角</span>
      </div>
      <div class="ml-transport">${button('play','play','播放动作')}<span data-ml="clock"></span><input data-ml="seek" aria-label="动作预览进度" type="range" min="0" step="0.01" value="0">${button('expand','expand','放大预览')}</div>
     </div>
    </section>
    <section class="ml-settings ml-panel" aria-label="调整与添加">
     ${heading(2)}
     <div class="ml-adjust">
      <h4>动作参数</h4>
      <div class="ml-field"><label for="ml-duration">时长</label><div class="ml-time">
       <input id="ml-duration" data-ml="duration" type="number" inputmode="decimal" min="1" max="30" step="0.1" value="4" aria-label="动作时长（秒）"><span>秒</span>
       ${button('shorter','minus','减少半秒')}${button('longer','plus','增加半秒')}</div></div>
      <label><span>速度</span><span class="ml-speed"><input type="range" data-ml="speed" min=".25" max="2" step=".05" value="1" aria-label="动作速度"><output></output></span></label>
      <label><span>循环</span><input type="checkbox" data-ml="loop" aria-label="循环播放" role="switch"></label>
      ${pose('startPose','起始姿势')}${pose('endPose','结束姿势')}
      <div class="ml-composition"><h4>组合与录制</h4>
       <div class="ml-mix">${button('combine','combine','将当前动作加入组合','加入组合')}${button('record','record','录制新动作','录制动作')}</div>
       <div class="ml-sequence" hidden>${button('playSequence','play','预览组合')}<span data-ml="queue" aria-live="polite"></span>${button('clearSequence','close','清空组合')}</div>
      </div>
     </div>
     <div class="ml-submit"><small data-ml="destination" hidden></small>${button('insert','film','添加到时间轴','添加到时间轴','ml-action')}</div>
    </section>
   </div>
   <div class="ml-shortcuts ml-surface">
    <strong>快捷操作<small>常用资源，一键使用</small></strong>
    ${quick('model','person','角色模型','Alan')}${quick('face','face','表情与口型','调整面部动画')}${quick('favorites','star','收藏姿势','保存与调用')}${quick('glb','box','导入 GLB','三维素材')}${quick('step','layers','导入 STEP','工程模型')}
   </div>
   <div class="ml-flow ml-surface">
    <strong>使用流程<small>三步完成动画</small></strong>
    ${steps.map(([symbol,label],i)=>`<button type="button" data-ml-focus="${i+1}">${icon(symbol)}<span><b>${i+1}</b>${label}<small></small></span></button>`).join(icon('next'))}
    <button type="button" data-ml="example" class="ml-action">${icon('play')}<span>体验示例工程<small>科普动画</small></span></button>
   </div>
   <div class="ml-mobile-next"><span></span><button type="button" data-ml="next" class="ml-action"></button></div>
  </div>
 </div>`;
};

/**
 * A draft-only layer. No media bytes, mutable project model or rendering loop is
 * owned here. The editor supplies the exact same command boundary for insertions
 * and the renderer keeps these canvases across page and category changes.
 */
export function mountMotionLibraryUI({host=document.body,scenes,motions,poses,initial={},onAction}){
 const el=document.createElement('dialog');
 el.id='motionLibraryPro';el.setAttribute('aria-labelledby','motionLibraryTitle');
 el.innerHTML=layout();
 const $=selector=>el.querySelector(selector),all=selector=>[...el.querySelectorAll(selector)];
 const field=key=>$(`[data-ml="${key}"]`),canvas=field('canvas');
 const sceneCanvases=new Map(),motionCanvases=new Map(),motionButtons=new Map(),sceneButtons=new Map();
 const byId=items=>new Map(items.map(item=>[item.id,item]));
 const sceneMap=byId(scenes),motionMap=byId(motions);
 const state={scene:'lab',motion:'explain',duration:4,speed:1,loop:false,startPose:'idle',endPose:'hold',color:'#123153'};
 const getState=()=>({...state});
 const emit=(name,payload=getState())=>onAction?.(name,payload);
 const create=(tag,text,cls)=>{
  const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;
 };
 const button=(label,cls)=>{
  const b=create('button','',cls);b.type='button';b.setAttribute('aria-label',label);return b;
 };
 const status=(message='')=>{field('status').textContent=message;field('status').title=message;$('.ml-wide-status').textContent=message};
 const range=(input,value)=>{
  input.value=value;
  input.style.setProperty('--ml-ratio',`${(input.valueAsNumber-Number(input.min))/(Number(input.max)-Number(input.min))*100}%`);
 };
 const data=(item,name)=>item.dataset[`ml${name}`];
 function setSceneFilter(group){
  for(const b of all('[data-ml-scenegroup]'))press(b,data(b,'Scenegroup')===group);
  for(const [id,b] of sceneButtons){
   const hidden=group!=='all'&&sceneMap.get(id).category!==group;
   if(id==='custom')$('.ml-custom').hidden=hidden;
   else b.hidden=hidden;
  }
  $('.ml-scene-grid').dataset.count=all('.ml-scene-grid button:not([hidden])').length;
  $('.ml-scene-tiles').scrollTop=0;
 }
 let page=0,groupId='all',visible=[],pages=0;
 const ordered=[...new Set([...common,...motionMap.keys()])].filter(key=>motionMap.has(key));
 function setPage(value){
  page=limit(value,0,pages-1);
  const ids=visible.slice(page*8,page*8+8);
  for(const [id,b] of motionButtons)b.hidden=!ids.includes(id);
  field('prevPage').disabled=!page;field('nextPage').disabled=page>=pages-1;
  $('.ml-pages').hidden=pages<2;
  const dots=$('.ml-pages>div');dots.replaceChildren();
  for(let i=0;i<pages;i++){
   const dot=button(`第 ${i+1} 页动作`);press(dot,i===page);dot.onclick=()=>{setPage(i);dots.children[i]?.focus({preventScroll:true})};dots.append(dot);
  }
  $('.ml-motion-grid').dataset.count=ids.length;
  $('.ml-motion-grid').scrollTop=0;
  if(el.open)emit('visibleMotions',{ids});
 }
 function setMotionFilter(group,focusId){
  groupId=group;
  const ids=motionGroups.find(x=>x[0]===group)?.[3];
  visible=ordered.filter(id=>!ids||ids.includes(id));
  for(const b of all('[data-ml-motiongroup]'))press(b,data(b,'Motiongroup')===group);
  pages=Math.ceil(visible.length/8);setPage(Math.max(0,Math.floor(visible.indexOf(focusId)/8)));
 }
 const addFilter=(kind,groupData,change)=>{
  const container=$(`.ml-${kind}-filters`);
  for(const [key,symbol,label,ids] of groupData){
   if(ids&&!ids.some(id=>motionMap.has(id)))continue;
   if(kind==='scene'&&key!=='all'&&!scenes.some(s=>s.category===key))continue;
   const b=button(label);b.setAttribute(`data-ml-${kind}group`,key);
   b.innerHTML=icon(symbol);b.append(create('span',label));b.onclick=()=>change(key);container.append(b);
  }
 };
 addFilter('scene',sceneGroups,setSceneFilter);addFilter('motion',motionGroups,key=>setMotionFilter(key));
 function makeCard(item,isScene){
  const b=button(item.label,'ml-card');
  b.setAttribute(isScene?'data-ml-scene':'data-ml-motion',item.id);
  const picture=create('span','','ml-picture');
  if(isScene&&item.thumbnail){
   const img=create('img');img.src=item.thumbnail;img.alt='';img.decoding='async';picture.append(img);
  }else{
   const c=create('canvas');c.width=224;c.height=isScene?148:224;c.setAttribute('aria-hidden','true');picture.append(c);
   (isScene?sceneCanvases:motionCanvases).set(item.id,c);
  }
  b.append(picture,create('span',item.label,'ml-caption'));
  const check=create('span','','ml-check');check.innerHTML=icon('check');b.append(check);
  if(!isScene)b.insertAdjacentHTML('beforeend',icon('play'));
  b.onclick=()=>change(isScene?{scene:item.id}:{motion:item.id});
  $(isScene?'.ml-scene-grid':'.ml-motion-grid').append(b);
  (isScene?sceneButtons:motionButtons).set(item.id,b);
 }
 for(const scene of scenes)if(scene.id!=='custom')makeCard(scene,true);
 if(sceneMap.has('custom')){
  const custom=field('custom');custom.dataset.mlScene='custom';custom.onclick=()=>change({scene:'custom'});sceneButtons.set('custom',custom);
 }else $('.ml-custom').hidden=true;
 for(const id of ordered)makeCard(motionMap.get(id),false);
 for(const pose of poses){
  if(pose.id!=='hold')field('startPose').add(new Option(pose.label,pose.id));
  field('endPose').add(new Option(pose.label,pose.id));
 }
 function setState(patch={}){
  for(const key of Object.keys(state))if(Object.hasOwn(patch,key))state[key]=patch[key];
  if(!sceneMap.has(state.scene))state.scene=scenes[0].id;
  if(!motionMap.has(state.motion))state.motion=ordered[0];
  if(!/^#[0-9a-f]{6}$/i.test(state.color))state.color='#123153';
  if(Object.hasOwn(patch,'scene')&&(state.scene==='custom'?$('.ml-custom'):sceneButtons.get(state.scene))?.hidden)setSceneFilter('all');
  if(motionButtons.get(state.motion)?.hidden&&Object.hasOwn(patch,'motion'))setMotionFilter('all',state.motion);
  for(const [id,b] of sceneButtons)press(b,id===state.scene);
  for(const [id,b] of motionButtons)press(b,id===state.motion);
  $('.ml-file').hidden=state.scene!=='custom';
  field('color').value=state.color;
  field('duration').value=String(state.duration);
  field('loop').checked=state.loop;
  range(field('speed'),state.speed);
  $('.ml-speed output').textContent=String(Number(state.speed.toFixed(2)))+'×';
  for(const key of ['startPose','endPose'])field(key).value=state[key];
  const scene=sceneMap.get(state.scene).label,motion=motionMap.get(state.motion).label;
  const summary=[scene,motion,`${state.duration} 秒 · ${state.speed}×${state.loop?' · 循环':''}`];
  all('.ml-flow [data-ml-focus] small').forEach((s,i)=>s.textContent=summary[i]);
  $('.ml-mobile-next span').textContent=step===1?scene:`${scene} · ${motion}`;
 }
 function change(patch){setState(patch);emit('change')}
 function setQueue(sequence=[]){
  field('queue').textContent=sequence.map(id=>motionMap.get(id)?.label).filter(Boolean).join(' › ');
  field('insert').querySelector('span').textContent=sequence.length?'添加组合到时间轴':'添加到时间轴';
  $('.ml-sequence').hidden=!sequence.length;
  field('combine').disabled=sequence.length>=5;
  field('duration').min=Math.max(1,sequence.length);
  if(sequence.length&&el.open)queueMicrotask(()=>{$('.ml-adjust').scrollTop=$('.ml-adjust').scrollHeight});
 }
 function setBackgroundImage(label){
  field('backgroundImage').querySelector('span').textContent=label||'本地图片';
  field('backgroundImage').title=label||'选择本地背景图片';field('clearBackgroundImage').hidden=!label;
 }
 function setDestination(label){
  const n=field('destination');n.textContent=label||'';n.hidden=!label;
 }
 function setModel(label){$('button[data-ml="model"] small').textContent=label||'Alan'}
 let playing;
 function setPlayback({time=0,duration=state.duration,playing:next=playing??false}){
  const sec=limit(time,0,duration),seek=field('seek');
  if(playing!==next){
   playing=next;const b=field('play');
   b.title=playing?'暂停动作':'播放动作';b.setAttribute('aria-label',b.title);press(b,playing);b.innerHTML=icon(playing?'pause':'play');
  }
  if(Number(seek.max)!==duration)seek.max=duration;
  const stamp=`${clock(sec)} / ${clock(duration)}`;
  if(stamp!==field('clock').textContent)field('clock').textContent=stamp;
  range(seek,sec);
 }
 let step=1;
 function setStep(next){
  step=limit(next,1,3);el.dataset.step=String(step);
  for(const b of all('[data-ml-step]'))press(b,Number(b.dataset.mlStep)===step);
  $('.ml-board').scrollTop=0;$('.ml-workspace').scrollTop=0;
  field('next').textContent=step===1?'下一步：选择动作':'下一步：调整与添加';
  const scene=sceneMap.get(state.scene).label,motion=motionMap.get(state.motion).label;
  $('.ml-mobile-next span').textContent=step===1?scene:`${scene} · ${motion}`;
 }
 function toggleExpand(force){
  const expanded=el.classList.toggle('ml-expanded',force);
  const b=field('expand');b.innerHTML=icon(expanded?'restore':'expand');press(b,expanded);
  b.title=expanded?'退出放大':'放大预览';b.setAttribute('aria-label',b.title);
  for(const section of all('.ml-top,.ml-rail,.ml-steps,.ml-scenes,.ml-catalog,.ml-settings,.ml-shortcuts,.ml-flow,.ml-mobile-next'))section.inert=expanded;
  if(el.open)b.focus({preventScroll:true});
 }
 for(const key of ['close','preview','undo','redo','export','record','combine','playSequence','clearSequence','insert','model','face','favorites','glb','step','cad','import','ai','example','play','resetView','backgroundImage','clearBackgroundImage']){
  field(key).onclick=()=>emit(key);
 }
 field('expand').onclick=()=>toggleExpand(!el.classList.contains('ml-expanded'));
 field('seek').oninput=e=>emit('seek',{time:e.target.valueAsNumber});
 field('color').oninput=e=>{
  if(!field('clearBackgroundImage').hidden)emit('clearBackgroundImage');
  change({color:e.target.value,scene:'custom'});
 };
 field('loop').onchange=e=>change({loop:e.target.checked});
 field('speed').oninput=e=>change({speed:e.target.valueAsNumber});
 const setDuration=x=>{
  const duration=Number.isFinite(x)?Math.round(limit(x,Number(field('duration').min),30)*10)/10:state.duration;
  change({duration});
 };
 field('duration').onchange=e=>setDuration(e.target.valueAsNumber);
 field('duration').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 field('shorter').onclick=()=>setDuration(state.duration-.5);field('longer').onclick=()=>setDuration(state.duration+.5);
 for(const key of ['startPose','endPose'])field(key).onchange=e=>change({[key]:e.target.value});
 field('prevPage').onclick=()=>setPage(page-1);field('nextPage').onclick=()=>setPage(page+1);
 field('next').onclick=()=>setStep(step+1);
 for(const b of all('[data-ml-step]'))b.onclick=()=>setStep(Number(b.dataset.mlStep));
 for(const b of all('[data-ml-focus]'))b.onclick=()=>{
  const index=Number(b.dataset.mlFocus);
  const target=index===1?sceneButtons.get(state.scene):index===2?motionButtons.get(state.motion):field('duration');
  if(index===1)setSceneFilter('all');
  if(index===2)setMotionFilter('all',state.motion);
  target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',inline:'nearest'});
 };
 let pointer;
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
 };
 canvas.onpointermove=e=>{
  if(pointer?.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  pointer.x=e.clientX;pointer.y=e.clientY;
  if(dx||dy)emit('orbit',{dx,dy});
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{pointer=null};
 canvas.onkeydown=e=>{
  const delta={ArrowUp:[0,-16],ArrowDown:[0,16],ArrowRight:[16,0],ArrowLeft:[-16]}[e.key];
  if(delta){e.preventDefault();emit('orbit',{dx:delta[0],dy:delta[1]})}
  if(e.code==='Space'){e.preventDefault();emit('play')}
 };
 canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY)return;
  e.preventDefault();emit('zoom',{delta:-Math.sign(e.deltaY)});
 },{passive:false});
 field('zoomIn').onclick=()=>emit('zoom',{delta:1});field('zoomOut').onclick=()=>emit('zoom',{delta:-1});
 el.onkeydown=e=>{
  e.stopPropagation();
  if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'&&!e.target.closest('input,select')){
   e.preventDefault();emit(e.shiftKey?'redo':'undo');
  }
 };
 el.oncancel=e=>{
  e.preventDefault();
  if(el.classList.contains('ml-expanded'))toggleExpand(false);
  else emit('close');
 };
 function open(){
  if(el.open)return;
  el.showModal();setStep(1);el.scrollTop=0;
  setMotionFilter(visible.includes(state.motion)?groupId:'all',state.motion);
  if((state.scene==='custom'?$('.ml-custom'):sceneButtons.get(state.scene))?.hidden)setSceneFilter('all');
  const selected=sceneButtons.get(state.scene);
  if(selected?.offsetWidth)selected.focus({preventScroll:true});
 }
 function close(){if(el.open){el.close();toggleExpand(false)}}
 function destroy(){close();el.remove()}
 host.append(el);
 setSceneFilter('all');setState(initial);setMotionFilter('all',state.motion);setQueue();setBackgroundImage();setStep(1);setPlayback({});
 return {el,canvas,sceneCanvases,motionCanvases,getState,setState,setPlayback,setQueue,status,setModel,setDestination,setBackgroundImage,open,close,destroy};
}
