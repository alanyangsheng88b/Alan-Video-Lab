import {validateCharacterTiers} from './character-tiers.mjs';
// Only an explicitly staged index opts in. No private URLs or media in a normal build.
const filenames={project:'project.json',actor:'actor.glb',voice:'voice.wav',music:'music.wav'};
const limits={project:4<<20,actor:20<<20,voice:8<<20,music:12<<20};
const parts=Object.keys(filenames);
const reviewParts={comparison:{name:'comparison.glb',limit:20<<20},reference:{name:'reference.png',limit:4<<20}};
const v11Tiered=actor=>actor==='V11'||actor==='V113';
export const reviewActorLabel=actor=>actor==='V113'?'V11.3':actor;
const invalid=()=>{throw Error('示例清单无效')};
function validAsset(f,limit){
 return !!(f&&Object.keys(f).length===2&&Number.isInteger(f.bytes)&&f.bytes>0&&f.bytes<=limit&&
     typeof f.sha256==='string'&&/^[a-f0-9]{64}$/.test(f.sha256));
}
export function verifyManifest(m){
 if(m?.version!==1||!/^V[1-9]\d{0,2}$/.test(m.actor)||!m.files||Object.keys(m.files).length!==parts.length)invalid();
 for(const k of parts)if(!validAsset(m.files[k],limits[k]))invalid();
 if(m.review!==undefined&&(!(m.actor==='V10'||v11Tiered(m.actor))||!m.review||Object.keys(m.review).length!==2||
   !Object.entries(reviewParts).every(([k,{limit}])=>validAsset(m.review[k],limit))||
   m.review.comparison.sha256===m.files.actor.sha256))invalid();
 if(v11Tiered(m.actor)){
  if(!m.review||!m.geometryTiers)invalid();
  const tiers=validateCharacterTiers(m.geometryTiers),row=tiers.tiers.find(r=>r.id===tiers.default);
  if(row.sha256!==m.files.actor.sha256||row.bytes!==m.files.actor.bytes)invalid();
 }else if(m.geometryTiers!==undefined)invalid();
 return m;
}
export const sampleReviewAssets=(m,useSdk=false)=>m?.review?Object.freeze({
 ...Object.fromEntries(Object.entries(reviewParts).map(([k,{name}])=>[k+'Url','/sample/'+m.review[k].sha256+'/'+name])),
 ...(useSdk?{comparisonUrl:'/private/'+m.review.comparison.sha256+'.glb'}:{}),
 ...(m.actor==='V113'?{comparisonVersion:'V11.2'}:m.actor==='V11'?{comparisonVersion:'V10'}:{})
}):null;
export const slotFor=m=>m?'sample-v1:'+parts.map(k=>m.files[k].sha256).join(':'):'current';
export function priorCharacterSlot(m){
 if(m.actor!=='V113')return null;
 return slotFor({...m,files:{...m.files,actor:m.review.comparison}});
}
export function sampleDocument(doc,tracks,saved){
 // An intentionally emptied project stays empty. Never recreate deleted clips.
 if(saved)return {...saved,assets:[...(saved.assets??[]),...tracks.filter(a=>saved.bundledKeys?.includes(a.key))]};
 const audio=tracks.map(({key,file},i)=>({id:key,asset:key,name:file.name,track:5+i,kind:'audio',
  gain:1,start:0,offset:0,duration:doc.duration}));
 return {...doc,clips:[...structuredClone(doc.clips),...audio],assets:tracks};
}
async function readAsset(manifest,part,signal,useSdk=false){
 const expected=manifest.files[part];
 const url=new URL(useSdk&&part==='actor'?'/private/'+expected.sha256+'.glb':'/sample/'+expected.sha256+'/'+filenames[part],location.href);
 const response=await fetch(url,{signal,mode:'same-origin',redirect:'error',credentials:'same-origin'});
 if(!response.ok)throw Error('示例素材暂不可用：'+filenames[part]);
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength!==expected.bytes)throw Error('示例素材大小不匹配：'+filenames[part]);
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if([...hash].map(v=>v.toString(16).padStart(2,'0')).join('')!==expected.sha256)
  throw Error('示例素材校验未通过：'+filenames[part]);
 return bytes;
}
const file=(b,name,type)=>new File([b],name,{type});
function progress(){
 const overlay=document.createElement('div');overlay.className='sample-boot';
 const card=document.createElement('div'),title=document.createElement('strong'),info=document.createElement('p');
 title.textContent='正在打开工作室';info.textContent='正在读取本机工程…';
 card.setAttribute('role','status');card.append(title,info);overlay.append(card);document.body.append(overlay);
 return {overlay,card,title,info};
}
function deadline(promise,ms){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('等候超时，请重试')),ms)})])
  .finally(()=>clearTimeout(timer));
}
export function sampleMode(query,actorOnly){
 const mode=new URLSearchParams(query).get('workspace');
 if(mode==='local')return 'local';
 if(mode==='actor'||new URLSearchParams(query).get('studio')==='home')return 'actor';
 return actorOnly&&mode!=='example'?'actor':'example';
}
export function sampleWorkspace({read,write,loadActor,homeWhenUnspecified=false}){
 const marker=document.querySelector('meta[name="alan-private-sample"]');
 if(!marker)return {enabled:false,loadProject:read,saveProject:write};
 const query=new URLSearchParams(location.search);
 const mode=homeWhenUnspecified&&!query.has('studio')&&!query.has('workspace')?'actor':sampleMode(query,marker.hasAttribute('data-actor-only'));
 const local=mode==='local',example=mode==='example',sdkAssets=marker.hasAttribute('data-sdk-assets');
 let slot='current',priorSlot=null,doc,tracks,ready=false,readOnly=false,review=null,geometryTiers=null;
 const loadProject=async()=>{
  let saved=await read(slot);
  // Clone, not migrate in place: V11.2 can still reopen its untouched project.
  if(saved==null&&priorSlot)saved=await read(priorSlot);
  return example?sampleDocument(doc,tracks,saved):saved;
 };
 async function saveProject(project,key,guard){
  if(!ready||readOnly)throw Error('未能读取本机存档，已暂停写入以保护原工程');
  if(!example)return write(project,key,guard);
  // Keep unmodified packaged WAVs out of each IndexedDB transaction.
  const bundledKeys=[],assets=[];
  for(const row of project.assets){
   if(tracks.some(a=>a.key===row.key))bundledKeys.push(row.key);
   else assets.push(row);
  }
  return write({...project,assets,bundledKeys},slot);
 }
 async function start({app,load,say,flush,firstFrame}){
  app.inert=true;app.dataset.sampleState='opening';
  const {overlay,card,title,info}=progress(),controller=new AbortController();
  const target=new URL(location.href);
  if(homeWhenUnspecified&&(!target.searchParams.has('studio')||target.searchParams.get('studio')==='home'))target.searchParams.set('studio','editor');
  if(mode==='actor'||local)target.searchParams.set('workspace','example');
  else if(marker.hasAttribute('data-actor-only'))target.searchParams.delete('workspace');
  else target.searchParams.set('workspace','local');
  const go=()=>location.assign(target.href);
  const button=document.createElement('button');button.id='sampleSwitch';button.type='button';
  button.textContent=example?'原工程':'看示例';button.title=example?'打开原来的本机工程':'打开独立示例工程';
  button.setAttribute('aria-label',button.title);
  button.onclick=async()=>{try{button.disabled=true;await flush();go()}catch(e){button.disabled=false;say('切换失败：'+e.message)}};
  document.getElementById('open').after(button);
  try{
   if(!local){
    const manifest=verifyManifest(JSON.parse(atob(marker.content)));
    if(example){slot=slotFor(manifest);priorSlot=priorCharacterSlot(manifest)}
    title.textContent='正在打开 '+reviewActorLabel(manifest.actor)+' 讲解示例';
    info.textContent='加载角色、场景、旁白和配乐…';
    let actor;
    if(example){
     const [json,bytes,voice,music]=await deadline(Promise.all(parts.map(k=>readAsset(manifest,k,controller.signal,sdkAssets))),45000);
     actor=bytes;doc=JSON.parse(new TextDecoder().decode(json));
     tracks=[{key:'sample-voice',file:file(voice,'普通话旁白.wav','audio/wav')},{key:'sample-music',file:file(music,'背景音乐.wav','audio/wav')}];
    }else{
     title.textContent='正在载入 '+reviewActorLabel(manifest.actor)+' 角色';
     info.textContent='原时间轴保持不变；这一步只载入角色。';
     actor=await deadline(readAsset(manifest,'actor',controller.signal,sdkAssets),45000);
    }
    const caps=await deadline(loadActor(file(actor,'actor.glb','model/gltf-binary'),{qualify:c=>!controller.signal.aborted&&
     (manifest.actor!=='V113'||c.reconstructedV113&&c.arkitCount===52)}),30000);
    if(caps.visemeCount!==6||!caps.blink||(manifest.actor==='V10'&&!caps.reconstructedV10)||(v11Tiered(manifest.actor)&&!caps.reconstructedV11)||
       (manifest.actor==='V113'&&!caps.reconstructedV113)||
       doc?.clips.some(c=>c.ir?.presenter?.face?.arkitTrack?.channels.some(k=>!caps.arkitChannels.includes(k))))
     throw Error('示例角色与口型或表情轨不匹配');
    review=sampleReviewAssets(manifest,sdkAssets);
    geometryTiers=manifest.geometryTiers??null;
    app.dataset.sampleModel=reviewActorLabel(manifest.actor);app.dataset.actorSource='verified';
   }
   let project;
   try{project=await deadline(loadProject(),10000)}
   catch(error){
    if(!example)throw error;
    readOnly=true;project=sampleDocument(doc,tracks,null);
   }
   if(project)load(project);
   if(example){
    info.textContent='准备首帧…';
    await deadline(firstFrame(),40000);
   }
   ready=true;app.inert=false;overlay.remove();app.dataset.sampleState=example?'ready':'local';
   if(local)app.dataset.actorSource='public';
   if(readOnly)say('本机存档不可用，当前示例仅供临时编辑，不会覆盖原工程');
   else if(example)say('示例独立保存 · 点播放听讲解');
  }catch(e){
   controller.abort();app.dataset.sampleState='failed';
   title.textContent='工程未打开';info.textContent=e.message+'。原存档未更改。';
   const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>location.reload();
   if(!local){
    button.textContent='用公开角色打开原工程';
    button.onclick=()=>{const fallback=new URL(location.href);fallback.searchParams.set('workspace','local');location.assign(fallback.href)};
    card.append(retry,button);
   }else card.append(retry);
  }
 }
 return {enabled:true,example,start,loadProject,saveProject,reviewAssets:()=>ready?review:null,characterTiers:()=>ready?geometryTiers:null,sdkAssets};
}
// Start both real audio elements in the click turn, not on a later animation frame.
export function playFromGesture({clips,assets,muted,time,playing,onBlocked}){
 for(const [key,a] of assets){
  if(a.kind!=='audio')continue;
  const c=clips.find(c=>c.asset===key&&c.start<=time&&time<c.start+c.duration&&!muted.has(c.track));
  if(!playing||!c){a.el.pause();continue}
  a.el.muted=false;a.el.volume=c.gain??1;a.el.currentTime=time-c.start+c.offset;
  a.el.play().catch(error=>{if(error.name!=='AbortError')onBlocked()});
 }
}
export function audioClock(time,dt,clips,assets,muted){
 // Follow the actual stem over a slow software-rendered frame, not a clamped delta.
 const c=clips.find(c=>c.kind==='audio'&&c.start<=time&&time<c.start+c.duration&&!muted.has(c.track));
 const el=c&&assets.get(c.asset)?.el;
 return el&&!el.paused&&!el.seeking&&el.readyState>=2?Math.max(time,c.start+el.currentTime-c.offset):time+dt;
}
