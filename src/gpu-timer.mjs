// Asynchronous WebGL2 elapsed timer. Never block on an unfinished query.
export function makeGPUTimer(gl){
 let ext=null,active=null,pending=[],ms=null,samples=0,disjoints=0,status='unsupported';
 const reset=(lost=false)=>{if(!lost&&!gl.isContextLost()){if(active){try{gl.endQuery(ext.TIME_ELAPSED_EXT)}catch{}gl.deleteQuery(active)}for(const q of pending)gl.deleteQuery(q)}active=null;pending=[];ms=null;samples=0;ext=null;status=lost?'context-lost':'unsupported';if(!lost){try{ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(ext)status='waiting'}catch{}}};
 reset();
 function poll(){if(!ext||gl.isContextLost())return;if(gl.getParameter(ext.GPU_DISJOINT_EXT)){for(const q of pending)gl.deleteQuery(q);pending=[];ms=null;samples=0;disjoints++;status='disjoint';return}while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){const q=pending.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);gl.deleteQuery(q);if(Number.isFinite(ns)&&ns>=0){ms=ns/1e6;samples++;status='measured'}}}
 function begin(){if(!ext||active||gl.isContextLost())return;try{poll();if(status==='disjoint'&&gl.getParameter(ext.GPU_DISJOINT_EXT))return;if(pending.length>=4)return;if(gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return;const q=gl.createQuery();if(!q)return;gl.beginQuery(ext.TIME_ELAPSED_EXT,q);active=q}catch{status='unavailable';ms=null}}
 function end(){if(!active)return;const q=active;active=null;if(gl.isContextLost())return;try{gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(q)}catch{gl.deleteQuery(q);status='unavailable';ms=null}}
 return {begin,end,reset,dispose(){reset(gl.isContextLost());ext=null;status='disposed'},get stats(){try{poll()}catch{status='unavailable';ms=null}return {gpuTimerStatus:status,gpuFrameMs:ms,gpuSamples:samples,gpuDisjoints:disjoints,gpuPending:pending.length}}};
}
