import {pinyin} from 'pinyin-pro';
export const VISEMES=['sil','aa','ee','oh','ou','mbp','fv'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),round=x=>Math.round(x*10000)/10000;
export function syllableVisemes(syllable){
 const s=syllable.toLowerCase().replace(/[1-5]/g,'').replace(/ü/g,'v');if(!/^[a-z]+$/.test(s))return ['sil'];
 const initial=s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/u)?.[0]??'',final=s.slice(initial.length);const prefix=/^[bpm]$/.test(initial)?['mbp']:/^f$/.test(initial)?['fv']:[];
 const vowel=/^(u|v|ong|uo|ou|ui|un)/.test(final)||/^(wu|yu)/.test(s)?'ou':/^(o|ao|iao)/.test(final)?'oh':/a/.test(final)?'aa':/i|e/.test(final)?'ee':'aa';
 return [...prefix,vowel];
}
// Pinyin-based timing estimate; optionally provide real word/character intervals in seconds.
export function visemeTimeline(text,duration,intervals=null){
 if(!(duration>0&&duration<=60))throw Error('Invalid viseme duration');
 const tokens=intervals??[{text,start:0,end:duration}];const keys=[{time:0,value:[0,0,0,0,0,0]}];
 const rest=time=>keys.push({time:round(time),value:[0,0,0,0,0,0]});
 for(const [i,token] of tokens.entries()){const start=clamp(Number(token.start),0,duration),end=clamp(Number(token.end),start,duration);if(!Number.isFinite(start+end)||end<=start)continue;
  const units=pinyin(String(token.text),{toneType:'none',type:'array'}).flatMap(s=>syllableVisemes(s));if(!units.length)continue;const step=(end-start)/units.length;
  // Do not stretch the first or last syllable across a silent gap.
  // Contiguous word timings retain their original coarticulation.
  if(intervals&&start>(tokens[i-1]?.end??0))rest(start);
  if(intervals&&end<(tokens[i+1]?.start??duration))rest(end);
  units.forEach((v,i)=>{const idx=VISEMES.indexOf(v)-1,pose=[0,0,0,0,0,0];if(idx>=0)pose[idx]=.85;keys.push({time:round(start+step*(i+.5)),value:pose})})
 }
 keys.push({time:duration,value:[0,0,0,0,0,0]});keys.sort((a,b)=>a.time-b.time);const unique=keys.filter((k,i)=>!i||k.time>keys[i-1].time);if(intervals&&unique.length>601)throw Error('口型关键帧超过 601，请分段导入');return unique.length<=601?unique:Array.from({length:601},(_,i)=>unique[Math.round(i*(unique.length-1)/600)]);
}
// Calibrated on the authorized 9796-vertex ALAN body (same coordinates in original and V3.1 Lite).
// Fused painted lips: these are surface-deformation morphs, not an anatomically open mouth.
export const MOUTH_NAMES=['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv','mouthSmile'];
export function alanMouthDeltas(positions){
 if(positions.length!==9796*3)return null;let min=Infinity,max=-Infinity;for(let i=1;i<positions.length;i+=3){min=Math.min(min,positions[i]);max=Math.max(max,positions[i])}
 if(Math.abs(min)>.001||Math.abs(max-.9995117)>.001)return null;
 const output=MOUTH_NAMES.map(()=>new Float32Array(positions.length));let affected=0;
 const smooth=(x,a,b)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};
 for(let i=0;i<positions.length;i+=3){const x=positions[i],y=positions[i+1],z=positions[i+2],dx=x,dy=y-.687;
  const radius=(dx/.077)**2+(dy/.041)**2;const w=Math.max(0,1-radius)**2*smooth(z,.071,.095);if(w<.00001)continue;affected++;
  const lower=smooth(-dy,-.008,.025),upper=smooth(dy,-.005,.017),corner=smooth(Math.abs(x),.015,.04);
  const shapes=[[dx*.07,-.025*lower+.005*upper,.002],[dx*.32,.003*lower,.001],[-dx*.24,-.018*lower+.003*upper,.009],[-dx*.38,-.009*lower+.004*upper,.012],[dx*.06,.004*lower-.004*upper,.001],[-dx*.08,.008*lower-.003*upper,.004],[dx*.18,.014*corner,.001]];
  shapes.forEach((p,j)=>{for(let k=0;k<3;k++)output[j][i+k]=p[k]*w});
 }
 return affected>=30?{names:MOUTH_NAMES,deltas:output,affected}:null
}

 // Merge a local narration cue into an existing actor timeline without erasing other cues.
 export function mergeCueKeys(previous,local,offset,duration,neutral){
  const round=t=>Math.round(t*10000)/10000,end=Math.min(duration,offset+(local.at(-1)?.time??0));
  const keys=(previous??[]).filter(k=>k.time<offset||k.time>end).map(k=>structuredClone(k));
  for(const k of local){const time=round(offset+k.time);if(time>=0&&time<=duration)keys.push({time,value:structuredClone(k.value)})}
  if(!keys.some(k=>k.time===0))keys.push({time:0,value:structuredClone(neutral)});if(!keys.some(k=>k.time===duration))keys.push({time:duration,value:structuredClone(neutral)});
  const sorted=[...new Map(keys.sort((a,b)=>a.time-b.time).map(k=>[k.time,k])).values()];
  if(sorted.length<=601)return sorted;return Array.from({length:601},(_,i)=>sorted[Math.round(i*(sorted.length-1)/600)]);
 }
