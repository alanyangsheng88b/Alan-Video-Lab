// Non-destructive quick fade for a plain, visible, unanimated-opacity layer.
// Transform channels sharing timestamps must retain both values and easing.
function fadeContext(source,layerId,{playhead,visibleStart,visibleEnd,fps}){
 const layers=source?.motion?.layers,slot=layers?.findIndex(x=>x.id===layerId)??-1;
 const layer=layers?.[slot];
 if(!['text','subtitle'].includes(layer?.kind)||layer.hidden||layer.parent)
  throw Error('仅支持未分组且可见的普通文字与字幕。');
 if(![30,60].includes(fps)||![playhead,visibleStart,visibleEnd].every(Number.isFinite))
  throw Error('播放头或片段时段无效。');
 if(layer.keys.some(k=>k.opacity!==undefined))throw Error('已有透明度关键帧，请在高级编辑中调整。');
 if(!(layer.opacity>0))throw Error('图层已经透明。');
 const start=Math.max(layer.start,visibleStart),end=Math.min(layer.end,visibleEnd,source.duration);
 if(!(playhead>=start&&end-playhead>=2/fps-1e-8))
  throw Error('请将播放头置于图层可见时段内，并保留至少两帧。');
 const matching=layer.keys.find(k=>k.time===playhead);
 if(matching?.ease&&!['linear','smooth'].includes(matching.ease))
  throw Error('播放头关键帧有特殊缓动，请在高级编辑中调整。');
 const extra=Number(!matching)+Number(!layer.keys.some(k=>k.time===end));
 if(layer.keys.length+extra>120)throw Error('图层已达关键帧数上限。');
 return {layers,slot,layer,end,playhead};
}

export function canPlanMotionLayerFade(source,layerId,target){
 try{fadeContext(source,layerId,target);return '';}
 catch(e){return e.message;}
}

export function planMotionLayerFade(source,layerId,target){
 const {layers,slot,layer,end,playhead}=fadeContext(source,layerId,target);
 const keys=layer.keys.map(k=>({...k}));
 const put=(t,opacity)=>{
  const exact=keys.find(k=>k.time===t);
  if(exact)exact.opacity=opacity;
  else keys.push({time:t,opacity,ease:'linear'});
 };
 put(playhead,layer.opacity);put(end,0);
 keys.sort((a,b)=>a.time-b.time);
 const next=layers.slice();next[slot]={...layer,keys};
 return {...source,motion:{...source.motion,layers:next}};
}
