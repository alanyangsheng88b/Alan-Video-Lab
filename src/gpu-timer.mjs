// Asynchronous WebGL2 elapsed timer. Never block on an unfinished query.
export function makeGPUTimer(gl){
 let ext=null,active=null,pending=[],ms=null,samples=0,disjoints=0,status='unsupported',disjointSeen=false,invalidActive=false,disposed=false;
 const safeDelete=q=>{try{gl.deleteQuery(q)}catch{}};
 function release(lost){
  if(!lost&&!gl.isContextLost()){
   if(active){try{gl.endQuery(ext.TIME_ELAPSED_EXT)}catch{}safeDelete(active)}
   for(const q of pending)safeDelete(q);
  }
  active=null;pending=[];ms=null;samples=0;ext=null;invalidActive=false;disjointSeen=false;
 }
 function reset(lost=false){
  if(disposed)return;
  lost=lost||gl.isContextLost();release(lost);status=lost?'context-lost':'unsupported';
  if(!lost){try{ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(ext)status='waiting'}catch{}}
 }
 function unavailable(){ms=null;status='unavailable'}
 function poll(){
  if(disposed)return;
  if(gl.isContextLost()){if(status!=='context-lost')reset(true);return}
  if(!ext)return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
   if(!disjointSeen){disjoints++;disjointSeen=true}
   for(const q of pending)safeDelete(q);
   pending=[];invalidActive=!!active;ms=null;samples=0;status='disjoint';return;
  }
  if(disjointSeen){disjointSeen=false;status='waiting'}
  while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
   const q=pending.shift();let ns;
   try{ns=gl.getQueryParameter(q,gl.QUERY_RESULT)}finally{safeDelete(q)}
   if(Number.isFinite(ns)&&ns>=0){ms=ns/1e6;samples++;status='measured'}
  }
 }
 function begin(){
  if(disposed||!ext||active||gl.isContextLost())return;
  let q=null;
  try{
   poll();if(disjointSeen||pending.length>=4||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return;
   q=gl.createQuery();if(!q)return;
   gl.beginQuery(ext.TIME_ELAPSED_EXT,q);active=q;invalidActive=false;
  }catch{
   if(q&&!gl.isContextLost()){
    try{if(gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)===q)gl.endQuery(ext.TIME_ELAPSED_EXT)}catch{}
    safeDelete(q);
   }
   unavailable();
  }
 }
 function end(){
  if(!active)return;
  const q=active;active=null;
  if(gl.isContextLost()){reset(true);return}
  try{gl.endQuery(ext.TIME_ELAPSED_EXT);if(invalidActive)safeDelete(q);else pending.push(q)}
  catch{safeDelete(q);unavailable()}finally{invalidActive=false}
 }
 reset();
 return {begin,end,reset,dispose(){if(disposed)return;release(gl.isContextLost());disposed=true;status='disposed'},get stats(){try{poll()}catch{unavailable()}return {gpuTimerStatus:status,gpuFrameMs:ms,gpuSamples:samples,gpuDisjoints:disjoints,gpuPending:pending.length}}};
}

// An audition may share the GPU with other tabs, the timeline and exports.
// Submit at most one batch (hero + card) per context. Never block the JS thread:
// a later rAF retries the latest intent, not a backlog of obsolete poses.
export function createPreviewFence(gl){
 let fence=null,disposed=false;
 function reset(){
  if(fence&&!gl.isContextLost())gl.deleteSync(fence);
  fence=null;
 }
 function ready(){
  if(disposed||gl.isContextLost())return false;
  if(!fence)return true;
  if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return false;
  reset();return true;
 }
 function submit(){
  if(disposed||fence||gl.isContextLost())return;
  fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(fence)gl.flush();
 }
 return {ready,submit,reset,dispose(){reset();disposed=true}};
}
