import {openVideo,sampleVideo} from '../packages/alan-character-capture/video.mjs';
import {createVision} from '../packages/alan-character-capture/vision.mjs';

export const REFERENCE_FPS=8;
export const REFERENCE_LIMIT=5;
const maxFrames=REFERENCE_FPS*REFERENCE_LIMIT;

export function referenceWindow(source,current){
 const {duration,videoStart}=source;
 if(![duration,videoStart,current].every(Number.isFinite)||duration<=0)
  throw Error('无效的本地视频时间。');
 const start=Math.max(0,videoStart,current),end=Math.min(duration,start+REFERENCE_LIMIT);
 if(end-start<.25)throw Error('当前位置离片尾太近，请往前移动至少 0.25 秒。');
 return {start,end};
}

/** Reduce each real detector output to transient counts. No landmark, motion
 * curve, or face coefficient is returned. Hand sides come from the detector,
 * not a guarantee of anatomical alignment or left/right identity. */
export function referenceSignals(frame){
 const sides=(frame?.hands??[]).filter(h=>h?.landmarks?.length===21)
  .map(h=>typeof h.handedness==='string'?h.handedness.toLowerCase():'');
 const count=side=>sides.filter(x=>x===side).length;
 return {
  body:frame?.pose?.landmarks?.length===33,
  leftHand:count('left')===1,
  rightHand:count('right')===1,
  face:frame?.face?.landmarks?.length===478,
  uncertainHand:sides.some(x=>!['left','right'].includes(x))||count('left')>1||count('right')>1
 };
}

export function referenceObservations({start,end}){
 const pts=[],counts={body:0,leftHand:0,rightHand:0,face:0,uncertainHand:0};
 return {
  add(frame,t){
   if(!Number.isFinite(t)||t<start-1e-7||t>end+1e-7||pts.length&&t<=pts.at(-1)||pts.length>=maxFrames)
    throw Error('参考视频的帧时间不在当前分析窗口内。');
   if(frame?.t!==t)throw Error('检测时间与真实解码时间不一致。');
   pts.push(t);
   for(const [name,seen] of Object.entries(referenceSignals(frame)))if(seen)counts[name]++;
  },
  report(){
   if(!pts.length)throw Error('此范围内没有可核验的视频帧，请先向前定位或更换参考视频。');
   return {start,end,fps:REFERENCE_FPS,pts:pts.slice(),counts:{...counts},timing:'source-pts'};
  }
 };
}

/** Independent local decoder avoids advancing or muting the visible reference
 * player. Everything below is deliberately separate from the native editor. */
export async function observeReferenceVideo(file,range,{signal,onStatus=()=>{}}={}){
 if(!Number.isFinite(range?.start)||!Number.isFinite(range?.end)||range.start<0||
  range.end-range.start<.25-1e-7||range.end-range.start>REFERENCE_LIMIT+1e-7)
  throw Error('参考检测只支持 0.25–5 秒的连续片段。');
 signal?.throwIfAborted();
 let source,engine;
 const tally=referenceObservations(range);
 try{
  onStatus({stage:'decode',message:'准备本地视频检测…'});
  source=await openVideo(file,{signal});
  onStatus({stage:'engine',message:'校验并加载本地检测模型…'});
  engine=await createVision({parts:['body','hands','face'],signal,onProgress:stage=>
   onStatus({stage:'engine',message:stage.message||'校验并加载本地检测模型…'})});
  let done=0;
  for await(const sample of sampleVideo(source,{...range,fps:REFERENCE_FPS,maxWidth:480,signal})){
   signal?.throwIfAborted();
   tally.add(await engine.detect(sample.image,sample.time),sample.time);
   onStatus({stage:'frames',message:'已检测 '+(++done)+' 帧 · 来源 '+sample.time.toFixed(3)+' 秒'});
   if(done===maxFrames)break;
  }
  signal?.throwIfAborted();
  return tally.report();
 }finally{engine?.close();source?.dispose();}
}

