// The shelf may render before HTMLMediaElement has measured source duration.
// Keep readiness ephemeral; never infer clip length from a pending source.
export function mediaInsertState(kind,el){
 if(kind==='image')return {state:'ready',duration:5};
 if(kind!=='audio'&&kind!=='video')return {state:'unknown'};
 if(el?.error)return {state:'error'};
 if(!el||el.readyState<1)return {state:'loading'};
 const duration=el.duration;
 return Number.isFinite(duration)&&duration>0?{state:'ready',duration}:{state:'unknown'};
}

export const mediaStateMessage={
 loading:'正在读取素材时长…',
 error:'素材读取失败 · 点击重试',
 unknown:'无法确认素材时长 · 点击重试'
};

export function watchMediaInsertState(asset,onChange){
 if(asset.kind==='image')return;
 let prior=mediaInsertState(asset.kind,asset.el).state;
 const sync=()=>{
  const state=mediaInsertState(asset.kind,asset.el).state;
  if(state===prior)return;
  prior=state;onChange();
 };
 for(const event of ['loadedmetadata','durationchange','error','emptied'])asset.el.addEventListener(event,sync);
}

// The editor supplies the still-current asset guard for retry/insert. Nothing
// in this view queues an insertion if a pending or old project card is clicked.
export function bindMediaInsertCard(button,asset,{stateLabel,insert,retry,drag}){
 const sync=()=>{
  const {state}=mediaInsertState(asset.kind,asset.el),caption=mediaStateMessage[state]??'';
  button.dataset.mediaInsert=state;
  button.disabled=state==='loading';
  button.draggable=state==='ready';
  button.title=caption?asset.file.name+' · '+caption:asset.file.name;
  button.setAttribute('aria-label',caption?button.title:asset.file.name+' · 添加到时间轴');
  stateLabel.hidden=!caption;
  if(stateLabel.textContent!==caption)stateLabel.textContent=caption;
 };
 button.ondragstart=e=>{
  if(mediaInsertState(asset.kind,asset.el).state==='ready')drag(e);
  else e.preventDefault();
 };
 button.onclick=()=>{
  const {state}=mediaInsertState(asset.kind,asset.el);
  if(state==='ready')insert();
  else if(state==='error'||state==='unknown')retry();
 };
 sync();
 return sync;
}
