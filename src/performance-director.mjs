import {sampleTake} from './motion-controller.mjs';
import {canonicalVoice, VOICE_RATE} from './production-pcm.mjs';
import {withWordTimings} from './face-timing.mjs';
import {validateScene} from './scene-ir.mjs';
const finite=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
const hash=/^[a-f0-9]{64}$/;
export function readAlignment(raw){
 if(!raw||Array.isArray(raw)||raw.schema!==1||raw.provider!=='qwen3-forced-aligner-mlx'||
  raw.unit!=='character-word'||!hash.test(raw.audioSha256)||!finite(raw.duration,.01,60)||
  !Array.isArray(raw.items)||!raw.items.length||raw.items.length>300)throw Error('请选择 Qwen 字／词对齐收据，音素不支持');
 let end=-1;
 const rows=raw.items.map(({text,start,end:last}={})=>{
  if(typeof text!=='string'||!text.trim()||text.length>180||!finite(start,0,raw.duration)||
   !finite(last,0,raw.duration)||start<end||last<=start)throw Error('词时戳必须有序、不重叠，且在录音内');
  end=last;return {text,start,end:last};
 });
 return {duration:raw.duration,sha:raw.audioSha256,rows};
}
export async function inspectPerformanceAudio(file,raw){
 const cue=readAlignment(raw);
 if(!file||file.size<46||file.size>2880044)throw Error('选中的旁白不是可核验的本机 PCM 文件');
 const b=await file.arrayBuffer();
 const pcm=canonicalVoice(b,(file.size-44)/2);
 if(Math.abs(pcm.length/VOICE_RATE-cue.duration)>1/VOICE_RATE)throw Error('对齐与当前旁白时长不一致');
 const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hex!==cue.sha)throw Error('对齐收据不属于当前旁白，未改动工程');
 return cue;
}
function fallbackText(text){
 // Chosen pronunciations for visually approximating acronym mouth poses,
 // never used to rewrite or generate audio. Raw token provenance stays intact.
 const spell={RC:'阿 尔 西',PWM:'皮 达 布 留 艾 姆',MOSFET:'莫 斯 费 特'};
 return spell[text.trim().toUpperCase()]??text;
}
export function stagePerformance({actor,audio,cue,settings}){
 const {mouth,strength,gain,side,word}=settings;
 if(!actor?.ir?.presenter||actor.track!==7||audio?.kind!=='audio'||audio.track!==5||!cue?.rows||
  !finite(strength,0,1)||!finite(gain,0,1)||!['none','Left','Right'].includes(side))throw Error('角色、旁白或控制参数有误');
 const overlapLeft=Math.max(actor.start,audio.start);
 const overlapRight=Math.min(actor.start+actor.duration,audio.start+audio.duration);
 if(!Number.isFinite(overlapLeft)||!Number.isFinite(overlapRight)||overlapRight<=overlapLeft)throw Error('当前角色与旁白不重叠');
 if(!mouth&&side==='none')return {ir:actor.ir,gain};
 // A receipt's time coordinate is the actual audio asset, excluding timeline offset.
 const shift=audio.start-(audio.offset??0)-actor.start,left=overlapLeft-actor.start,right=overlapRight-actor.start;
 const shiftRow=x=>({text:fallbackText(x.text),start:x.start+shift,end:x.end+shift});
 const rows=cue.rows.map(shiftRow).filter(x=>x.start>=left&&x.end<=right);
 if(!rows.length)throw Error('当前可见角色片段没有完整对齐词');
 const window={...actor,start:overlapLeft,duration:overlapRight-overlapLeft,offset:(actor.offset??0)+left};
 const words=rows.map(x=>({text:x.text,start:Math.max(0,x.start-left),end:x.end-left}));
 const ir=mouth?withWordTimings(window,words,{strength,separateMouth:true}):structuredClone(actor.ir);
 if(side!=='none'){
  const model=ir.presenter;
  const row=cue.rows[word], x=row&&shiftRow(row);
  if(!x||x.start<left||x.end>right)throw Error('强调词必须完整位于当前角色片段');
  const takes=model.take;
  if(!takes?.length||takes.some(k=>!['idle','explain','show'].includes(k.mode))||
    !['explain','show'].includes(sampleTake(takes,(x.start+x.end)/2+(actor.offset??0)).mode)||
    model.handTracks?.[side]||model.handPose?.[side]||model.targets?.[side+'Hand']||
    model.grasps?.some(g=>g.side===side)||model.boneTracks?.some(k=>/(arm|hand|finger|thumb)/i.test(k.bone)&&!k.bone.includes(side==='Left'?'Right':'Left')))throw Error('此侧已有手部或移动编排，未覆盖原动作');
  const offset=actor.offset??0;
  const start=Math.max(left,x.start-.16)+offset,end=Math.min(right,x.end+.22)+offset;
  const beat={start,peak:(x.start+x.end)/2+offset,end,strength:.72};
  const previous=model.performanceBeats?.[side]??[];
  const adjacent=previous.filter(e=>e.end<=start||e.start>=end);
  model.performanceBeats={...model.performanceBeats,[side]:[...adjacent,beat].sort((a,b)=>a.start-b.start)};
 }
 return {ir:validateScene(ir),gain};
}
