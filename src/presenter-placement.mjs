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
