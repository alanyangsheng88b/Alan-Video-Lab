// Browser-safe, side effect free. Readiness is an observation, never authorization to execute.
export const COMPUTE_MODES=Object.freeze(['browser','local','cloud']);
export const COMPUTE_TASKS=Object.freeze(['manual-edit','browser-render','media-smoke','motion-render','scene-render','cad-export','voice-render','image-reconstruct']);
export const CAPABILITY_SCHEMA='alan.compute.capabilities.v1';
export const CAPABILITY_MAX_AGE_MS=5*60_000;
const BROWSER_ONLY=['manual-edit','browser-render'];
const remoteTasks=COMPUTE_TASKS.filter(task=>!BROWSER_ONLY.includes(task));
const reasons=['ready','dependency_missing','tool_check_failed','unimplemented','provider_unavailable'];
const toolNames=['ffmpeg','ffprobe','blender'];
const item=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

export function normalizeCapabilityReceipt(raw,{now=Date.now()}={}) {
 if(!item(raw)||raw.schema!==CAPABILITY_SCHEMA||!['local','cloud'].includes(raw.provider)||
    !['darwin','linux'].includes(raw.platform)||!['arm64','x64'].includes(raw.arch)||
    !Number.isSafeInteger(now)||!Number.isSafeInteger(raw.capturedAt)||
    raw.capturedAt<now-CAPABILITY_MAX_AGE_MS||raw.capturedAt>now+15_000||
    !Array.isArray(raw.operations)||raw.operations.length>remoteTasks.length||!item(raw.tools))return null;
 const seen=new Set();
 const operations=[];
 for(const value of raw.operations){
  if(!item(value)||!remoteTasks.includes(value.task)||seen.has(value.task)||typeof value.available!=='boolean'||
     !reasons.includes(value.reason)||(value.available!==(value.reason==='ready')))return null;
  operations.push({task:value.task,available:value.available,reason:value.reason});
  seen.add(value.task);
 }
 const tools={};
 for(const key of toolNames){
  const value=raw.tools[key]??null;
  if(value!==null&&(typeof value!=='string'||!/^\d[0-9a-z.-]{0,29}$/i.test(value)))return null;
  tools[key]=value;
 }
 const cost=raw.provider==='local'?(raw.cost==='local'?'local':'unknown'):(raw.cost==='zero'?'zero':'unknown');
 return {schema:CAPABILITY_SCHEMA,provider:raw.provider,cost,capturedAt:raw.capturedAt,platform:raw.platform,arch:raw.arch,operations,tools};
}

export function parseCapabilityJSON(text,options) {
 if(typeof text!=='string'||text.length>8192)return null;
 try{return normalizeCapabilityReceipt(JSON.parse(text),options)}catch{return null}
}

/** @param {{mode?:string,task?:string,local?:unknown,cloud?:unknown,allowCloud?:boolean,privateInput?:boolean,allowPrivateUpload?:boolean,now?:number}} [request] */
export function routeCompute({mode='local',task,local,cloud,allowCloud=false,privateInput=true,allowPrivateUpload=false,now=Date.now()}={}) {
 const answer=(status,reason)=>({mode,task,status,reason});
 if(!COMPUTE_MODES.includes(mode)||!COMPUTE_TASKS.includes(task))return answer('unavailable','unsupported');
 if(BROWSER_ONLY.includes(task))return mode==='browser'?answer('ready','browser_only'):answer('unavailable','browser_only');
 if(mode==='browser')return answer('unavailable','unsupported');
 if(mode==='cloud'){
  if(allowCloud!==true)return answer('needs-consent','cloud_consent_required');
  if(privateInput!==false&&allowPrivateUpload!==true)return answer('needs-consent','upload_consent_required');
 }
 const current=normalizeCapabilityReceipt(mode==='local'?local:cloud,{now});
 if(current?.provider!==mode)return answer('unavailable','missing_receipt');
 if(mode==='cloud'&&current.cost!=='zero')return answer('unavailable','cloud_cost_unverified');
 const op=current.operations.find(o=>o.task===task);
 if(op?.available===true)return answer('ready','ready');
 // Missing task evidence is not an observation that a capability is unimplemented.
 // Keep the same fail-closed status and consent gates as the receipt view.
 return answer('unavailable',op?.reason??'unreported');
}
