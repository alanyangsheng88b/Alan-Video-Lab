import {canonicalVoice} from './production-pcm.mjs';
const dom=(t,text)=>{const e=document.createElement(t);if(text)e.textContent=text;return e};
export async function checkLocalTake(file){
 if(!file||file.size<46||file.size>2880044||!file.name.toLowerCase().endsWith('.wav'))throw Error('请选择本机引擎导出的 24kHz 单声道 WAV（不超过 60 秒）。');
 const bytes=await file.arrayBuffer();
 const pcm=canonicalVoice(bytes,(bytes.byteLength-44)/2);
 if(!pcm.some(v=>Math.abs(v)>.001))throw Error('音频听不到有效信号。');
 return {seconds:pcm.length/24000};
}
export function voiceHandoff({revision,apply}){
 const panel=dom('details'), summary=dom('summary','Alan 本地配音 · 对照并应用');
 const note=dom('p','在 Mac 的本地引擎生成 WAV，再导入这里。录音只在本浏览器试听。这里不连接 MiniMax，不发送录音，工程现有口型仍是估算，不代表实测对齐。');
 const out=dom('p');out.setAttribute('role','status');
 const button=dom('button','将候选 B 应用到旁白');button.type='button';button.disabled=true;
 const slots=new Map();let disposed=false,working=false;
 function update(){button.disabled=working||!slots.get('B')?.file}
 for(const side of ['A','B']){
  const name=side==='A'?'原稿 A':'候选 B', input=dom('input'), label=dom('label',name);
  input.type='file';input.accept=side==='A'?'audio/*,.mp3,.wav,.m4a':'.wav,audio/wav';
  input.setAttribute('aria-label',name+'音频文件');
  const audio=dom('audio');audio.controls=true;audio.preload='metadata';audio.hidden=true;
  audio.style.maxWidth='100%';
  const s={audio,url:null,file:null,number:0,version:null};
  slots.set(side,s);
  audio.addEventListener('play',()=>{for(const other of slots.values())if(other!==s)other.audio.pause()});
  input.onchange=async()=>{
   const file=input.files[0], number=++s.number;input.value='';
   const version=revision();s.file=null;update();
   audio.pause();audio.hidden=true;audio.removeAttribute('src');
   if(s.url)URL.revokeObjectURL(s.url);s.url=null;
   if(!file)return;
   try{
    const measurement=side==='B'?await checkLocalTake(file):null;
    if(disposed||s.number!==number)return;
    s.file=file;s.version=version;s.url=URL.createObjectURL(file);
    audio.src=s.url;audio.hidden=false;out.textContent=name+'已就绪'+(measurement?' · '+measurement.seconds.toFixed(2)+' 秒 · 未做词级对齐':'');
   }catch(e){if(!disposed&&s.number===number)out.textContent=e.message}
   finally {if(!disposed)update()}
  };
  label.append(input);panel.append(label,audio);
 }
 button.onclick=async()=>{
  const b=slots.get('B');if(working||!b?.file||disposed)return;
  if(b.version!==revision()){out.textContent='工程在试听期间已变更，请重新选择候选 B 后应用。';return}
  working=true;update();for(const s of slots.values())s.audio.pause();
  try{await apply(b.file)}catch(e){if(!disposed)out.textContent=e.message}
  finally{working=false;if(!disposed)update()}
 };
 panel.prepend(summary,note);panel.append(button,out);
 return {panel,dispose(){disposed=true;for(const s of slots.values()){s.audio.pause();s.audio.removeAttribute('src');if(s.url)URL.revokeObjectURL(s.url);s.url=null;s.file=null}}};
}
