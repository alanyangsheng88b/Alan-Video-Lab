import './edit-review-ui.css';

// All labels and icons are local constants. Notes, diffs, data and diagnostics
// enter only through textContent, value or a checked PNG data URL.
const paths={
 guide:'M5 20V5l7-2 7 2v15l-7-2-7 2zM12 3v15',
 pro:'M3 4h18v16H3zM8 4v16M15 4v16M8 14h7',
 folder:'M3 5h7l3 3h8v12H3zM3 11h18',
 frame:'M4 6V3h3m10 0h3v3m0 12v3h-3M7 21H4v-3M7 8h10v8H7zM12 8v8',
 mark:'M4 4h10m6 10v6H4V8m4 8 1-4L18 3l3 3-9 9-4 1z',
 split:'M3 4h7v16H3zM14 4h7v16h-7zM5 9h3m8 6h3',
 check:'M4 12l5 5L20 6',close:'M5 5l14 14M19 5 5 19',
 arrow:'M4 12h16m-7-7 7 7-7 7',
 rules:'M3 5h3v3H3zM10 6h11M3 11h3v3H3zM10 12h11M3 17h3v3H3zM10 18h8',
 chat:'M4 4h16v12H9l-5 4zM8 9h8m-8 3h5',
 copy:'M8 8h12v13H8zM4 16V3h12',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
 tune:'M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M9 4v4m7 2v4m-8 2v4'
};
const svg=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
const button=(id,icon,label,cls='')=>'<button type="button" id="'+id+'" class="'+cls+'">'+svg(icon)+'<span>'+label+'</span></button>';
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
const by=id=>document.getElementById(id);
const marks=()=>window.alanReviewMarks;
const service=()=>window.alanEditor;
const format=value=>typeof value==='string'?value:JSON.stringify(value,null,2)??'—';
const localized={pending:'待审阅',accepted:'已接受',rejected:'已拒绝',rolledBack:'已回滚',stale:'已过期'};
const timecode=(frame,fps)=>{
 const s=Math.floor(frame/fps),pad=x=>String(x).padStart(2,'0');
 return pad(Math.floor(s/60))+':'+pad(s%60)+':'+pad(frame%fps);
};

const markup=`
 <div class="review-title">
  <span>${svg('split')}<strong id="reviewTitle">审阅局部修改</strong></span>
  <button type="button" id="reviewClose" aria-label="关闭审阅">${svg('close')}</button>
 </div>
 <div class="review-scroll">
  <div id="reviewCompose">
   <section class="review-context" aria-label="批注目标">
    <div id="reviewStill" hidden></div>
    <div class="review-request">
     <span id="reviewStamp"></span><strong id="reviewNoteText"></strong><div id="reviewScope"></div>
     ${button('reviewAdjust','mark','调整目标')}
    </div>
   </section>
   <div id="reviewChoices">
    <button type="button" id="reviewRules" aria-label="规则建议">${svg('rules')}<span>规则建议<small>本地匹配，不调用 AI</small></span></button>
    <button type="button" id="reviewChat" aria-label="ChatGPT 交接" aria-controls="reviewExchange" aria-expanded="false">${svg('chat')}<span>ChatGPT 交接<small>复制任务，粘贴回复</small></span></button>
   </div>
   <section id="reviewExchange" hidden aria-label="结构化修改请求">
    <div class="review-section-title"><label for="reviewBrief">1 · 交给 ChatGPT</label>${button('reviewCopy','copy','复制任务')}</div>
    <small>含批注、目标数据和示例。请先查看内容，复制后自行发送，本站不会自动上传。</small>
    <textarea id="reviewBrief" readonly spellcheck="false" rows="3"></textarea>
    <label for="reviewPatch">2 · 粘贴返回的修改 JSON</label>
    <textarea id="reviewPatch" spellcheck="false" autocomplete="off" autocapitalize="off" rows="4" placeholder="只粘贴修改指令，不要粘贴密钥或工程文件"></textarea>
    ${button('reviewCheck','check','检查修改','review-primary')}
   </section>
   <section id="reviewPending" hidden aria-label="等待确认">
    <div class="review-section-title"><strong>参数对比</strong><small id="reviewSourceLabel"></small></div>
    <div id="reviewDiff"></div>
    ${button('reviewCompare','split','对比这一帧')}
    <div id="reviewFrames" hidden>
     <figure><figcaption>修改前</figcaption><img id="reviewBeforeFrame" alt="修改前的画面"></figure>
     <figure><figcaption>修改后</figcaption><img id="reviewAfterFrame" alt="修改后的画面"></figure>
    </div>
    <small id="reviewFrameStatus" role="status"></small>
   </section>
  </div>
  <section id="reviewHistory" aria-label="本次会话修改记录" hidden></section>
 </div>
 <div class="review-bottom">
  <div id="reviewStatus" role="status" aria-live="polite"></div>
  <div id="reviewActions" hidden>
   ${button('reviewReject','close','拒绝修改')}${button('reviewContinue','tune','继续调整')}${button('reviewAccept','check','接受修改','review-primary')}
  </div>
 </div>`;

// The same, unmodified native history and drawers are used in both workspaces.
function installGuide({app,main,modes,left,libraryButton}){
 const guide=node('nav');guide.id='reviewGuide';guide.setAttribute('aria-label','新手操作');
 guide.innerHTML=button('reviewGuideLibrary','folder','素材和场景')+button('reviewGuideSeek','frame','逐帧定位')+button('reviewGuideMark','mark','批注修改');
 main.before(guide);
 const sync=()=>{
  const simple=app.classList.contains('simple-workspace');
  const label=simple?'专业模式':'新手模式';
  modes.innerHTML=svg(simple?'pro':'guide')+'<span>'+label+'</span>';
  modes.title=simple?'切回专业模式，常驻显示编辑面板':'切换新手模式，按步骤创作';
  guide.hidden=!simple;
  by('reviewGuideMark').disabled=!marks()?.open;
 };
 modes.addEventListener('click',sync);sync();
 by('reviewGuideLibrary').onclick=()=>{if(!left.classList.contains('drawer-open'))libraryButton.click()};
 by('reviewGuideSeek').onclick=()=>{
  for(const drawer of main.querySelectorAll('aside.drawer-open'))drawer.classList.remove('drawer-open');
  by('seek').scrollIntoView({block:'center'});by('seek').focus({preventScroll:true});
 };
 by('reviewGuideMark').onclick=()=>marks()?.open();
}

function differences(list,changes){
 list.replaceChildren();
 for(const {label,before,after} of changes){
  const row=node('div','review-change');row.append(node('strong','',label));
  for(const [cls,title,value] of [['review-before','修改前',before],['review-after','修改后',after]]){
   const field=node('div',cls);field.append(node('small','',title),node('pre','',format(value)));row.append(field);
  }
  list.append(row);
 }
}

function transfer(source){
 const text=source.trim();
 if(!text||text.length>64000)throw Error('请粘贴一份不超过 64,000 字符的修改 JSON。');
 const code=text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
 let value;
 try{value=JSON.parse(code?code[1]:text)}catch{throw Error('不是有效的 JSON，请只粘贴 ChatGPT 返回的修改指令。')}
 if(!value||Array.isArray(value)||typeof value!=='object')throw Error('需要包含 operations 的修改指令对象。');
 return value;
}

export function installEditReview(options){
 installGuide(options);
 const host=node('div','review-entry');host.hidden=true;
 host.innerHTML=button('reviewAssistantOpen','mark','批注与审阅')+
  '<button type="button" id="reviewHistoryOpen" title="本次协作记录" aria-label="本次协作记录">'+svg('history')+'</button><small id="reviewReceipt" role="status"></small>';
 by('mode').before(host);
 const dialog=node('dialog');dialog.id='editReviewDialog';dialog.setAttribute('aria-labelledby','reviewTitle');
 dialog.innerHTML=markup;document.body.append(dialog);
 const status=by('reviewStatus'),draft=by('reviewPatch'),exchange=by('reviewExchange');
 const prior=by('reviewBeforeFrame'),later=by('reviewAfterFrame'),still=by('reviewStill');
 const chat=by('reviewChat'),check=by('reviewCheck'),compare=by('reviewCompare');
 let note=null,pending=null,request=null,epoch=0,copyToken=0;
 const show=(text='',error=false)=>{status.textContent=text;status.classList.toggle('review-warning',error)};
 const fail=e=>show(e?.message||'未能检查这条修改，请重新选择目标。',true);
 const expose=()=>{
  host.hidden=!marks()?.open;
  by('reviewHistoryOpen').hidden=!service()?.history;
  by('reviewGuideMark').disabled=!marks()?.open;
 };
 queueMicrotask(expose);
 const reveal=el=>el.scrollIntoView({block:'nearest'});
 const showExchange=visible=>{
  exchange.hidden=!visible;chat.setAttribute('aria-expanded',String(visible));
 };
 const clearPending=()=>{
  pending=null;request=null;
  by('reviewPending').hidden=by('reviewActions').hidden=by('reviewFrames').hidden=true;
  prior.removeAttribute('src');later.removeAttribute('src');
  by('reviewFrameStatus').textContent='';by('reviewDiff').replaceChildren();
 };
 function drop(){
  const id=pending?.id;clearPending();
  if(id)try{service().reject(id)}catch(e){fail(e)}
 }
 function dismiss(){
  ++epoch;++copyToken;drop();dialog.close();
  note=null;draft.value='';by('reviewBrief').value='';still.replaceChildren();
 }
 function open(history=false){
  by('reviewCompose').hidden=history;by('reviewHistory').hidden=!history;
  by('reviewTitle').textContent=history?'本次协作记录':'审阅局部修改';
  if(!dialog.open)dialog.showModal();
  dialog.querySelector('.review-scroll').scrollTop=0;
  by('reviewClose').focus({preventScroll:true});
 }
 async function capture(active,token){
  if(!marks()?.capture)return;
  try{
   const canvas=await marks().capture(active.id);
   if(!canvas||epoch!==token||!dialog.open||!canvas.width||!canvas.height)return;
   // This canvas is a detached copy, never the monitor or a project asset.
   const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
   const [x,y,a,b]=[active.x1*w,active.y1*h,active.x2*w,active.y2*h];
   const size=Math.max(1,Math.min(w,h)/96);
   ctx.save();ctx.strokeStyle='#40f3ff';ctx.fillStyle='#40f3ff';ctx.lineWidth=size*.6;ctx.lineCap='round';
   ctx.beginPath();
   if(active.tool==='box')ctx.rect(x,y,a-x,b-y);
   else if(active.tool==='circle')ctx.ellipse((x+a)/2,(y+b)/2,Math.abs(a-x)/2,Math.abs(b-y)/2,0,0,Math.PI*2);
   else if(active.tool==='arrow'){
    const angle=Math.atan2(b-y,a-x);ctx.moveTo(x,y);ctx.lineTo(a,b);
    for(const turn of [-.55,.55]){ctx.moveTo(a,b);ctx.lineTo(a-3*size*Math.cos(angle+turn),b-3*size*Math.sin(angle+turn))}
   }else{ctx.arc(x,y,size,0,Math.PI*2);ctx.fill()}
   ctx.stroke();ctx.restore();
   canvas.setAttribute('aria-label','批注所在画面');still.replaceChildren(canvas);still.hidden=false;
  }catch{/* The scoped text and frame number remain usable without a still. */}
 }
 function review(selected){
  expose();drop();const token=++epoch;++copyToken;
  note=structuredClone(selected);draft.value='';by('reviewBrief').value='';
  showExchange(false);still.replaceChildren();still.hidden=true;
  by('reviewStamp').textContent=timecode(note.frame,note.fps)+' · F'+note.frame+' · '+note.fps+' fps';
  by('reviewNoteText').textContent=note.text;
  const clip=service()?.describe?.().clips.find(c=>c.id===note.clipId);
  const target=[clip?.name||note.clipId||'未选片段',note.objectId==='@lighting'?'灯光与调色（整段）':note.objectId?'对象 '+note.objectId:'',note.track!=null?'轨道 '+note.track:'','F'+note.startFrame+'–'+note.endFrame];
  by('reviewScope').textContent=target.filter(Boolean).join(' · ');
  const ready=!!(service()&&clip);
  chat.disabled=by('reviewRules').disabled=!ready;
  show(!service()?'当前版本未连接编辑命令接口。':!clip?'请先调整目标，选择要修改的片段。':'先检查修改，确认后才会写入工程。',!ready);
  open();capture(note,token);
 }
 function loadBrief(){
  by('reviewBrief').value=JSON.stringify(service().brief(note),null,2);
 }
 function propose(input,source){
  drop();
  try{
   const proposal=service().propose(input,note);
   pending=proposal;request=input;
   differences(by('reviewDiff'),proposal.diff);by('reviewSourceLabel').textContent=source;
   showExchange(false);
   by('reviewPending').hidden=by('reviewActions').hidden=false;
   compare.hidden=typeof service().renderComparison!=='function';compare.disabled=false;
   show('尚未写入工程。接受后可撤销。');
   reveal(by('reviewPending'));
  }catch(e){fail(e)}
 }
 by('reviewRules').onclick=()=>{
  try{propose(service().suggest(note),'规则建议 · 本地匹配')}catch(e){fail(e)}
 };
 chat.onclick=()=>{
  if(!exchange.hidden){showExchange(false);return}
  drop();
  try{loadBrief();showExchange(true);show('将任务交给 ChatGPT，再将返回的 JSON 粘贴到这里。');reveal(exchange)}catch(e){fail(e)}
 };
 by('reviewCopy').onclick=async()=>{
  const brief=by('reviewBrief'),token=++copyToken;
  try{
   await navigator.clipboard.writeText(brief.value);
   if(token===copyToken)show('任务已复制。请粘贴到 ChatGPT 中。');
  }catch{
   if(token!==copyToken)return;
   brief.focus();brief.select();show('当前浏览器不能直接复制。已选中任务，请手动复制。');
  }
 };
 draft.oninput=()=>{++copyToken;drop();show('请先检查修改指令。')};
 check.onclick=()=>{
  try{propose(transfer(draft.value),'粘贴的 JSON · 已校验')}catch(e){fail(e)}
 };
 by('reviewContinue').onclick=()=>{
  const priorRequest=request;drop();
  try{
   loadBrief();showExchange(true);draft.value=JSON.stringify(priorRequest,null,2);draft.focus();
   show('在这里调整指令，再检查一次。原提案已取消。');
  }catch(e){fail(e)}
 };
 by('reviewReject').onclick=()=>{drop();show('已拒绝。工程未修改。');by('reviewRules').focus()};
 by('reviewAccept').onclick=()=>{
  if(!pending)return;
  try{
   service().accept(pending.id);clearPending();
   by('reviewReceipt').textContent='已接受修改 · 可撤销';dismiss();
  }catch(e){drop();fail(e)}
 };
 by('reviewAdjust').onclick=()=>{const id=note.id;dismiss();marks().draftJump(id)};
 compare.onclick=async()=>{
  const target=pending;if(!target)return;
  const message=by('reviewFrameStatus');compare.disabled=true;message.textContent='正在渲染同一帧…';
  try{
   const result=await service().renderComparison(target.id);
   if(pending!==target)return;
   for(const url of [result.before,result.after]){
    if(typeof url!=='string'||url.length>16_000_000||!url.startsWith('data:image/png;base64,'))throw Error('未获得有效的同帧画面，仍可查看参数。');
   }
   prior.src=result.before;later.src=result.after;
   await Promise.all([prior.decode(),later.decode()]);
   if(pending!==target)return;
   by('reviewFrames').hidden=false;
   message.textContent=Number.isFinite(result.time)?'同帧对比 · '+result.time.toFixed(3)+' s':'同帧对比';
   reveal(by('reviewFrames'));
  }catch(e){if(pending===target)message.textContent=e.message||'当前无法生成同帧对比。'}
  finally{if(pending===target)compare.disabled=false}
 };
 function history(){
  const list=by('reviewHistory');list.replaceChildren();
  const rows=service().history();
  for(const entry of rows){
   const block=node('section','review-record');
   block.append(node('strong','',(localized[entry.status]??entry.status)+' · F'+entry.startFrame+'–'+entry.endFrame+' · '+(entry.objectId||entry.clipId)));
   const detail=node('div');differences(detail,entry.diff);block.append(detail);
   if(entry.canRollback){
    const rollback=node('button','', '撤销这次修改');rollback.type='button';
    rollback.onclick=()=>{
     try{service().rollback(entry.id);history();show('已回滚这次修改。');by('reviewReceipt').textContent='已回滚修改'}catch(e){fail(e)}
    };
    block.append(rollback);
   }
   list.append(block);
  }
  show(rows.length?'仅最新且未被其他编辑覆盖的修改可回滚。':'本次会话还没有修改记录。');
  open(true);
 }
 by('reviewHistoryOpen').onclick=history;
 by('reviewAssistantOpen').onclick=()=>{
  const selected=marks().current();
  if(selected)review(selected);else marks().open();
 };
 by('reviewClose').onclick=dismiss;
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 window.addEventListener('alan:review-note',e=>{
  const selected=marks()?.get?.(e.detail?.id)??marks()?.current?.();
  if(selected?.id&&selected.id===e.detail?.id)review(selected);
 });
}
