// The private build opts in with already-baked, identified geometry. Never infer tiers from texture size.
const tierIds=['low','high','ultra'];
const labels={low:'Low · 轻量',high:'Medium · 实时',ultra:'特写候选（非 Ultra）'};
const hex=/^[a-f0-9]{64}$/;
const MAX_GLB=20*1024*1024; // also enforced by the existing presenter loader
const fail=message=>{throw Error(message)};
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function validateCharacterTiers(raw){
 if(!exact(raw,['version','default','rig','tiers'])||raw.version!==1||!tierIds.includes(raw.default)||!hex.test(raw.rig)||
    !Array.isArray(raw.tiers)||raw.tiers.length!==3)fail('角色精度清单无效');
 const dict=new Map();
 for(const row of raw.tiers){
  if(!exact(row,['id','sha256','geometry','triangles','bytes'])||!tierIds.includes(row.id)||dict.has(row.id)||
     !hex.test(row.sha256)||!hex.test(row.geometry)||!Number.isSafeInteger(row.triangles)||row.triangles<1||
     !Number.isSafeInteger(row.bytes)||row.bytes<28||row.bytes>MAX_GLB)fail('角色精度资源不合格');
  dict.set(row.id,Object.freeze({...row}));
 }
 const rows=tierIds.map(id=>dict.get(id));
 if(new Set(rows.map(r=>r.sha256)).size!==3||new Set(rows.map(r=>r.geometry)).size!==3||!rows.every((r,i)=>i===0||r.triangles>rows[i-1].triangles))
  fail('精度档必须有不同且递增的实际几何');
 return Object.freeze({version:1,default:raw.default,rig:raw.rig,tiers:Object.freeze(rows)});
}
const hexBytes=bytes=>[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
export function createCharacterTiers(raw,{base,request=globalThis.fetch,digest=v=>crypto.subtle.digest('SHA-256',v),load,preloaded=true,revision=()=>0,sdkAssets=false}={}){
 const m=validateCharacterTiers(raw);
 if(typeof request!=='function'||typeof load!=='function'||typeof revision!=='function')fail('角色精度装载器不可用');
 const origin=new URL(base);
 if(origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))fail('角色精度资源需要安全站点');
 const entries=new Map(m.tiers.map(r=>[r.id,r]));
 // The viewer retains its current actor until the new candidate is verified and installed.
 // Serial installation prevents a stale load from replacing the user's newer choice.
 // sampleWorkspace has already validated/installed m.default before exposing
 // its manifest. Standalone consumers may pass preloaded:false for a cold start.
 // Never alias an assumed default to unverified bytes. At most two successful
 // installations retain bytes (max 2 × 20 MiB); the GLTF objects stay caller-owned.
 let active=preloaded===true?m.default:null,busy=false;
 const verified=new Map();
 return {
  choices:m.tiers.map(r=>Object.freeze({id:r.id,label:labels[r.id]+' · '+r.triangles.toLocaleString('zh-CN')+' 三角面'})),
  current:()=>active,
  async select(id,{signal,isOpen=()=>true}={}){
   if(!entries.has(id))fail('无此角色精度档');
   if(busy)fail('正在切换角色，请稍候');
   if(signal?.aborted||!isOpen())fail('角色切换已取消');
   if(id===active)return active;
   // A dialog can be closed while a tier is downloading or while GLTFLoader
   // is decoding. Neither case may overwrite a subsequently imported actor.
   const before=revision(),controller=new AbortController();
   const cancel=()=>controller.abort();
   const canInstall=()=>!controller.signal.aborted&&!signal?.aborted&&isOpen()&&revision()===before;
   signal?.addEventListener('abort',cancel,{once:true});
   busy=true;
   const row=entries.get(id),timer=setTimeout(cancel,25000);
   try{
    let bytes=verified.get(id);
    if(!bytes){
     const url=new URL(sdkAssets?'/private/'+row.sha256+'.glb':'/sample/'+row.sha256+'/actor.glb',origin);
     const res=await request(url,{mode:'same-origin',redirect:'error',credentials:'same-origin',signal:controller.signal});
     if(!res.ok)fail('未能加载角色精度资源');
     const length=res.headers.get('content-length');
     if(length!==null&&Number(length)!==row.bytes)fail('角色资源大小不匹配');
     // Staged static files must be length-bounded even when encoded or chunked.
     if(!res.body?.getReader)fail('此浏览器无法校验角色资源流');
     const reader=res.body.getReader(),out=new Uint8Array(row.bytes);
     let offset=0;
     try{
      while(true){
       const {done,value}=await reader.read();if(done)break;
       if(!(value instanceof Uint8Array)||offset+value.length>row.bytes){await reader.cancel();fail('角色资源大小不匹配')}
       out.set(value,offset);offset+=value.length;
      }
     }finally{reader.releaseLock()}
     if(offset!==row.bytes)fail('角色资源大小不匹配');
     bytes=out.buffer;
     if(hexBytes(await digest(bytes))!==row.sha256)fail('角色资源指纹不匹配');
    }
    // Caller owns atomic import and rig checks; the loader sees only verified bytes.
    // A decoder may mutate or transfer its ArrayBuffer. Retain a private
    // copy and only update LRU order after the rig actually installs.
    if(!canInstall())fail('角色切换已取消或原模型已变化');
    // The importer checks canInstall again at its synchronous commit point,
    // not after an accepted install (which itself changes the revision).
    await load(bytes.slice(0),{id,expectedRig:m.rig,canInstall});
    verified.delete(id);
    verified.set(id,bytes);
    if(verified.size>2)verified.delete(verified.keys().next().value);
    active=id;return active;
   }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);busy=false}
  }
 };
}

// GPU memory is not reliably observable on the web. Use sustained measured
// frame intervals for interactive policy and never choose cinematic geometry automatically.
export function createCharacterTierPolicy({initial='high',downgradeMs=2200,recoverMs=6500}={}){
 if(!['low','high'].includes(initial)||![downgradeMs,recoverMs].every(x=>Number.isFinite(x)&&x>0))fail('自动角色精度策略无效');
 let current=initial,last=-Infinity,from=null,direction=null;
 return {
  current:()=>current,
  sample({at,fps,interactive=true,visible=true,manual=false,contextRecovered=false}={}){
   if(!Number.isFinite(at)||at<=last)return null;
   const gap=at-last;last=at;
   if(!interactive||!visible||manual){from=null;direction=null;return null}
   if(contextRecovered){from=null;direction=null;if(current==='high'){current='low';return current}return null}
   const next=Number.isFinite(fps)&&fps>0?(current==='high'&&fps<25?'low':current==='low'&&fps>51?'high':null):null;
   if(!next){from=null;direction=null;return null}
   if(next!==direction||gap>1200){direction=next;from=at;return null}
   if(at-from<(next==='low'?downgradeMs:recoverMs))return null;
   current=next;from=null;direction=null;return current;
  }
 };
}
