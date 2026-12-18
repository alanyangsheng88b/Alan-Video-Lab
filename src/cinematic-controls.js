import './cinematic-controls.css';

const qualityNames={edit:'性能',preview:'均衡',hd:'高清',final:'电影级'};
const qualityHints={edit:'优先操作流畅',preview:'平衡预览细节和帧率',hd:'检查光影与材质',final:'检查成片效果，播放可能较慢'};
export const viewNames={engineering:'CAD 工程',cinematic:'Three.js',hybrid:'融合'};
const viewHints={
 engineering:'CAD 原网格 · 用于核对尺寸，非制造图纸',
 cinematic:'Three.js 电影效果 · 细节为教学示意，不用于测量',
 hybrid:'CAD + Three.js · 仅原网格可测，附加细节为教学示意'
};
export const viewHint=(id,template)=>template==='recipe'&&id!=='engineering'?
 '自由构造保留 CAD 轮廓 · 渲染效果不改变尺寸':viewHints[id];

function select(id,label,names){
 const field=document.createElement('select');
 field.id=id;field.setAttribute('aria-label',label);
 for(const [value,text] of Object.entries(names))field.add(new Option(text,value));
 return field;
}

// Both selectors read from the renderer. Changing the viewing budget is
// not a clip edit, does not write history and does not set output dimensions.
export function qualityControl(id,host,report,redraw){
 const api=window.alanCinematic;
 if(!api)return;
 const wrap=document.createElement('span');
 wrap.className='cine-quality';
 wrap.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V4h4m10 0h4v3M3 17v3h4m10 0h4v-3M12 6l1.6 4.4L18 12l-4.4 1.6L12 18l-1.6-4.4L6 12l4.4-1.6Z"/></svg>';
 const field=select(id,'预览画质',qualityNames);
 const auto=document.createElement('button');
 auto.type='button';auto.id=id==='cinematicQuality'?'cineAuto':'scultaAuto';
 auto.textContent='自动';auto.setAttribute('aria-label','设备自动适配');
 auto.disabled=typeof api.setAuto!=='function';
 auto.onclick=()=>{
  try{api.setAuto(!api.auto())}
  catch(error){report(error.message,true)}
  finally{sync()}
 };
 const sync=()=>{
  const current=api.quality(),automatic=!!api.auto?.();
  auto.setAttribute('aria-pressed',String(automatic));
  auto.title=automatic?'当前自动：'+qualityNames[current]+'。点击保持此档。':'按设备能力自动选择画质';
  field.value=current;
  wrap.title=qualityHints[current]+'。导出使用最终渲染，预览分辨率另设。';
 };
 field.onchange=()=>{
  try{api.setQuality(field.value)}
  catch(error){report(error.message,true)}
  finally{sync()}
 };
 window.addEventListener('alan:quality',()=>{sync();redraw?.()});
 sync();wrap.append(field);host.append(wrap,auto);
}

// The existing inspector is rebuilt on selection, edits, undo and track locks.
// Only attach the selector to the exact, editable Sculta clip shown here.
export function clipViewControl(timing){
 const scene=window.alanScultaScene;
 if(!scene?.setView)return;
 const target=scene.target();
 if(!target)return;
 const {clipId,revision,view,template}=target;
 const group=document.createElement('div'),label=document.createElement('label'),hint=document.createElement('small');
 group.className='cine-inspector';
 label.textContent='片段视图';label.htmlFor='cinematicView';
 const field=select(label.htmlFor,'片段视图',viewNames);
 field.value=view;
 hint.id='cinematicViewHint';hint.textContent=viewHint(view,template);
 field.setAttribute('aria-describedby',hint.id);
 field.onchange=()=>{
  try{
   const next=scene.setView(field.value,{clipId,revision});
   // The existing native change() refresh replaces the properties and input.
   queueMicrotask(()=>{
    const replacement=document.getElementById('cinematicView');
    if(next?.clipId===clipId&&replacement)replacement.focus({preventScroll:true});
   });
  }catch(error){
   field.value=view;
   document.getElementById('notice').textContent=error.message;
  }
 };
 group.append(label,field,hint);timing.after(group);
}
