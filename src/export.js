import {motionPcm} from './motion-studio-project.mjs';
import {Output,Mp4OutputFormat,WebMOutputFormat,BufferTarget,CanvasSource,AudioBufferSource,canEncodeVideo,canEncodeAudio} from 'mediabunny';
import {selectProfile,sampleRate,renderFrameCount,frameSamples,mixSpan} from './browser-export-plan.mjs';

function check(signal){
  if(signal?.aborted)throw Error('已取消导出');
}

async function mixAudio(clips,assets,total,signal){
  const offline=new OfflineAudioContext(2,total,sampleRate);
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
      buffer=await offline.decodeAudioData(await file.arrayBuffer());
    }
    const span=mixSpan(clip,buffer.length,total);
    const source=offline.createBufferSource(),gain=offline.createGain();
    source.buffer=buffer;gain.gain.value=span.gain;
    source.connect(gain);gain.connect(offline.destination);
    source.start(span.start/sampleRate,span.offset/sampleRate,span.length/sampleRate);
  }
  check(signal);
  return offline.startRendering();
}

export async function exportVideo({format='mp4',canvas,draw,duration,fps=30,clips,assets,signal,progress}){
  if(![30,60].includes(fps))throw Error('Invalid fps');
  if(!globalThis.VideoEncoder)throw Error('此浏览器没有 WebCodecs 视频编码器，请使用支持的 Chromium 或 Safari');
  if(duration>60)throw Error('首版本地导出限制 60 秒');
  const audioClips=clips.filter(c=>c.kind==='audio'||c.ir?.motion&&motionPcm(c.ir)?.length);
  const profile=await selectProfile(format,audioClips.length>0,{
    video:codec=>canEncodeVideo(codec,{width:canvas.width,height:canvas.height,bitrate:6000000,frameRate:fps}),
    audio:codec=>canEncodeAudio(codec,{numberOfChannels:2,sampleRate,bitrate:128000})
  });
  check(signal);
  const mix=profile.audio?await mixAudio(audioClips,assets,frameSamples(duration,fps),signal):null;
  check(signal);
  const container=format==='mp4'?new Mp4OutputFormat():new WebMOutputFormat();
  const output=new Output({format:container,target:new BufferTarget()});
  const video=new CanvasSource(canvas,{codec:profile.video,bitrate:6000000});
  output.addVideoTrack(video,{frameRate:fps});
  const audio=mix?new AudioBufferSource({codec:profile.audio,bitrate:128000}):null;
  if(audio)output.addAudioTrack(audio);
  await output.start();
  try{
    let audioError;
    const audioTask=audio?.add(mix).then(()=>audio.close()).catch(error=>{audioError=error});
    const frames=renderFrameCount(duration,fps);
    for(let i=0;i<frames;i++){
      check(signal);
      if(audioError)throw audioError;
      await draw(i/fps);check(signal);
      await video.add(i/fps,1/fps);progress((i+1)/frames);
    }
    video.close();await audioTask;
    if(audioError)throw audioError;
    check(signal);
    await output.finalize();check(signal);
    return {profile,blob:new Blob([output.target.buffer],{type:container.mimeType})};
  }catch(error){
    await output.cancel().catch(()=>{});
    throw error;
  }
}

// Retain the original programmatic MP4 API for existing integrations.
export async function exportMp4(options){
  return (await exportVideo({...options,format:'mp4'})).blob;
}
