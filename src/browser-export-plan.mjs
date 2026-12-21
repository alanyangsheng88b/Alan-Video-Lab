// Selection is deliberate: a failed MP4 request can offer WebM, never start it.
export async function selectProfile(format,withAudio,{video,audio}){
  if(!['mp4','webm'].includes(format))throw Error('不支持的导出格式');
  let failure;
  if(format==='mp4'){
    if(!await video('avc'))failure='浏览器不支持所需 H.264 编码，请换浏览器';
    else if(withAudio&&!await audio('aac'))failure='浏览器不支持 AAC 音频编码；请在支持 AAC 的浏览器中导出';
    else return {format,video:'avc',audio:withAudio?'aac':null};
  }
  const codec=await video('vp9')?'vp9':await video('vp8')?'vp8':null;
  const webm=codec&&(!withAudio||await audio('opus'))?
    {format:'webm',video:codec,audio:withAudio?'opus':null}:null;
  if(failure){
    const error=Error(failure);
    if(webm)error.alternative=webm;
    throw error;
  }
  if(!webm)throw Error(codec?'浏览器不支持 WebM 所需的 Opus 音频编码':'浏览器不支持所需的 VP9 或 VP8 视频编码');
  return webm;
}

export const sampleRate=48000;
const samples=seconds=>Math.round(seconds*sampleRate);
// Shared encoded-frame clock. Do not change the existing ceil boundary or
// add rounding epsilon here: every executor uses the same authored duration.
export const renderFrameCount=(duration,fps)=>Math.ceil(duration*fps);
export const lastRenderFrameTime=(duration,fps)=>Math.max(0,renderFrameCount(duration,fps)-1)/fps;
export const frameSamples=(duration,fps)=>renderFrameCount(duration,fps)*(sampleRate/fps);

export function mixSpan(clip,available,total){
  const start=samples(clip.start),offset=samples(clip.offset),gain=clip.gain??1;
  const length=Math.min(samples(clip.duration),available-offset,total-start);
  if(![start,offset,length,gain].every(Number.isFinite)||start<0||offset<0||length<=0||gain<0||gain>1)
    throw Error('音频片段的起点、偏移、时长或音量无效，请检查音轨');
  return {start,offset,length,gain};
}
