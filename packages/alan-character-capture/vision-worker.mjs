// Dedicated module worker. Staged unchanged beside the pinned runtime. No frame ever
// leaves this worker; block telemetry and every fetch except the named local binaries.
import {VISION_ASSETS,VISION_SOURCE,normalizeVisionFrame,selectedParts,verifyTimestamp} from './pose.mjs';
const nativeFetch=self.fetch.bind(self);
const endpoints=new Set(Object.values(VISION_ASSETS).map(a=>new URL(a.file,self.location.href).href));
const wasmURL=new URL(VISION_ASSETS.wasm.file,self.location.href).href;
let wasm=null;
self.fetch=async (input,init={})=>{
  const req=new Request(input,init);
  if(req.method!=='GET'||!endpoints.has(req.url)||req.body)throw Error('Capture is local only.');
  if(req.url===wasmURL&&wasm)return new Response(wasm,{headers:{'Content-Type':'application/wasm'}});
  return nativeFetch(req.url,{method:'GET',credentials:'same-origin',mode:'same-origin',redirect:'error'});
};
let previous=-1, ready=false,detectors=[];
const labels={body:'身体',hands:'双手',face:'面部',wasm:'本地推理引擎'};
function notify(stage,part,loaded,total,message){
  self.postMessage({type:'progress',value:{stage,part,loaded,total,message,label:message}});
}
async function verifiedBytes(part){
  const {file,sha256,bytes}=VISION_ASSETS[part];
  notify('loading',part,0,bytes,'载入'+labels[part]+'…');
  const res=await fetch(new URL(file,self.location.href));
  if(!res.ok)throw Error(labels[part]+'资源加载失败：HTTP '+res.status);
  let buf;
  if(res.body){
    const reader=res.body.getReader();
    buf=new Uint8Array(bytes);
    let count=0,next=262144;
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        if(count+value.length>bytes)throw Error('检测资源超过预期大小。');
        buf.set(value,count);
        count+=value.length;
        if(count>=next){notify('loading',part,count,bytes,'载入'+labels[part]+' · '+Math.round(count/bytes*100)+'%');next=count+262144;}
      }
    }finally{reader.releaseLock()}
    if(count!==bytes)throw Error(labels[part]+'资源不完整。');
  }else buf=new Uint8Array(await res.arrayBuffer());
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==sha256)throw Error(labels[part]+'资源校验失败，请刷新。');
  notify('verified',part,bytes,bytes,labels[part]+'已校验');
  return buf;
}
async function init({parts,threshold,segmentation=false}){
  if(ready||detectors.length)throw Error('Already initialized');
  if(typeof OffscreenCanvas==='undefined')throw Error('浏览器不支持后台画布，请使用新版本浏览器。');
  const {PoseLandmarker,HandLandmarker,FaceLandmarker,FilesetResolver}=await import('./vision_bundle.mjs');
  const {default: factory}=await import('./vision_wasm_module_internal.js');
  const files=await FilesetResolver.forVisionTasks(new URL('.',self.location.href).href.slice(0,-1),true);
  const classes={body:PoseLandmarker,hands:HandLandmarker,face:FaceLandmarker};
  const options={
    body:{numPoses:1,outputSegmentationMasks:segmentation===true,minPoseDetectionConfidence:threshold,minPosePresenceConfidence:threshold},
    hands:{numHands:2,minHandDetectionConfidence:threshold,minHandPresenceConfidence:threshold},
    face:{numFaces:1,minFaceDetectionConfidence:threshold,minFacePresenceConfidence:threshold,
      outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true}
  };
  const start=performance.now();
  wasm=await verifiedBytes('wasm');
  for(const part of selectedParts(parts)){
    const modelAssetBuffer=await verifiedBytes(part);
    notify('initializing',part,0,1,'启动'+labels[part]+'检测…');
    // Tasks consumes and clears this Emscripten factory once; module imports are cached.
    self.ModuleFactory=factory;
    const task=await classes[part].createFromOptions(files,{
      baseOptions:{modelAssetBuffer,delegate:'CPU'}, runningMode:'VIDEO',minTrackingConfidence:.5,
      ...options[part]
    });
    detectors.push([part,task]);
    notify('ready',part,1,1,labels[part]+'检测已就绪');
  }
  wasm=null;
  ready=true;
  return {...VISION_SOURCE,parts,threshold,ms:performance.now()-start,
    assets:['wasm',...parts].map(k=>VISION_ASSETS[k])};
}
function detect({image,t,faceOnly}){
  if(!ready)throw Error('请先加载检测模型。');
  const start=performance.now();
  const frame={};
  previous=verifyTimestamp(t,previous);
  const stamp=Math.round(t*1e6)/1e3;
  for(const [part,landmarker] of detectors){
    if(faceOnly&&part!=='face')continue;
    frame[part]=landmarker.detectForVideo(image,stamp);
  }
  // Still-image reconstruction only: copy a single byte per pixel before
  // releasing MediaPipe-owned buffers. Ordinary video capture has no mask.
  const masks=frame.body?.segmentationMasks??[];
  try {
    const result={...normalizeVisionFrame(frame,t,image.width,image.height),inferenceMs:performance.now()-start};
    const mask=masks[0];
    if(mask){
      const data=Uint8Array.from(mask.getAsFloat32Array(),p=>Math.round(Math.min(1,Math.max(0,p))*255));
      result.segmentation={width:mask.width,height:mask.height,data};
    }
    return result;
  } finally {for(const mask of masks) mask.close()}
}
self.onmessage=async({data})=>{
  try{
    const value=data.type==='init'?await init(data):detect(data);
    self.postMessage({type:'result',value},value.segmentation?[value.segmentation.data.buffer]:[]);
  }catch(error){
    self.postMessage({type:'error',message:String(error?.message??error).slice(0,400)});
  }finally{data.image?.close()}
};
