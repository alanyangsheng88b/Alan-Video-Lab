import {Output,Mp4OutputFormat,BufferTarget,CanvasSource,AudioBufferSource,canEncodeVideo,canEncodeAudio} from 'mediabunny';
export async function exportMp4({canvas,draw,duration,fps=30,clips,assets,signal,progress}){
 if(![30,60].includes(fps))throw Error('Invalid fps');
 if(!globalThis.VideoEncoder)throw Error('此浏览器没有 WebCodecs 视频编码器，请使用支持的 Chromium 或 Safari');
 if(duration>60)throw Error('首版本地导出限制 60 秒');
 const supported=await canEncodeVideo('avc',{width:canvas.width,height:canvas.height,bitrate:6000000,frameRate:fps});
 if(!supported)throw Error('浏览器不支持所需 H.264 编码，请换浏览器');
 const output=new Output({format:new Mp4OutputFormat(),target:new BufferTarget()});
 const video=new CanvasSource(canvas,{codec:'avc',bitrate:6000000});output.addVideoTrack(video,{frameRate:fps});
 const audioClips=clips.filter(c=>c.kind==='audio');
 let mix=null,source=null;
 if(audioClips.length){if(!await canEncodeAudio('aac',{numberOfChannels:2,sampleRate:48000,bitrate:128000}))throw Error('浏览器不支持 AAC 音频编码；请在支持 AAC 的浏览器中导出');const offline=new OfflineAudioContext(2,Math.ceil(duration*48000),48000);
  for(const c of audioClips){const f=assets.get(c.asset)?.file;if(!f)throw Error('音频素材缺失');const b=await offline.decodeAudioData(await f.arrayBuffer());const n=offline.createBufferSource();n.buffer=b;const g=offline.createGain();g.gain.value=c.gain??1;n.connect(g).connect(offline.destination);const length=Math.min(c.duration,b.duration-c.offset);if(length>0)n.start(c.start,c.offset,length)}
  mix=await offline.startRendering();source=new AudioBufferSource({codec:'aac',bitrate:128000});output.addAudioTrack(source);
 }
 await output.start();let audioTask=null;
 try {if(source){audioTask=source.add(mix).then(()=>source.close());audioTask.catch(()=>{})}
 for(let i=0;i<Math.ceil(duration*fps);i++){if(signal.aborted)throw Error('已取消导出');await draw(i/fps);await video.add(i/fps,1/fps);progress((i+1)/Math.ceil(duration*fps))}
 video.close();if(audioTask)await audioTask;await output.finalize();return new Blob([output.target.buffer],{type:'video/mp4'});
 }catch(e){await output.cancel().catch(()=>{});throw e}
}