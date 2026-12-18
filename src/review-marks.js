import {canGradeSurface,canGradeLights,lighting,surface as materialFields} from './cinematic-grades.mjs';
import {frameAt,lastFrame,limits,objects,timecode,inScope,validateMarks} from './review-marks.mjs';
import './review-marks.css';

const symbols={
 circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 box:'M4 5h16v14H4z',arrow:'M4 19 19 4H8m11 0v11',text:'M4 8V5h16v3M12 5v14m-4 0h8',
 pen:'M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M10 14l1-4 8-8 3 3-8 8z'
};
function svg(tag,attrs){
 const s=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))s.setAttribute(k,v);
 return s;
}
function icon(name){
 const s=svg('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'});
 s.append(svg('path',{d:symbols[name]}));return s;
}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const point=(e,rect)=>[clamp((e.clientX-rect.left)/rect.width,0,1),clamp((e.clientY-rect.top)/rect.height,0,1)];

export function installReviewMarks({screen,read,commit,seekFrame,hit,tracks,say}){
 const launch=document.createElement('button');
 launch.id='reviewOpen';launch.title='画面批注';launch.setAttribute('aria-label','画面批注');
 launch.append(icon('pen'),'批注');
 document.querySelector('.studio-preview-info').prepend(launch);
 const dlg=document.createElement('dialog');
 dlg.id='reviewMarks';dlg.setAttribute('aria-labelledby','markTitle');
 dlg.innerHTML=`<div class="mark-top">
 <strong id="markTitle">画面批注</strong>
 <select id="markHistory" aria-label="已存批注"></select>
 <button id="markNew">新批注</button>
 <button id="markClose" aria-label="关闭批注">×</button>
</div>
<div class="mark-main">
 <div class="mark-monitor"><div class="mark-fit">
  <svg id="reviewSurface" role="img" aria-label="在画面上拖动标记位置"></svg>
 </div></div>
 <div class="mark-tools" role="group" aria-label="批注工具">
  <button data-mark-tool="circle">圈选</button><button data-mark-tool="box">框选</button>
  <button data-mark-tool="arrow">箭头</button><button data-mark-tool="text">文字</button>
  <button id="markClear">重画</button>
 </div>
 <div class="mark-player">
  <button id="markPrev" aria-label="前一帧">‹</button>
  <input id="markScrub" type="range" step="1" min="0" aria-label="定位画面">
  <button id="markNext" aria-label="后一帧">›</button>
  <output id="markClock"></output>
 </div>
</div>
<div class="mark-details">
 <div class="mark-row">
  <label>当前帧<input id="markFrame" type="number" min="0" step="1" inputmode="numeric"></label>
  <label>首帧<input id="markStart" type="number" min="0" step="1" inputmode="numeric"></label>
  <label>末帧<input id="markEnd" type="number" min="0" step="1" inputmode="numeric"></label>
 </div>
 <div class="mark-row">
  <button id="markSingle">仅此帧</button><button id="markWhole">整段</button>
  <output id="markLength"></output>
 </div>
 <label>轨道 / 片段<select id="markClip"></select></label>
 <label>目标对象<select id="markObject"></select></label>
 <div id="markLook" role="group" aria-label="整段材质与灯光" hidden>
  <select id="markLookField" aria-label="调整参数"></select>
  <input id="markLookValue" type="number" inputmode="decimal" step="any" required aria-label="目标值（百分比）">
  <span>%</span><button id="markLookFill" type="button" title="填入修改要求，仍需审阅">填入</button>
 </div>
 <label>修改要求<textarea id="markRequest" maxlength="500" rows="3" placeholder="例如：把框内芯片的不透明度改为 60%"></textarea></label>
 <output id="markStatus" role="status"></output>
</div>
<div class="mark-actions">
 <button id="markRemove">删除</button>
 <button id="markSave">保存批注</button><button id="markSend">交给助手</button>
</div>`;
 document.body.append(dlg);
 const $=id=>dlg.querySelector('#'+id),surface=$('reviewSurface'),fit=surface.parentElement,area=fit.parentElement;
 const frame=$('markFrame'),start=$('markStart'),end=$('markEnd'),scrub=$('markScrub');
 const clips=$('markClip'),target=$('markObject'),request=$('markRequest'),history=$('markHistory');
 const tools=[...dlg.querySelectorAll('[data-mark-tool]')];
 const message=text=>{$('markStatus').textContent=text};
 const list=()=>structuredClone(read().annotations);
 const get=id=>list().find(n=>n.id===id)??null;
 const selectedClip=()=>read().clips.find(c=>c.id===clips.value);
 let lastId=null,editId=null,tool='circle',shape=null,drag=null,manual=null,home=null,at=0,waitToken=0,paintFrame=0;
 const current=()=>get(lastId)??list().at(-1)??null;

 function paint(){
  if(paintFrame){cancelAnimationFrame(paintFrame);paintFrame=0}
  surface.replaceChildren();
  const mark=drag?.next??shape;
  if(!mark)return;
  const w=surface.clientWidth,h=surface.clientHeight;
  const x=mark.x1*w,y=mark.y1*h,u=mark.x2*w,v=mark.y2*h;
  const style={stroke:'#ffd05b','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round',fill:'#ffc64d15'};
  if(mark.tool==='circle'){
   surface.append(svg('ellipse',{...style,cx:(x+u)/2,cy:(y+v)/2,rx:Math.abs(u-x)/2,ry:Math.abs(v-y)/2}));
  }else if(mark.tool==='box'){
   surface.append(svg('rect',{...style,x:Math.min(x,u),y:Math.min(y,v),width:Math.abs(x-u),height:Math.abs(y-v),rx:3}));
  }else if(mark.tool==='arrow'){
   const angle=Math.atan2(v-y,u-x),head=Math.min(17,Math.hypot(u-x,v-y)*.45);
   const tip=d=>[u-head*Math.cos(angle+d),v-head*Math.sin(angle+d)].join(' ');
   surface.append(svg('path',{...style,fill:'none',d:'M'+x+' '+y+' L'+u+' '+v+' M'+tip(.47)+' L'+u+' '+v+' L'+tip(-.47)}));
  }else{
   const text=svg('text',{x:clamp(x,7,w-7),y:clamp(y,21,h-7),'text-anchor':x>w/2?'end':'start',
    fill:'#ffda78',stroke:'#10192b','stroke-width':4,'paint-order':'stroke','font-size':16,'font-weight':700});
   const label=request.value.trim()||'填写批注';
   const count=Math.max(2,Math.floor(Math.max(x,w-x)/17)-1);
   text.textContent=Array.from(label).slice(0,count).join('')+(Array.from(label).length>count?'…':'');
   surface.append(text);
  }
 }
 function layout(){
  if(!dlg.open)return;
  const scale=Math.min(area.clientWidth/screen.width,area.clientHeight/screen.height);
  fit.style.width=screen.width*scale+'px';fit.style.height=screen.height*scale+'px';paint();
 }
 const observer=new ResizeObserver(layout);
 function choose(next){
  tool=next;
  for(const b of tools)b.setAttribute('aria-pressed',String(b.dataset.markTool===tool));
 }
 for(const b of tools){
  const kind=b.dataset.markTool;
  b.prepend(icon(kind));b.onclick=()=>{choose(kind);message(kind==='text'?'点按画面放置文字批注':'在画面上拖动绘制，重新绘制会替换当前标记')};
 }
 // Only the user can widen the selection to the whole clip. This helper
 // composes plain text; the normal proposal validator is still authoritative.
 const look=$('markLook'),field=$('markLookField'),value=$('markLookValue');
 const initialHint=request.placeholder;
 function lookFields(){
  const c=selectedClip(),id=target.value;
  const rig=id==='@lighting'&&canGradeLights(c);
  const obj=canGradeSurface(c)&&c.ir.objects.find(o=>o.id===id);
  const whole=c&&start.valueAsNumber===Number(start.min)&&end.valueAsNumber===Number(end.max);
  look.hidden=!(whole&&(rig||obj));
  request.placeholder=rig?'点「整段」调整灯光，例如：主光改为 120%':obj?'不透明度改为 60%；点「整段」还可调节材质':initialHint;
  if(look.hidden)return;
  const fields=rig?lighting:materialFields,source=rig?c.ir.cinema:obj;
  field.replaceChildren(...Object.entries(fields)
   .filter(([key])=>key!=='metalness'||obj.material!=='glass')
   .map(([key,[name]])=>new Option(name,key)));
  field.onchange=()=>{
   const [name,min,max,fallback]=fields[field.value];
   value.min=100*min;value.max=100*max;
   value.value=Number(((source[field.value]??fallback)*100).toFixed(4));
   value.title=name+' · '+value.min+'% 到 '+value.max+'%';
  };
  field.onchange();
 }
 $('markLookFill').onclick=()=>{
  if(look.hidden||!value.reportValidity())return;
  request.value=field.selectedOptions[0].text+'改为 '+value.valueAsNumber+'%';
  paint();message('已填入整段要求。点「交给助手」→「规则建议」对比画面，接受后才会应用。');
 };
 function range(){
  lookFields();
  const n=end.valueAsNumber-start.valueAsNumber+1;
  $('markLength').textContent=n>0?n+' 帧 · '+(n/read().fps).toFixed(2)+' s':'请检查范围';
 }
 function setTarget(clip,id){
  const entries=objects(clip);
  target.replaceChildren(new Option('整个片段',''),...entries.map(o=>new Option(o.name+' · '+o.id,o.id)));
  target.disabled=!entries.length;
  target.value=entries.some(o=>o.id===id)?id:'';
  const [lo,hi]=clip?limits(clip,read().fps):[at,at];
  start.min=lo;start.max=at;end.min=at;end.max=hi;
  start.value=clamp(start.valueAsNumber||0,lo,at);
  end.value=clamp(end.valueAsNumber||0,at,hi);
  range();
 }
 function syncFrame(next,note=null){
  const s=read(),max=lastFrame(s.duration,s.fps);
  const single=start.value===end.value;
  at=clamp(Math.round(Number.isFinite(next)?next:at),0,max);
  frame.value=scrub.value=at;frame.max=scrub.max=max;
  $('markClock').textContent=timecode(at,s.fps)+' · '+s.fps+' fps';
  if(note){start.value=note.startFrame;end.value=note.endFrame}
  else if(single)start.value=end.value=at;
  const active=s.clips.filter(c=>{const [lo,hi]=limits(c,s.fps);return lo<=at&&at<=hi});
  // A manually chosen clip remains pinned across seeks. Never transfer a request
  // to an adjacent shot solely because it happens to occupy the same track.
  const prior=clips.value,preferred=manual?.clipId??(prior||s.selected);
  const selected=active.find(c=>c.id===preferred)??(manual?null:active.find(c=>c.ir)??active[0]);
  clips.replaceChildren(...active.map(c=>new Option(tracks[c.track]+' · '+c.name+' ['+String(c.id).slice(0,7)+']',c.id)));
  if(selected)clips.value=selected.id;
  else{
   const label=active.length?'原片段不在此帧，请选择':'此帧没有活动片段';
   clips.prepend(new Option(label,''));clips.value='';message(label);
  }
  setTarget(selected,manual?.objectId??(selected?.id===prior?target.value:''));
  seekFrame(at);
  const token=++waitToken;surface.dataset.ready='false';
  function ready(){
   if(!dlg.open||token!==waitToken)return;
   const state=read();
   if(state.error){message('当前帧预览失败，请更换帧或检查素材');return}
   if(state.blocked||frameAt(state)!==at){message('播放头已改变，请重新定位');return}
   if(!state.ready){requestAnimationFrame(ready);return}
   surface.dataset.ready='true';layout();
  }
  requestAnimationFrame(ready);
 }
 clips.onchange=()=>{manual={clipId:clips.value};setTarget(selectedClip(),null)};
 target.onchange=()=>{
  manual={clipId:clips.value,objectId:target.value};lookFields();
  if(target.value==='@lighting'&&look.hidden)message('灯光会影响整个片段。点「整段」后就能调整主光、补光和轮廓光。');
 };
 start.oninput=end.oninput=range;
 frame.onchange=()=>syncFrame(frame.valueAsNumber);
 scrub.oninput=()=>syncFrame(scrub.valueAsNumber);
 $('markPrev').onclick=()=>syncFrame(at-1);
 $('markNext').onclick=()=>syncFrame(at+1);
 $('markSingle').onclick=()=>{start.value=end.value=at;range()};
 $('markWhole').onclick=()=>{const c=selectedClip();if(c){[start.value,end.value]=limits(c,read().fps);range()}};
 $('markClear').onclick=()=>{shape=null;paint();message('请重新标记位置')};
 request.oninput=paint;
 function pick(mark){
  const clip=selectedClip();
  if(!clip||manual?.objectId!==undefined)return;
  const tip=mark.tool==='arrow';
  const x=tip?mark.x2:(mark.x1+mark.x2)/2,y=tip?mark.y2:(mark.y1+mark.y2)/2;
  const found=hit(x,y);
  target.value='';lookFields(); // Redrawing over empty space must not retain the old hit.
  if(!found||manual&&found.clipId!==clip.id)return;
  if(![...clips.options].some(o=>o.value===found.clipId))return;
  clips.value=found.clipId;
  setTarget(selectedClip(),found.objectId);
 }
 surface.onpointerdown=e=>{
  if(drag||e.button!==0||!e.isPrimary)return;
  if(surface.dataset.ready!=='true'||!read().ready){message('正在定位画面，请稍候');return}
  e.preventDefault();surface.setPointerCapture(e.pointerId);
  const rect=surface.getBoundingClientRect(),[x,y]=point(e,rect);
  drag={id:e.pointerId,rect,next:{tool,x1:x,y1:y,x2:x,y2:y}};paint();
 };
 surface.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  const m=drag.next;
  if(m.tool==='text')return;
  [m.x2,m.y2]=point(e,drag.rect);
  if(!paintFrame)paintFrame=requestAnimationFrame(paint);
 };
 surface.onpointerup=e=>{
  if(e.pointerId!==drag?.id)return;
  const {next:m,rect}=drag;drag=null;
  if(m.tool!=='text'){
   [m.x2,m.y2]=point(e,rect);
   const width=Math.abs(m.x2-m.x1)*rect.width,height=Math.abs(m.y2-m.y1)*rect.height;
   if(m.tool==='arrow'?Math.hypot(width,height)<6:Math.min(width,height)<4){
    paint();message('请拖动标记范围，或选「文字」后直接点按');return;
   }
  }
  shape=m;pick(m);paint();
  message('已定位 · '+(target.selectedOptions[0]?.text??'片段')+'，请确认范围和修改要求');
  if(m.tool==='text')request.focus();
 };
 surface.onpointercancel=surface.onlostpointercapture=e=>{if(drag?.id===e.pointerId){drag=null;paint()}};

 function menus(){
  history.replaceChildren(new Option('新批注',''),...list().reverse().map(n=>new Option(n.timecode+' · '+n.text.slice(0,30),n.id)));
  history.value=editId??'';
  $('markRemove').disabled=!editId;
 }
 function close(){
  waitToken++;drag=null;observer.disconnect();
  if(paintFrame){cancelAnimationFrame(paintFrame);paintFrame=0}
  if(home){home.replaceWith(screen);home=null}
  if(dlg.open)dlg.close();
 }
 function open(id){
  const s=read();
  if(s.blocked){say('请先结束录制或导出');return false}
  const note=id?get(id):null;
  if(id&&!note)return false;
  if(!dlg.open){
   home=document.createComment('live monitor');screen.before(home);fit.prepend(screen);
   dlg.showModal();observer.observe(area);
  }
  editId=note?.id??null;drag=null;shape=note;
  request.value=note?.text??'';choose(note?.tool??'circle');
  clips.replaceChildren();start.value=end.value=0;
  const valid=inScope(note,s);
  manual=note?{clipId:valid?note.clipId:'',objectId:note.objectId??''}:null;
  syncFrame(note?Math.round(note.time*s.fps):frameAt(s),valid?note:null);
  if(note&&!valid){
   message('旧范围已失效，请重新选择片段与对象');
  }else if(selectedClip())message(note?'可调整定位、重画或更新文字':'拖动画圈、框选或画箭头。帧号从 0 开始，含首尾帧。');
  menus();layout();return true;
 }
 function save(send){
  try{
   const s=read(),clip=selectedClip();
   if(s.blocked||s.error||surface.dataset.ready!=='true'||frameAt(s)!==at)throw Error('正在切换画面，请等定位完成');
   if(!clip)throw Error('请先选择此帧的轨道与片段');
   if(!shape)throw Error('请先在画面上标记位置');
   if(!request.value.trim()){request.focus();throw Error('请填写修改要求')}
   if(!start.validity.valid||!end.validity.valid||start.value===''||end.value==='')throw Error('首末帧须包含当前帧，且位于同一片段内');
   const [note]=validateMarks([{...shape,id:editId??crypto.randomUUID(),frame:at,fps:s.fps,startFrame:start.valueAsNumber,endFrame:end.valueAsNumber,
    track:clip.track,clipId:clip.id,objectId:target.value||null,text:request.value}]);
   if(!inScope(note,s))throw Error('范围或目标已改变，请重新确认');
   const notes=list(),i=notes.findIndex(n=>n.id===editId);
   if(editId&&i<0)throw Error('原批注已移除，请新建批注');
   if(i<0)notes.push(note);else notes[i]=note;
   if(JSON.stringify(notes)!==JSON.stringify(s.annotations))commit(validateMarks(notes));
   lastId=editId=note.id;menus();message('批注已记录 · '+note.timecode);
   if(send){
    close();
    window.dispatchEvent(new CustomEvent('alan:review-note',{detail:structuredClone(note)}));
   }
  }catch(error){message(error.message);$('markStatus').scrollIntoView({block:'nearest'})}
 }
 $('markSave').onclick=()=>save(false);$('markSend').onclick=()=>save(true);
 $('markRemove').onclick=()=>{
  if(editId&&!read().blocked){commit(list().filter(n=>n.id!==editId));lastId=null;open();message('批注已移除，关闭后可撤销')}
 };
 $('markNew').onclick=()=>open();history.onchange=()=>open(history.value);
 $('markClose').onclick=close;launch.onclick=()=>open();
 dlg.oncancel=e=>{e.preventDefault();close()};
 dlg.onkeydown=e=>{
  e.stopPropagation();
  if(!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();syncFrame(at+(e.key==='ArrowLeft'?-1:1));
  }
 };
 async function capture(id){
  const n=get(id),s=read();
  if(!inScope(n,s)||s.blocked||dlg.open)return null;
  seekFrame(n.frame);
  const until=performance.now()+6000;
  while(performance.now()<until){
   const state=read();
   if(state.blocked||frameAt(state)!==n.frame||!inScope(n,state))return null;
   if(state.ready){
    const canvas=document.createElement('canvas');
    canvas.width=screen.width;canvas.height=screen.height;
    canvas.getContext('2d').drawImage(screen,0,0);return canvas;
   }
   await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  return null;
 }
 window.alanReviewMarks=Object.freeze({open:()=>open(),draftJump:open,reveal:open,current,get,list,capture,
  reset:()=>{close();lastId=null}});
}
