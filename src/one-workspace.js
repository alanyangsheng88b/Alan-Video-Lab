import './one-workspace.css';

const svg={
 start:'M4 5h16v14H4zM12 8v8m-4-4h8',play:'M8 5l12 7-12 7z',folder:'M3 7h7l2 2h9v11H3z',
 edit:'M5 19h14M7 15 17 5l3 3-10 10H7z',mark:'M5 6h14v10H9l-4 4zM9 10h6m-6 3h4',export:'M3 16v4h18v-4M12 4v11m-4-4 4 4 4-4',
};
export function editorRoute(query,packaged=false){
 const name=new URLSearchParams(query).get('studio');
 if(name==='legacy-production')return 'legacy';
 return name==='editor'||name==='production'||(!name&&packaged)?'native':'other';
}
export function draftPlacement(count,{ratio,fps}){
 return {placement:count>0?'append':'replace',ratio:ratio??'16:9',fps:fps??30};
}
function el(tag,id,text){
 const n=document.createElement(tag);if(id)n.id=id;if(text)n.textContent=text;return n;
}
function icon(symbol){
 const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
 n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');n.setAttribute('fill','none');
 n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.6');n.setAttribute('stroke-linejoin','round');
 const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',svg[symbol]);n.append(p);return n;
}
function button(id,label,symbol){
 const n=el('button',id);n.type='button';if(symbol)n.append(icon(symbol));n.append(el('span',null,label));return n;
}
function field(f,label){const n=el('label');n.append(el('span',null,label),f);return n}
function select(id,items){
 const n=el('select',id);
 for(const [v,label] of items)n.append(new Option(label,v));return n;
}
function setText(n,t){if(n.textContent!==t)n.textContent=t}

export function installOneWorkspace({app,production,read,pause,playFromStart,emptyProject,authorizeExport}){
 const $=id=>document.getElementById(id),left=app.querySelector('.library'),right=app.querySelector('.assistant');
 const s=el('section','oneQuick');s.className='one-quick';s.setAttribute('aria-label','常用剪辑操作');
 const phrase=el('span','oneHint'),focus=el('strong','oneCurrent');phrase.className='one-hint';
 const start=button('oneStart','创建分镜','start'),example=button('oneExample','播放示例','play'),
  folder=button('oneMaterials','素材','folder'),properties=button('oneProperties','属性','edit'),
  mark=button('oneMark','画面批注','mark'),download=button('oneExport','导出设置','export'),
  tools=button('oneDesktopTools','高级工具');
 const nav=app.querySelector('.workspace-nav');
 if(nav){
  if(!nav.id)nav.id='oneAdvancedNav';
  app.dataset.oneDesktopTools='closed';
  tools.setAttribute('aria-controls',nav.id);tools.setAttribute('aria-expanded','false');
  tools.onclick=()=>{
   const open=app.dataset.oneDesktopTools!=='open';
   app.dataset.oneDesktopTools=open?'open':'closed';tools.setAttribute('aria-expanded',String(open));
  };
 }else tools.hidden=true;
 s.append(focus,phrase,start,example,folder,properties,mark,download,tools);
 app.querySelector('.center .bar').after(s);

 let draft=null,exportRevision=null;
 const form=el('section','oneStartForm');form.className='one-panel';form.hidden=true;form.setAttribute('aria-labelledby','oneStartHeading');
 const title=el('h3','oneStartHeading','创建分镜');
 const topic=el('input','oneTopic');topic.maxLength=400;topic.placeholder='例如：MOSFET 为什么能控制电流？';
 const seconds=el('input','oneDuration');seconds.type='number';seconds.min='6';seconds.max='60';seconds.step='1';seconds.value='12';
 const ratio=select('oneRatio',[['16:9','16:9 横屏'],['9:16','9:16 竖屏'],['1:1','1:1 方形'],['4:3','4:3 横屏']]);
 const fps=select('oneFPS',[['30','30 fps'],['60','60 fps']]);
 const placement=select('onePlacement',[['append','追加到片尾'],['replace','替换当前内容']]);
 const settings=el('div');settings.className='one-fields';settings.append(field(seconds,'时长 · 秒'),field(ratio,'画幅'),field(fps,'帧率'),field(placement,'放置方式'));
 const review=el('section','oneReview');review.hidden=true;review.setAttribute('aria-live','polite');
 const reviewTitle=el('strong','oneReviewSummary'),list=el('ol');const apply=button('oneApply','加入时间轴'),reject=button('oneDiscard','放弃草稿');
 review.append(reviewTitle,list,apply,reject);
 const plan=button('onePlan','预览分镜草稿'),reset=button('oneBlank','创建空白工程'),close=button('oneCloseStart','关闭');
 const notice=el('p','oneStartStatus');notice.setAttribute('role','status');
 form.append(title,field(topic,'视频主题'),settings,plan,reset,close,review,notice);

 const ex=el('section','oneExportPanel');ex.className='one-panel';ex.hidden=true;ex.setAttribute('aria-labelledby','oneExportHeading');
 const format=select('oneExportFormat',[['mp4','MP4 · H.264'],['webm','WebM · VP9 或 VP8']]);
 const quality=select('oneExportQuality',[['1080','1080p'],['720','720p']]);
 const exState=el('p','oneExportState','只有文件实际生成后才算导出完成。');exState.setAttribute('role','status');
 const exRun=button('oneExportRun','生成视频文件'),exClose=button('oneExportClose','关闭');
 const permission=el('input','oneExportKeepVoice');permission.type='checkbox';
 const staleChoice=field(permission,'继续用原旁白导出');staleChoice.hidden=true;
 const exWarning=el('p','oneExportWarning');exWarning.setAttribute('role','status');
 ex.append(el('h3','oneExportHeading','导出当前工程'),field(format,'格式'),field(quality,'分辨率'),
  el('small',null,'沿用工程画幅和帧率；仅混入已启用的独立音轨。'),exWarning,staleChoice,exRun,exClose,exState);
 const h=left.querySelector('h3');h.after(form,ex);
 function showLeft(){right.classList.remove('drawer-open');left.classList.add('drawer-open')}
 function showStarter(){
  if(read().blocked&&!read().playing)return;
  pause();
  if(form.hidden){
   const r=read(),d=draftPlacement(r.count,r);
   placement.value=d.placement;ratio.value=d.ratio;fps.value=String(d.fps);
   form.hidden=false;ex.hidden=true;showLeft();form.scrollIntoView({block:'nearest'});
  }else showLeft();
  topic.focus({preventScroll:true});
 }
 function noDraft(){
  const mine=draft;draft=null;review.hidden=true;list.replaceChildren();
  if(mine&&production.pending()?.id===mine.id)production.reject(mine.id);
 }
 function error(err){notice.textContent=err?.message??'请重试。'}
 function makePlan(){
  try{
   pause();
   if(!topic.value.trim())throw Error('先输入一个视频主题。');
   if(!seconds.validity.valid)throw Error('请输入 6 至 60 秒的整数时长。');
   noDraft();
   const r=production.describe();
   draft=production.plan({revision:r.revision,op:'film',topic:topic.value,duration:Number(seconds.value),ratio:ratio.value,fps:Number(fps.value),placement:placement.value});
   reviewTitle.textContent=draft.summary;
   for(const row of draft.shots)list.append(el('li',null,row.start.toFixed(1)+'–'+row.end.toFixed(1)+' 秒 · '+row.text));
   apply.firstElementChild.textContent=draft.removed?'确认替换 '+draft.removed+' 个片段':'加入时间轴';
   review.hidden=false;notice.textContent='确认之前，时间轴没有变化。';review.scrollIntoView({block:'nearest'});apply.focus({preventScroll:true});
  }catch(e){error(e)}
 }
 plan.onclick=makePlan;
 form.addEventListener('input',()=>{if(draft)try{noDraft();notice.textContent='设置已更新，请重新预览草稿。'}catch(e){error(e)}});
 topic.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();makePlan()}});
 close.onclick=()=>{try{noDraft()}catch(e){error(e)}form.hidden=true;left.classList.remove('drawer-open');start.focus({preventScroll:true})};
 reject.onclick=()=>{try{noDraft();notice.textContent='已放弃，工程未修改。'}catch(e){error(e)}};
 apply.onclick=()=>{
  try{
   if(!draft)throw Error('请先生成分镜草稿。');
   const result=production.accept(draft.id);noDraft();
   form.hidden=true;left.classList.remove('drawer-open');
   notice.textContent='已将 '+result.shots.length+' 段分镜加入当前时间轴。';
   $('notice').textContent=notice.textContent;refresh();
  }catch(e){error(e)}
 };
 reset.onclick=()=>{if(read().blocked)return;try{noDraft();if(emptyProject()){form.hidden=true;left.classList.remove('drawer-open');refresh()}}catch(e){error(e)}};
 start.onclick=showStarter;
 example.onclick=()=>{
  const r=read();
  if(r.sample&&r.count){playFromStart();return}
  showStarter();topic.value='氮化镓为什么能高速开关？';seconds.value='12';makePlan();
 };
 folder.onclick=()=>{showLeft();const b=$('import');b.focus({preventScroll:true})};
 properties.onclick=()=>{left.classList.remove('drawer-open');right.classList.add('drawer-open');right.scrollTop=0;
  const p=right.querySelector('#contextPath')??right.querySelector('#properties');if(p){p.tabIndex=-1;p.focus({preventScroll:true})}};
 mark.onclick=()=>{if(!read().blocked){$('reviewOpen')?.click()}};
 function openExport(){
  if(read().exporting)return;
  try{noDraft()}catch(e){error(e)}
  form.hidden=true;ex.hidden=false;permission.checked=false;quality.value=$('quality').value;showLeft();refreshExport();ex.scrollIntoView({block:'nearest'});format.focus({preventScroll:true});
 }
 download.onclick=openExport;
 exClose.onclick=()=>{authorizeExport(null);ex.hidden=true;left.classList.remove('drawer-open');download.focus({preventScroll:true})};
 exRun.onclick=()=>{
  if(!refreshExport())return;
  const id=format.value==='webm'?'exportWebM':'export';
  const b=$(id);if(!b||b.disabled||read().exporting)return;
  authorizeExport(permission.checked?exportRevision:null);
  $('quality').value=quality.value;b.click();
 };
 function refreshExport(){
  if(ex.hidden)return false;
  const snapshot=production.describe(),stale=snapshot.counts.staleCaptions??0;
  if(exportRevision!==snapshot.revision){exportRevision=snapshot.revision;permission.checked=false}
  staleChoice.hidden=!stale;
  const viable=snapshot.steps[2].done&&snapshot.duration<=60;
  setText(exWarning,!snapshot.steps[2].done?'先在时间轴加入画面。':snapshot.duration>60?'先将工程缩短到 60 秒内。':
   stale?stale+' 句字幕已修改，旁白仍是原版本。可先更新旁白，或明确保留原音。':'');
  const ready=viable&&(!stale||permission.checked)&&!read().exporting;
  exRun.disabled=!ready;return ready;
 }
 permission.onchange=refreshExport;
 document.addEventListener('alan:export-outcome',e=>{
  const v=e.detail;
  const text=v.stage==='complete'?v.format.toUpperCase()+' 文件已生成。':v.stage==='encoding'?'正在编码。可使用底部的取消按钮。':
   v.stage==='cancelled'?'已取消，没有生成文件。':v.stage==='failed'?'导出未完成：'+v.message:'等待导出。';
  setText(exState,text);exRun.disabled=v.stage==='encoding';
 });
 function refresh(){
  const r=read();const enabled=!r.blocked||r.playing;
  setText(focus,r.selection|| (r.sample&&r.count?'示例工程':r.count?'当前工程':'空白工程'));
  setText(phrase,r.exporting?'正在编码视频':r.selection?'在右侧编辑选中内容；在底部定位时间。':r.count?'点下方片段开始编辑。':'从主题生成草稿，确认前不会写入工程。');
  example.hidden=r.count>0&&!r.sample;
  setText(example.lastElementChild,r.sample&&r.count?'播放示例':'试用科普分镜');
  properties.disabled=!r.selection;
  mark.disabled=!enabled||!r.count||r.playing;
  download.disabled=r.exporting||!r.count;
  start.disabled=!enabled;
 }
 const readyObserver=new MutationObserver(()=>{refresh();if(!ex.hidden)refreshExport()});
 readyObserver.observe(app,{attributes:true,attributeFilter:['data-sample-state','inert']});
 readyObserver.observe($('lanes'),{childList:true});
 refresh();return {refresh,openStarter:showStarter,openExport};
}
