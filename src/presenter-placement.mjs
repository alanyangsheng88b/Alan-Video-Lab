import {previewIsCurrent} from './preview-frame.mjs';

export function canNudgePaintedPresenter(committed,actor,stamp,paintedTime){
 return !!(actor&&committed?.actor===actor&&committed.ir===actor.ir&&
  previewIsCurrent(committed.stamp,stamp)&&paintedTime===String(committed.stamp.time));
}

// Translate the authored actor and each recorded root pose by the same amount.
export function nudgePresenterPlacement(ir,axis,step){
 if(!ir?.presenter||![0,1,2].includes(axis)||![-.1,.1].includes(step))
  throw Error('请选择有效的人物站位方向。');
 const raw=structuredClone(ir);
 for(const pose of [raw.presenter,...(raw.presenter.take??[])]){
  const next=Math.round((pose.position[axis]+step)*1e9)/1e9;
  if(!Number.isFinite(next)||Math.abs(next)>30)throw Error('移动会超出人物站位范围。');
  pose.position[axis]=next;
 }
 return raw;
}

// The renderer takes yaw from the sampled take when present. Rotate all
// recorded headings, not just the fallback yaw; leave the actual path intact.
export function adjustPresenterFraming(ir,kind,direction){
 if(!ir?.presenter||!['yaw','height'].includes(kind)||![-1,1].includes(direction))
  throw Error('请选择有效的人物构图操作。');
 const raw=structuredClone(ir),p=raw.presenter;
 if(kind==='height'){
  const h=p.height*(direction===1?1.1:.9);
  if(!Number.isFinite(h)||h<.2||h>8)throw Error('超出人物高度范围。');
  p.height=h;
 }else{
  const angle=direction*Math.PI/12;
  for(const pose of [p,...(p.take??[])]){
   const yaw=pose.yaw+angle;
   if(!Number.isFinite(yaw))throw Error('人物朝向无效。');
   pose.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  }
 }
 return raw;
}
