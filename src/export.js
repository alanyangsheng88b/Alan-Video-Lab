import {assertBrowserExportDuration} from './project-limits.mjs';
import {mixPcmWindow} from './audio-window.mjs';
import {prepareAuthoredWavAudio,mixAuthoredWavWindow,PCM_WINDOW_MAX} from './audio-wav-window.mjs';
import {sourceAudioEnabled,sourceGain} from './clip-audio.mjs';
import {prepareVideoAudio,disposeVideoAudio,scheduleVideoAudio} from './video-source-audio.mjs';
import {motionPcm} from './motion-studio-project.mjs';
import {Output,Mp4OutputFormat,WebMOutputFormat,BufferTarget,CanvasSource,AudioBufferSource,canEncodeVideo,canEncodeAudio} from 'mediabunny';
import {selectProfile,sampleRate,renderFrameCount,frameSamples,mixSpan} from './browser-export-plan.mjs';

function check(signal){
  if(signal?.aborted)throw Error('已取消导出');
}

async function mixAudio(clips,assets,total,signal,videoAudio){
  const offline=new OfflineAudioContext(2,total,sampleRate);
  const decoded=new Map();
  for(const clip of clips){
    check(signal);
    let buffer;
    if(clip.ir?.motion){
      const pcm=motionPcm(clip.ir);
      if(!pcm||clip.offset>=pcm.length/sampleRate)continue;
      buffer=offline.createBuffer(1,pcm.length,sampleRate);buffer.copyToChannel(pcm,0);
    }else{
      const file=assets.get(clip.asset)?.file;
      if(!file)throw Error('音频素材缺失，请重新导入原录音');
      if(!decoded.has(file))decoded.set(file,await offline.decodeAudioData(await file.arrayBuffer()));
      buffer=decoded.get(file);
    }
    const span=mixSpan(clip,buffer.length,total);
    const source=offline.createBufferSource(),gain=offline.createGain();
    source.buffer=buffer;gain.gain.value=span.gain;
    source.connect(gain);gain.connect(offline.destination);
    source.start(span.start/sampleRate,span.offset/sampleRate,span.length/sampleRate);
  }
  await scheduleVideoAudio(offline,videoAudio,total,sampleRate,()=>check(signal));
  check(signal);
  return offline.startRendering();
}

// Explicit candidate options. Legacy exports retain the whole mix and BufferTarget.
// Consumers requesting a destination must own disposal after successful use.
export async function exportVideo({format='mp4',canvas,draw,duration,fps=30,clips,assets,signal,progress,destinationFactory,boundedAudio=false,boundedWavAudio=false}){
  if(![30,60].includes(fps))throw Error('Invalid fps');
  assertBrowserExportDuration(duration);
  if(!globalThis.VideoEncoder)throw Error('此浏览器没有 WebCodecs 视频编码器，请使用支持的 Chromium 或 Safari');
  const audioClips=clips.filter(c=>c.kind==='audio'||c.ir?.motion&&motionPcm(c.ir)?.length);
  // The WAV-only opt-in must not silently drop an existing source track or
  // run a full-file decode as fallback. Existing defaults remain unchanged.
  if(boundedWavAudio&&(boundedAudio||audioClips.some(c=>c.kind!=='audio'||c.ir?.motion)||clips.some(c=>sourceAudioEnabled(c)&&sourceGain(c)!==0)))
    throw Error('WAV 分块混音仅支持 48 kHz PCM16 原始音轨，请选择常规导出');
  const videoAudio=boundedWavAudio?new Map():await prepareVideoAudio(clips,assets,()=>check(signal));
  let profile,mix,pcmSpans,wavPlan;const total=frameSamples(duration,fps);
  try{
    const withAudio=audioClips.length>0||[...videoAudio.values()].some(g=>g.clips.length);
    profile=await selectProfile(format,withAudio,{
      video:codec=>canEncodeVideo(codec,{width:canvas.width,height:canvas.height,bitrate:6000000,frameRate:fps}),
      audio:codec=>canEncodeAudio(codec,{numberOfChannels:2,sampleRate,bitrate:128000})
    });
    check(signal);
    if(boundedWavAudio&&profile.audio){
      wavPlan=await prepareAuthoredWavAudio(audioClips,assets,total,signal);
    }else if(boundedAudio&&profile.audio){
      if([...videoAudio.values()].some(g=>g.clips.length)||audioClips.some(c=>c.ir?.motion))throw Error('分块混音暂不支持视频原声或动作音轨，请选择常规导出');
      const decoder=new OfflineAudioContext(2,1,sampleRate),decoded=new Map();
      pcmSpans=[];
      for(const clip of audioClips){
        check(signal);const file=assets.get(clip.asset)?.file;if(!file)throw Error('音频素材缺失，请重新导入原录音');
        if(!decoded.has(file))decoded.set(file,await decoder.decodeAudioData(await file.arrayBuffer()));
        const buffer=decoded.get(file);if(buffer.sampleRate!==sampleRate||![1,2].includes(buffer.numberOfChannels))throw Error('分块混音暂不支持此音轨，请选择常规导出');
        pcmSpans.push({...mixSpan(clip,buffer.length,total),buffer});
      }
    }else mix=profile.audio?await mixAudio(audioClips,assets,total,signal,videoAudio):null;
    check(signal);
  }finally{disposeVideoAudio(videoAudio);}
  const container=format==='mp4'?new Mp4OutputFormat():new WebMOutputFormat();
  const dest=destinationFactory?await destinationFactory({format,profile}):null;
  let output,audioTask,stopped=false,wake,videoFrames=0;const progressAudio=()=>{wake?.();wake=undefined};
  try{
  check(signal);
  output=new Output({format:container,target:dest?.target??new BufferTarget()});
  const video=new CanvasSource(canvas,{codec:profile.video,bitrate:6000000});
  output.addVideoTrack(video,{frameRate:fps});
  const audio=(mix||pcmSpans||wavPlan)?new AudioBufferSource({codec:profile.audio,bitrate:128000}):null;
  if(audio)output.addAudioTrack(audio);
  await output.start();
    let audioError;
    if(pcmSpans||wavPlan)audioTask=(async()=>{
      for(let offset=0;offset<total;){
        while(!stopped&&offset>0&&videoFrames<offset*fps/sampleRate)await new Promise(resolve=>wake=resolve);
        if(stopped)return;check(signal);const n=Math.min(wavPlan?PCM_WINDOW_MAX:2*sampleRate,total-offset);
        const data=wavPlan?(await mixAuthoredWavWindow({...wavPlan,start:offset,count:n,signal})).pcm:mixPcmWindow(pcmSpans,offset,n,sampleRate);
        check(signal);
        const b=new AudioBuffer({numberOfChannels:2,length:n,sampleRate});b.copyToChannel(data[0],0);b.copyToChannel(data[1],1);
        await audio.add(b);offset+=n;
      }
      if(!stopped)audio.close();
    })().catch(error=>{audioError=error});
    else audioTask=audio?.add(mix).then(()=>audio.close()).catch(error=>{audioError=error});
    const frames=renderFrameCount(duration,fps);
    for(let i=0;i<frames;i++){
      check(signal);
      if(audioError)throw audioError;
      await draw(i/fps);check(signal);
      await video.add(i/fps,1/fps);videoFrames=i+1;progressAudio();progress((i+1)/frames);
    }
    video.close();await audioTask;
    if(audioError)throw audioError;
    check(signal);
    await output.finalize();check(signal);
    if(dest){const blob=await dest.finish();check(signal);return {profile,blob,disposeOutput:dest.dispose,outputStats:dest.stats};}
    return {profile,blob:new Blob([output.target.buffer],{type:container.mimeType})};
  }catch(error){
    stopped=true;progressAudio();await output?.cancel().catch(()=>{});await audioTask;await dest?.dispose();
    throw error;
  }
}

// Retain the original programmatic MP4 API for existing integrations.
export async function exportMp4(options){
  if(options.destinationFactory)throw Error('请使用 exportVideo 并在读取完成后释放输出');
  return (await exportVideo({...options,format:'mp4'})).blob;
}
