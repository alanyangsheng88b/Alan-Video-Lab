// Stable provenance for the detector worker and the private build step.
// World landmarks describe a learned, actor-relative prior, not surveyed position.
export const VISION_SOURCE=Object.freeze({
  engine:'@mediapipe/tasks-vision',version:'1.4.0',backend:'CPU WASM',time:'seconds / source presentation timestamps',
  screen:'unmirrored normalized x-right, y-down; relative z (smaller nearer); values can fall outside frame',
  world:'estimated monocular / pelvis-relative pose, hand-relative hand, nominal metres; no calibrated scale',
  confidence:'pose: mean torso visibility, hand score: handedness classification only, face: blendshape weights, not confidence',
  modelRevision:'float16/1'
});
export const VISION_ASSETS=Object.freeze({
  body:{file:'pose_landmarker_lite.task',family:'pose_landmarker',bytes:5777746,sha256:'59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'},
  hands:{file:'hand_landmarker.task',family:'hand_landmarker',bytes:7819105,sha256:'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'},
  face:{file:'face_landmarker.task',family:'face_landmarker',bytes:3758596,sha256:'64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'},
  wasm:{file:'vision_wasm_module_internal.wasm',bytes:14754828,sha256:'14066d89e6339d0a5957754adb33f95e2e8b68a1276183d77dc7125e360cf48f'}
});
export const VISION_PARTS=Object.freeze(['body','hands','face']);
export function selectedParts(parts=VISION_PARTS){
  if(!Array.isArray(parts)||!parts.length||parts.some(k=>!VISION_PARTS.includes(k)))
    throw Error('请选择身体、双手或面部检测。');
  return [...new Set(parts)];
}
export function verifyTimestamp(t,previous=-1){
  if(!Number.isFinite(t)||t<0||Math.round(t*1e6)<=Math.round(previous*1e6))
    throw Error('原视频帧时间戳未递增，请从新片段重新分析。');
  return t;
}
function point(p){
  return {x:p.x,y:p.y,z:p.z};
}
function bodySample(result){
  const screen=result?.landmarks?.[0];
  if(screen?.length!==33)return null;
  const landmarks=screen.map(p=>({...point(p),visibility:p.visibility??0}));
  const worldLandmarks=(result.worldLandmarks?.[0]??[]).map((p,i)=>({...point(p),visibility:p.visibility??landmarks[i].visibility}));
  const occluded=[];
  landmarks.forEach(({x,y,visibility},i)=>{if(visibility<.5||x<0||x>1||y<0||y>1)occluded.push(i)});
  const confidence=[11,12,23,24].reduce((v,i)=>v+landmarks[i].visibility,0)/4;
  return {landmarks,worldLandmarks,occluded,confidence};
}
export function normalizeVisionFrame(results,t,width,height){
  const pose=bodySample(results.body), h=results.hands, f=results.face;
  const hands=(h?.landmarks??[]).map((p,i)=>{
    const label=(h.handedness??h.handednesses)?.[i]?.[0];
    return {landmarks:p.map(point),worldLandmarks:(h.worldLandmarks?.[i]??[]).map(point),
      handedness:label?.categoryName??null,score:label?.score??0};
  });
  const face=f?.faceLandmarks?.[0]?.length?{
    landmarks:f.faceLandmarks[0].map(point),
    blendshapes:Object.fromEntries((f.faceBlendshapes?.[0]?.categories??[]).map(c=>[c.categoryName,c.score])),
    matrix:Array.from(f.facialTransformationMatrixes?.[0]?.data??[])
  }:null;
  return {t,width,height,pose,hands,face};
}
