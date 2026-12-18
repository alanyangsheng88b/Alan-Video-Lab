import {visemeTimeline} from './facial-rig.mjs';
import {sample} from './scene-ir.mjs';

function visible(c){
  const from=c.offset??0,until=Math.min(c.ir.duration,from+c.duration);
  if(!Number.isFinite(from)||!Number.isFinite(until)||from<0||until<=from||!c.ir.presenter)
    throw Error('请先选择有可见时长的角色片段');
  return {from,until,span:until-from};
}

// Build a new curve, without touching other clips sharing the same source IR.
// Guards preserve interpolation just outside the edit, even after extending a
// trim. An absent speech envelope means full-strength visemes, not silence.
function replaceWindow(c,previous,local,implicit){
  const {from,until,span}=visible(c);
  const keys=new Map((previous??[]).filter(k=>k.time<from||k.time>until).map(k=>[k.time,k]));
  for(const time of [Math.max(0,from-.0001),Math.min(c.ir.duration,until+.0001)]){
    if((time>=from&&time<=until)||keys.has(time))continue;
    const value=previous?.length?sample(previous,time):implicit;
    keys.set(time,{time,value});
  }
  for(const k of local){
    const time=k.time>=span?until:from+k.time;
    keys.set(time,{time,value:k.value});
  }
  if(keys.size>601)throw Error('合并后超过 601 个口型或强度关键帧，请减少时间戳或缩短源场景');
  return [...keys.values()].sort((a,b)=>a.time-b.time);
}

export function withWordTimings(c,rows,{strength=1,separateMouth=false}={}){
  if(typeof strength!=='number'||!Number.isFinite(strength)||strength<0||strength>1)throw Error('口型强度无效');
  const {span}=visible(c);
  if(!Array.isArray(rows)||!rows.length||rows.length>300||rows.some((k,i)=>
    !k||typeof k.text!=='string'||!k.text.trim()||k.text.length>180||
    !Number.isFinite(k.start)||!Number.isFinite(k.end)||k.start<0||
    k.end>span+1e-8||k.end<=k.start||i&&k.start<rows[i-1].end))
    throw Error('需要按顺序填写 {text,start,end}，从角色片段可见起点计秒，最长 '+span.toFixed(3)+' 秒');
  const local=visemeTimeline('',span,rows);
  if(!local.some(k=>k.value.some(Boolean)))throw Error('时间戳没有可用的口型，请检查文本和时长');
  const ir=structuredClone(c.ir),face=ir.presenter.face??={blink:true,gaze:1};
  face.visemes=replaceWindow(c,face.visemes,local.map(k=>({time:k.time,value:k.value.map(v=>v*strength)})),[0,0,0,0,0,0]);
  // The previous script's envelope must not silence the imported words.
  if(separateMouth||face.mouthSpeech?.length||face.speech?.length){
    const intensity=local.map(k=>({time:k.time,value:k.value.some(Boolean)?1:0}));
    const channel=(separateMouth||face.mouthSpeech?.length)?'mouthSpeech':'speech';
    face[channel]=replaceWindow(c,face[channel]??face.speech,intensity,1);
  }
  return ir;
}

export function selectNarration(c,clips){
  const {span}=visible(c);
  const matches=clips.filter(a=>a.track===5&&a.kind==='audio'&&a.start<c.start+span&&a.start+a.duration>c.start);
  if(matches.length!==1||(matches[0].gain??1)<=0)
    throw Error('当前角色片段需对应一条有声的解说音轨片段，请检查位置、重叠和音量');
  return matches[0];
}

// Peak channel RMS in 10 ms windows. This detects energy, not speech or
// phonemes. Short gaps (<40 ms) are bridged to avoid chattering on consonants.
function activity(buffer,source,length){
  const rate=buffer.sampleRate,channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const rms=new Float32Array(Math.ceil(length*100));
  for(let i=0;i<rms.length;i++){
    const start=Math.round((source+i/100)*rate);
    const end=Math.min(buffer.length,Math.round((source+Math.min(length,(i+1)/100))*rate));
    if(end<=start)continue;
    for(const channel of channels){
      let sum=0;
      for(let j=start;j<end;j++)sum+=channel[j]*channel[j];
      rms[i]=Math.max(rms[i],Math.sqrt(sum/(end-start)));
    }
  }
  const peak=Math.max(...rms);
  if(!Number.isFinite(peak))throw Error('录音采样无效，请检查音频文件');
  const threshold=Math.max(.003,peak*.025);
  const runs=[];
  for(let i=0;i<rms.length;i++){
    if(rms[i]<threshold)continue;
    const last=runs.at(-1);
    if(last&&i-last.end<4)last.end=i+1;
    else runs.push({start:i,end:i+1});
  }
  return runs.filter(r=>r.end-r.start>=2);
}

export function withRecordingPauses(c,a,buffer){
  const {span}=visible(c);
  if(!c.ir.presenter.face?.visemes?.length)throw Error('请先为角色导入口型时间戳或生成有口型的讲解');
  const start=Math.max(c.start,a.start),source=(a.offset??0)+(start-a.start);
  const length=Math.min(c.start+span-start,a.start+a.duration-start,buffer.length/buffer.sampleRate-source);
  if(!Number.isFinite(length)||length<=0||source<0)throw Error('解说录音与角色没有可用的重叠区间');
  const runs=activity(buffer,source,length);
  if(!runs.length)throw Error('重叠区间没有检测到足够的声音，原口型未修改');
  const keys=[{time:0,value:0}];
  for(const run of runs){
    const left=start-c.start+run.start/100,right=start-c.start+Math.min(length,run.end/100);
    const fade=Math.min(.01,(right-left)/2);
    keys.push({time:left,value:0},{time:left+fade,value:1},{time:right-fade,value:1},{time:right,value:0});
  }
  keys.push({time:span,value:0});
  const ir=structuredClone(c.ir),face=ir.presenter.face;
  const channel=face.mouthSpeech?.length?'mouthSpeech':'speech';
  face[channel]=replaceWindow(c,face[channel],keys,1);
  return ir;
}
