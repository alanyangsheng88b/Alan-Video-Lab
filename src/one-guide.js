import './one-guide.css';
import {stages} from './production-ui.js';

// The guide is a view into the production API. It does not own a canvas,
// timeline, undo stack, project snapshot, or draft.
const by=id=>document.getElementById(id);
function node(tag,id,label){
 const n=document.createElement(tag);if(id)n.id=id;if(label)n.textContent=label;return n;
}
function button(id,label,action){
 const n=node('button',id,label);n.type='button';n.onclick=action;return n;
}
export function installOneGuide({title,form,production,selectClip,importAudio,hasAudio,focusInDrawer,
 renderThumbnail,resume,closeDrawer,playFromStart,showMotion,openDedicated}){
 const panel=node('section','oneGuidePanel'),tabs=node('div','oneGuideTabs');
 const heading=node('strong','oneGuideTitle'),detail=node('small','oneGuideDetail');
 const actions=node('div','oneGuideActions'),status=node('small','oneGuideStatus');
 status.setAttribute('role','status');
 const next=button('oneGuideNext','下一步',()=>visit(index+1));
 const toggle=button('oneGuideOpen','七步制作',()=>{
  if(form.hidden)by('oneStart').click();
  if(form.hidden)return;
  if(!panel.hidden)return collapse();
  panel.hidden=false;toggle.setAttribute('aria-expanded','true');visit(index);
 });
 toggle.setAttribute('aria-controls',panel.id);
 panel.setAttribute('aria-labelledby',heading.id);
 panel.append(tabs,heading,detail,actions,status,next);
 title.append(toggle);title.after(panel);
 let index=0,busy=false,revision=null;
 // A focused view of the existing form. A slot, not a second form or
 // intermediate project, keeps manual creation and reviewed AI drafts intact.
 const app=by('app'),slot=document.createComment('native guide drawer');
 form.before(slot);
 const studio=node('dialog','guideStudio'),bar=node('div','guideBrand');
 studio.setAttribute('aria-label','七步制作科普视频');
 const brand=node('strong',null,'Alan Video Lab V2.0');brand.prepend(node('b',null,'A'));
 bar.append(brand,button('guideReturn','返回首页',()=>{
   leave();closeDrawer();document.dispatchEvent(new CustomEvent('alan:home'));
 }),button('guideEdit','进入剪辑台',()=>{leave();closeDrawer()}));
 const guideBody=node('div','guideBody');
 const footer=node('div','guideFooter'),tip=node('small','guideTip');
 const back=button('guideBack','上一步',()=>visit(index-1));
 const forward=button('guideForward','下一步',()=>{
   if(index===0){
    if(production.pending()){by('oneReview').scrollIntoView({block:'nearest'});by('oneApply').focus();return}
    if(!production.describe().script.length){by('onePlan').click();by('oneStartStatus').scrollIntoView({block:'nearest'});return}
   }
   if(index<6)visit(index+1);
   else by('oneGuideExport')?.click();
 });
 const undo=button('guideUndo','撤销',()=>invoke(()=>{
  const before=revision;by('undo').click();sync(true);
  status.textContent=before===revision?'没有可以撤销的操作。':'已撤销上一次修改。';
 }));
 footer.append(tip,undo,back,forward);studio.append(bar,guideBody,footer);
 const manual=button('guideManualScript','手写讲解文案',()=>{
  // Find the native editor route without adding placeholder material on navigation.
  if(production.pending())return visit(1);
  visit(1);
  by('guideNativeCaption')?.focus();
 });
 manual.hidden=true;
 by('oneStartStatus').after(manual);
 document.body.append(studio);
 studio.oncancel=e=>{e.preventDefault();leave();closeDrawer()};
 studio.addEventListener('keydown',e=>{
  if(e.key!=='Escape')e.stopPropagation();
 });
 let activeId=null,dragging=null,thumbGeneration=0,thumbRevision='',thumbCache=new Map();
 const labels=['文案','分镜','画面','动效','声音','剪辑','导出'];
 const tasks=['写下科普主题','规划分镜','安排画面','加入动效与表演','匹配旁白和音乐','检查节奏与画面','预览与导出'];
 const instructions=[
  '本地分镜仅支持下列六类模板，不会联网生成任意题材。先预览草稿，确认后才会写入工程。',
  '每张卡是一段解说和对应画面。拖动换序，点选修改时长或台词。',
  '选中镜头，设置场景、人物或电子器件。',
  '选择动态文字、科学图解，或为 Alan 安排表情和动作。',
  '为标准台词匹配离线配音，或导入与成片等长的录音。',
  '从头试听，在剪辑台逐帧检查构图、字幕和转场。',
  '核对画幅、时长和配音，再选择格式与清晰度。'
 ];
 const tips=['有原工程？可在放置方式中选追加或替换。','每个镜头建议 4–8 秒，聚焦一个知识点。','点击下方镜头即可定位到同一时间轴。','先选择镜头，再打开表情或场景与动作。','改过文案后，记得同步更新配音。','在剪辑台修改后，可从首页继续。','导出只混入未静音的独立音轨。'];
 function leave(){
  if(!studio.open)return;
  studio.close();manual.hidden=true;form.hidden=true;slot.after(form);delete app.dataset.storyMode;
  delete form.dataset.chapter;thumbGeneration++;thumbCache.clear();collapse();
 }
 const currentProject=new URLSearchParams(location.search).get('project');
 const slotKey='alan.production.guide.'+(/^[a-f0-9]{32}$/.test(currentProject)?currentProject:'current');
 // Save only this project's step/cue and manual input. AI commands and
 // unaccepted assistant replies never enter this local draft.
 const draftFields=['oneTopic','oneDuration','oneRatio','oneFPS','onePlacement'];
 function saveFields(){
  if(!studio.open||index!==0||by('oneCreationMode').value!=='manual')return;
  try{sessionStorage.setItem(slotKey+'.draft',JSON.stringify(draftFields.map(k=>by(k).value)))}catch{}
 }
 form.addEventListener('input',saveFields);
 function restoreFields(){
  try{
   const values=JSON.parse(sessionStorage.getItem(slotKey+'.draft'));
   if(Array.isArray(values)&&values.length===draftFields.length&&values.every(s=>typeof s==='string'&&s.length<=400)){
    draftFields.forEach((k,i)=>{
     const n=by(k);if(n.tagName!=='SELECT'||Array.from(n.options).some(o=>o.value===values[i]))n.value=values[i];
    });
   }
  }catch{}
 }
 function remember(snapshot){
  try{localStorage.setItem(slotKey,JSON.stringify([snapshot.script[0]?.id??null,index+1,activeId]))}catch{}
 }
 function enter(step){
  if(form.hidden)resume();
  if(form.hidden)return;
  const snap=production.describe();
  if(!step){
   try{
    const [first,last,clip]=JSON.parse(localStorage.getItem(slotKey));
    if(first===(snap.script[0]?.id??null)){step=last;activeId=clip}
   }catch{}
  }
  if(!Number.isInteger(step)||step<1||step>7)step=snap.script.length?2:1;
  if(production.pending())step=1;
  if(step===1&&!production.pending()){
   by('oneDuration').value='30';by('onePlacement').value=snap.counts.clips?'append':'replace';
   if(by('oneCreationMode').value!=='manual'){
    by('oneCreationMode').value='manual';by('oneCreationMode').dispatchEvent(new Event('change'));
   }
   restoreFields();
  }
  app.dataset.storyMode='guided';
  guideBody.append(form);panel.hidden=false;toggle.setAttribute('aria-expanded','true');
  if(!studio.open)studio.showModal();
  visit(step-1);
 }
 document.addEventListener('alan:guide',e=>enter(e.detail?.step));
 by('oneApply').addEventListener('click',()=>{
  if(studio.open)setTimeout(()=>{if(form.hidden&&!production.pending()){try{sessionStorage.removeItem(slotKey+'.draft')}catch{}enter(2)}},0);
 },true);
 new MutationObserver(()=>{
  if(!studio.open)return;
  manual.hidden=index!==0||!by('oneReview').hidden;
  if(!by('oneReview').hidden){
   by('oneReview').scrollIntoView({block:'nearest'});
   forward.textContent='查看待确认的草稿';
  }else if(index===0)forward.textContent=production.describe().script.length?'下一步：分镜 →':'准备分镜 →';
 }).observe(by('oneReview'),{attributes:true,attributeFilter:['hidden']});

 new MutationObserver(()=>{
   if(studio.open&&form.hidden)leave();
 }).observe(form,{attributes:true,attributeFilter:['hidden']});
 // Restore the start form to its drawer before opening any native tool.
 function openTool(action){
  leave();action();
 }
 function topicCards(){
  const list=node('div','guideTopics');
  for(const [key,text] of [['MOSFET','MOSFET 如何开关？'],['GaN','氮化镓为什么能高速开关？'],['SiC','碳化硅功率管'],['ADC','ADC 如何采样？'],['运放','运放如何放大信号？'],['PCB','PCB 的分层结构']]){
   const b=button(null,key,()=>{
    const topic=by('oneTopic');topic.value=text;topic.dispatchEvent(new Event('input',{bubbles:true}));topic.focus();
   });
   b.title=text;list.append(b);
  }
  actions.append(list);
 }
 function editBoard(action,params={},id=activeId){
  invoke(()=>{
   const proposal=production.plan({op:'board',action,id,...params,revision});
   try{
    if((action==='remove'||action==='resize'&&hasAudio(5))&&
      !confirm(proposal.summary+(action==='resize'?' 旁白只裁剪，不拉伸。':'')+' 可撤销，继续吗？')){
      production.reject(proposal.id);return;
    }
    production.accept(proposal.id);
    const shots=proposal.shots;
    activeId=shots.find(s=>Math.abs(s.start-proposal.at)<1e-7)?.id;
    sync(true);status.textContent=proposal.summary;
   }catch(e){if(production.pending()?.id===proposal.id)production.reject(proposal.id);throw e}
  });
 }
 const nSec=t=>String(Number(t.toFixed(2)));
 const sceneFor=(snapshot,cue)=>snapshot.scenes.find(c=>c.start<=cue.start+.00001&&c.end>cue.start);
 function storyboard(snapshot){
  const cues=snapshot.script;
  const board=node('section','guideStoryboard');
  const intro=node('div','guideBoardHead');
  intro.append(node('strong',null,'当前分镜'),node('small',null,cues.length+' 个镜头  ·  总时长 '+nSec(snapshot.duration)+' 秒'));
  if(index===1)intro.append(button('guideAddShot','＋ 添加镜头',()=>editBoard('duplicate')));
  board.append(intro);
  const cards=node('div','guideCards'),controls=node('div','guideControls');
  const position=node('output','guideShotPosition');
  let previous=null,next=null;
  function browse(delta){
   const i=cues.findIndex(c=>c.id===activeId),cue=cues[i+delta];
   if(i<0||!cue)return;
   invoke(()=>{
    selectClip(cue.id);focus(cue);
    const list=cards.getBoundingClientRect(),card=cards.children[i+delta].getBoundingClientRect();
    if(card.right>list.right||card.left<list.left)cards.scrollLeft+=card.left-list.left-2;
   });
  }
  if(index===1&&cues.length>1){
   const navigation=node('div','guideShotNavigation');
   navigation.setAttribute('role','group');navigation.setAttribute('aria-label','浏览分镜');
   previous=button('guidePreviousShot','‹',()=>browse(-1));
   next=button('guideNextShot','›',()=>browse(1));
   previous.setAttribute('aria-label','上一个镜头');next.setAttribute('aria-label','下一个镜头');
   previous.setAttribute('aria-controls','guideCards');next.setAttribute('aria-controls','guideCards');
   previous.title='上一个镜头';next.title='下一个镜头';
   position.setAttribute('aria-label','当前镜头');
   navigation.append(previous,position,next);
   intro.insertBefore(navigation,intro.lastElementChild);
  }
  cards.style.setProperty('--guide-count',Math.min(5,cues.length));
  const frames=[],token=++thumbGeneration;
  const focus=cue=>{
   activeId=cue.id;remember(snapshot);
   for(const card of cards.children)card.setAttribute('aria-pressed',String(card.dataset.shot===cue.id));
   const select=by('oneGuideClip');
   if(select){
    select.value=index===1?cue.id:index===2?sceneFor(snapshot,cue)?.id??'':snapshot.actors.find(c=>c.start<=cue.start+.00001&&c.end>cue.start)?.id??'';
    by('oneGuideInspect').disabled=!select.value;
   }
   controls.replaceChildren();
   const n=cues.indexOf(cue);
   if(previous&&next){
    position.value=(n+1)+' / '+cues.length;
    previous.setAttribute('aria-disabled',String(n===0));
    next.setAttribute('aria-disabled',String(n===cues.length-1));
   }
   const addControl=(id,label,fn,disabled=false)=>{
    const b=button(id,label,fn);b.disabled=disabled;controls.append(b);return b;
   };
   if(index===1){
    const duration=node('input','guideShotSeconds');
    duration.type='number';duration.min='1';duration.max='60';duration.step='any';duration.value=nSec(cue.end-cue.start);
    const field=node('label',null,'时长（秒）');field.append(duration);controls.append(field);
    addControl('guideResize','应用时长',()=>editBoard('resize',{duration:duration.valueAsNumber}));
    addControl('guideEarlier','← 前移',()=>editBoard('move',{to:cues[n-1].id}),n===0);
    addControl('guideLater','后移 →',()=>editBoard('move',{to:cues[n+1].id}),n===cues.length-1);
    addControl('guideRemove','删除镜头',()=>editBoard('remove'),cues.length<2);
    const line=node('input','guideLine');line.maxLength=180;line.value=cue.text;line.setAttribute('aria-label','当前镜头台词');
    controls.append(line);
    addControl('guideSaveLine','更新台词',()=>invoke(()=>{
     const proposed=production.plan({op:'script',revision,lines:[{id:cue.id,text:line.value}]});
     production.accept(proposed.id);sync(true);status.textContent=proposed.summary;
    }));
   }
   addControl('guideOpenCut','到剪辑台查看',()=>invoke(()=>{selectClip(cue.id);leave();closeDrawer()}));
  };
  for(const [i,cue] of cues.entries()){
   const card=button(null,null,()=>invoke(()=>{selectClip(cue.id);focus(cue)}));
   card.dataset.shot=cue.id;
   const scene=sceneFor(snapshot,cue);
   const label=node('span');label.append(node('b',null,'镜头 '+(i+1)),node('small',null,nSec(cue.start)+'–'+nSec(cue.end)+'s'));
   const frame=node('span',null,scene&&renderThumbnail?'正在绘制…':'在剪辑台预览');frame.className='guide-frame';
   const actor=snapshot.actors.find(c=>c.start<=cue.start+.00001&&c.end>cue.start);
   const action={wave:'挥手',idle:'站立',explain:'讲解',think:'思考',point:'指向',show:'展示'}[actor?.motion];
   const name=node('strong',null,(action?'Alan '+action+' · ':'')+(scene?.name||'解说字幕'));
   const line=node('span',null,cue.text);
   card.title=cue.text;card.append(label,frame,name,line);cards.append(card);
   if(scene&&renderThumbnail)frames.push({cue,scene,frame});
   if(index!==1)continue;
   card.draggable=true;
   card.ondragstart=e=>{dragging=cue.id;e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move'};
   card.ondragend=()=>{dragging=null};
   card.ondragover=e=>{if(dragging&&dragging!==cue.id){e.preventDefault();card.dataset.drag='true'}};
   card.ondragleave=()=>delete card.dataset.drag;
   card.ondrop=e=>{e.preventDefault();delete card.dataset.drag;if(dragging&&dragging!==cue.id)editBoard('move',{to:cue.id},dragging);dragging=null};
  }
  board.append(cards,controls);actions.prepend(board);
  focus(cues.find(c=>c.id===activeId)??cues[0]);
  const chosen=cards.querySelector('[aria-pressed=true]');if(chosen)cards.scrollLeft=Math.max(0,chosen.offsetLeft-cards.offsetLeft-8);
  if(thumbRevision!==revision){thumbCache.clear();thumbRevision=revision}
  async function draw(){
   for(const {cue,scene,frame} of frames){
    if(!studio.open||token!==thumbGeneration||!frame.isConnected)return;
    try{
     const sample=thumbCache.get(cue.id)??await renderThumbnail(scene.id,cue.start+(cue.end-cue.start)*.4);
     if(!studio.open||token!==thumbGeneration||!frame.isConnected)return;
     if(sample instanceof HTMLCanvasElement){
      sample.setAttribute('aria-label','工程实渲缩略图');frame.replaceChildren(sample);thumbCache.set(cue.id,sample);
     }else frame.textContent='到剪辑台预览';
    }catch{frame.textContent='缩略图暂不可用'}
   }
  }
  requestAnimationFrame(draw);
 }
 function collapse(){
  panel.hidden=true;toggle.setAttribute('aria-expanded','false');
 }
 collapse();
 const buttons=stages.map((stage,i)=>{
  const b=button(null,stage[3],()=>visit(i));b.dataset.guideStep=String(i+1);tabs.append(b);return b;
 });
 function visit(i){
  if(studio.open&&i!==0&&production.pending()){
   status.textContent='先确认加入时间轴或放弃草稿，再继续。';by('oneReview').scrollIntoView({block:'nearest'});return;
  }
  if(studio.open&&i===0&&index!==0&&!by('oneTopic').value&&by('oneCreationMode').value==='manual')restoreFields();
  index=i;status.textContent='';sync(true);
  if(studio.open){guideBody.scrollTop=0;buttons[i].focus({preventScroll:true})}
  else focusInDrawer(buttons[i],panel);
 }
 function guard(){
  if(production.pending())throw Error('请先确认或放弃当前草稿，切换步骤不会丢失草稿。');
  if(busy)throw Error('音频处理中，请稍候。');
 }
 async function invoke(action){
  try{guard();await action()}catch(e){status.textContent=e.message}
 }
 function add(id,label,action){
  const b=button(id,label,()=>invoke(action));actions.append(b);return b;
 }
 function native(id,label,close=true,outputId=null){
  const target=by(id);if(!target)return;
  add(outputId,label,()=>{
   if(target.disabled)throw Error('此操作暂不可用，请检查当前片段与播放状态。');
   openTool(()=>{if(close)closeDrawer();target.click()});
  });
 }
 function dedicated(id,label){add(null,label,()=>openTool(()=>{closeDrawer();openDedicated(id)}));}
 function inspector(rows,label){
  if(!rows.length)return;
  const select=node('select','oneGuideClip');select.setAttribute('aria-label','选择片段');
  for(const row of rows)select.append(new Option(row.start.toFixed(1)+' 秒 · '+(row.text??row.name),row.id));
  actions.append(select);
  select.onchange=()=>{by('oneGuideInspect').disabled=!select.value};
  add('oneGuideInspect',label,()=>{selectClip(select.value);openTool(()=>by('oneProperties').click())});
 }
 async function audio(track,file){
  const name=track===5?'旁白':'配乐';
  if(hasAudio(track)&&!confirm('替换当前整条'+name+'轨？可撤销。'))return;
  busy=true;status.textContent='正在处理'+name+'…';
  try{
   const result=await (file?importAudio(file,track):production.narrate({revision:production.describe().revision,replace:true}));
   if(index===4)status.textContent=name+'已加入 · '+result.duration.toFixed(1)+' 秒'+
    (result.lipSync?result.alignment==='native'?' · 已同步标准口型':' · 口型为估算':'');
  }finally{busy=false;sync()}
 }
 function upload(id,track,label){
  const input=node('input',id);input.type='file';input.accept='audio/*,.wav,.mp3,.m4a';
  const field=node('label',null,label);field.append(input);actions.append(field);
  input.onchange=()=>{
   const file=input.files[0];input.value='';if(file)invoke(()=>audio(track,file));
  };
 }
 function sync(force=false){
  if(form.hidden){leave();collapse();return}
  if(panel.hidden)return;
  const snapshot=production.describe();
  if(!force&&revision===snapshot.revision)return;
  revision=snapshot.revision;
  for(const [i,step] of snapshot.steps.entries()){
   // The production API reports audio coverage, not whether the words are up to date.
   const b=buttons[i];b.dataset.done=String(step.done&&!(step.id===5&&snapshot.counts.staleCaptions));
   if(index===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
   b.textContent=studio.open?labels[i]:stages[i][3];
   const stale=step.id===5&&snapshot.counts.staleCaptions;
   b.dataset.check=stale?'review':b.dataset.done==='true'?'ready':'todo';
   b.title=(stale?'需要修改':step.done?'已完成':'待完成')+' · '+step.detail;
   b.setAttribute('aria-label',step.id+' '+(studio.open?labels[i]:step.title)+' · '+(studio.open?b.title:step.detail));
  }
  const current=snapshot.steps[index];
  heading.textContent=current.id+' / 7 · '+current.title;
  detail.textContent=current.detail+'。'+stages[index][2];
  next.hidden=index===6;actions.replaceChildren();
  manual.hidden=!studio.open||index!==0||Boolean(production.pending());
  if(studio.open){
   form.dataset.chapter=String(index+1);
   heading.textContent='第 '+(index+1)+' 步：'+tasks[index];
   detail.textContent=instructions[index]+(index>0?'  '+current.detail:'');
   tip.textContent=tips[index];back.hidden=index===0;
   if(index)back.textContent='上一步：'+labels[index-1];
   forward.textContent=index===6?'导出设置 →':index===0?production.pending()?'查看待确认的草稿':snapshot.script.length?'下一步：分镜 →':'准备分镜 →':'下一步：'+labels[index+1]+' →';
   forward.disabled=index===6&&!snapshot.duration;
   undo.hidden=index===0;remember(snapshot);
   if(index===0){topicCards();return}
  }
  switch(index){
   case 0: actions.append(button(null,production.pending()?'继续审阅':'填写分镜',()=>{collapse();resume()}));break;
   case 1:
    if(!studio.open||!snapshot.script.length){inspector(snapshot.script,'编辑字幕');native('addSubtitle','新增字幕',true,'guideNativeCaption')}
    break;
   case 2: if(openDedicated)dedicated('scene','进入场景工作台');inspector(snapshot.scenes,'编辑场景');native('oneMaterials','素材库',false);native('scultaLaunch','科学 CAD');break;
   case 3:
    if(openDedicated){dedicated('character','进入人物工作台');dedicated('motion','进入动效工作台')}
    else {if(studio.open)add('oneGuideMotion','添加动效',()=>openTool(showMotion));inspector(snapshot.actors,'编辑表演');native('openMotionLibrary','场景与动作');native('openFacePro','表情与口型')}
    break;
   case 4:
    if(snapshot.script.length)add('oneGuideNarrate','匹配本地标准配音',()=>audio(5));
    upload('oneGuideVoice',5,'导入整片旁白 · 自动匹配口型');upload('oneGuideMusic',6,'导入配乐');
    break;
   case 5: if(studio.open)add('guideWatch','从头试听',()=>openTool(()=>{closeDrawer();playFromStart()})).disabled=!snapshot.duration;add('oneGuideMotion','原生动效',()=>openTool(showMotion));native('fitTimeline','适应全片');native('oneMark','画面批注');break;
   case 6:
    add('oneGuidePlay','从头播放',()=>openTool(()=>{closeDrawer();playFromStart()})).disabled=!snapshot.duration;
    add('oneGuideExport','导出设置',()=>openTool(()=>by('oneExport').click())).disabled=!snapshot.duration;
  }
  if(studio.open&&snapshot.script.length)storyboard(snapshot);
  if(studio.open&&!snapshot.script.length)actions.prepend(button('guideWrite','先写文案',()=>visit(0)));
 }
 document.addEventListener('alan:export-outcome',()=>sync(true));
 function openStep(step,target){
  panel.hidden=false;toggle.setAttribute('aria-expanded','true');visit(step-1);
  const field=target&&by(target);if(field)focusInDrawer(field);
 }
 return {sync,openStep};
}
