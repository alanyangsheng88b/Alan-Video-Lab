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
 resume,closeDrawer,playFromStart,showMotion}){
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
 function collapse(){
  panel.hidden=true;toggle.setAttribute('aria-expanded','false');
 }
 collapse();
 const buttons=stages.map((stage,i)=>{
  const b=button(null,stage[3],()=>visit(i));b.dataset.guideStep=String(i+1);tabs.append(b);return b;
 });
 function visit(i){
  index=i;status.textContent='';sync(true);focusInDrawer(buttons[i],panel);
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
 function native(id,label,close=true){
  const target=by(id);if(!target)return;
  add(null,label,()=>{
   if(target.disabled)throw Error('此操作暂不可用，请检查当前片段与播放状态。');
   if(close)closeDrawer();target.click();
  });
 }
 function inspector(rows,label){
  if(!rows.length)return;
  const select=node('select','oneGuideClip');select.setAttribute('aria-label','选择片段');
  for(const row of rows)select.append(new Option(row.start.toFixed(1)+' 秒 · '+(row.text??row.name),row.id));
  actions.append(select);
  add('oneGuideInspect',label,()=>{selectClip(select.value);by('oneProperties').click()});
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
  if(form.hidden){collapse();return}
  if(panel.hidden)return;
  const snapshot=production.describe();
  if(!force&&revision===snapshot.revision)return;
  revision=snapshot.revision;
  for(const [i,step] of snapshot.steps.entries()){
   // The production API reports audio coverage, not whether the words are up to date.
   const b=buttons[i];b.dataset.done=String(step.done&&!(step.id===5&&snapshot.counts.staleCaptions));
   if(index===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
   b.setAttribute('aria-label',step.id+' '+step.title+' · '+step.detail);
  }
  const current=snapshot.steps[index];
  heading.textContent=current.id+' / 7 · '+current.title;
  detail.textContent=current.detail+'。'+stages[index][2];
  next.hidden=index===6;actions.replaceChildren();
  switch(index){
   case 0: actions.append(button(null,production.pending()?'继续审阅':'填写分镜',()=>{collapse();resume()}));break;
   case 1: inspector(snapshot.script,'编辑字幕');native('addSubtitle','新增字幕');break;
   case 2: inspector(snapshot.scenes,'编辑场景');native('oneMaterials','素材库',false);native('scultaLaunch','科学 CAD');break;
   case 3: inspector(snapshot.actors,'编辑表演');native('openMotionLibrary','场景与动作');native('openFacePro','表情与口型');break;
   case 4:
    if(snapshot.script.length)add('oneGuideNarrate','匹配本地标准配音',()=>audio(5));
    upload('oneGuideVoice',5,'导入整片旁白 · 自动匹配口型');upload('oneGuideMusic',6,'导入配乐');
    break;
   case 5: add('oneGuideMotion','原生动效',showMotion);native('fitTimeline','适应全片');native('oneMark','画面批注');break;
   case 6:
    add('oneGuidePlay','从头播放',()=>{closeDrawer();playFromStart()}).disabled=!snapshot.duration;
    add('oneGuideExport','导出设置',()=>by('oneExport').click()).disabled=!snapshot.duration;
  }
 }
 document.addEventListener('alan:export-outcome',()=>sync(true));
 function openStep(step,target){
  panel.hidden=false;toggle.setAttribute('aria-expanded','true');visit(step-1);
  const field=target&&by(target);if(field)focusInDrawer(field);
 }
 return {sync,openStep};
}
