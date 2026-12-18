// Preserve the destination's final narration and editable expression/gaze tracks.
// A body pose can move the head in space but never imports source face controls.
const BODY_HANDS=['body','hands'];
const LOCAL_LANES=new Set(['body','hands','leftHand','rightHand']);

export function performanceCaptureOptions(state,clipSeconds,local){
 const end=Math.min(state?.duration,clipSeconds);
 if(!Number.isFinite(end)||end<.25)throw Error('接收工程与参考视频必须至少重合 0.25 秒。');
 const range=local?.range??[0,end],part=local?.part??'all';
 if(local&&!LOCAL_LANES.has(part))throw Error('配音保护模式只重新解算身体或双手。');
 if(!Array.isArray(range)||range.length!==2||!range.every(Number.isFinite)||
    range[0]<0||range[1]-range[0]<.25-1e-8||range[1]>end+1e-7)
  throw Error('配音保护模式只允许编辑现有角色时长内的重合区间。');
 return {parts:BODY_HANDS.slice(),range:range.slice(),part,preserveGaze:true};
}

export function verifyPerformanceCaptureCommands(commands){
 if(!Array.isArray(commands)||!commands.length||commands.some(c=>
  c.op!=='motion.key'||!BODY_HANDS.includes(c.lane)||c.replace===true))
  throw Error('捕捉建议尝试修改未授权的轨道或片段，未应用。');
 return commands;
}
