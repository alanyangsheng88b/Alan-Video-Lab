export function installOneMotionFade(apply){
 const panel=document.createElement('section'),button=document.createElement('button'),note=document.createElement('small'),status=document.createElement('output');
 panel.className='one-motion-fade';panel.setAttribute('aria-label','文字图层淡出');
 button.type='button';button.textContent='从播放头淡出';status.setAttribute('role','status');
 note.id='oneMotionFadeHint';button.setAttribute('aria-describedby',note.id);
 panel.append(button,note,status);
 let latest=null;
 function refresh(state,hasDraft){
  const fade=state.fade;
  panel.hidden=!fade;
  if(!fade){latest=null;return;}
  const label=hasDraft?'请先应用或取消文字修改。':fade.reason||'只修改此图层透明度，不改变片段或音频。';
  if(note.textContent!==label)note.textContent=label;
  const blocked=!!(hasDraft||fade.reason||!state.canWrite);
  if(button.disabled!==blocked)button.disabled=blocked;
  latest=blocked?null:{clipId:state.clipId,layerId:state.layerId,revision:state.revision,at:fade.at};
 }
 button.onclick=()=>{
  if(!latest)return;
  try{apply(latest);status.textContent='已应用文字淡出，可撤销。';}
  catch(e){status.textContent=e.message;}
 };
 return {panel,refresh};
}
