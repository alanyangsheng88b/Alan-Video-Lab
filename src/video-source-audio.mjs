import {Input,BlobSource,ALL_FORMATS,AudioBufferSink} from 'mediabunny';
import {sourceAudioEnabled,sourceGain,packetCopySpan,mergeSourceRanges} from './clip-audio.mjs';
export async function prepareVideoAudio(clips,assets,check){
 const groups=new Map();
 try{
  for(const clip of clips){
   if(!sourceAudioEnabled(clip)||sourceGain(clip)===0)continue;
   check();
   let group=groups.get(clip.asset);
   if(!group){
    const file=assets.get(clip.asset)?.file;
    if(!file)throw Error('视频原声素材缺失，请重新导入：'+clip.name);
    const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
    group={input,clips:[],track:null};groups.set(clip.asset,group);
    group.track=await input.getPrimaryAudioTrack();check();
    if(group.track&&!await group.track.canDecode())throw Error('当前浏览器无法读取此视频原声；可关闭原声或更换支持的浏览器');
   }
   if(!group.track)continue;
   // Preview owns one HTMLMediaElement per asset. Do not silently claim parity
   // for overlapping instances that could seek the same element differently.
   if(clips.some(c=>c!==clip&&c.kind==='video'&&c.asset===clip.asset&&c.start<clip.start+clip.duration&&clip.start<c.start+c.duration))
    throw Error('同一视频素材的片段重叠，无法保证原声同步；请先分开片段或关闭所有重叠片段原声');
   group.clips.push(clip);
  }
  return groups;
 }catch(e){disposeVideoAudio(groups);throw e}
}
export function disposeVideoAudio(groups){for(const group of groups.values())group.input.dispose()}
export async function scheduleVideoAudio(offline,groups,total,sampleRate,check){
 for(const {track,clips} of groups.values()){
  if(!track||!clips.length)continue;
  const sr=await track.getSampleRate(),channels=await track.getNumberOfChannels();
  if(!Number.isFinite(sr)||sr<=0||!Number.isInteger(channels)||channels<1||channels>32)throw Error('视频原声音轨格式无效');
  const jobs=clips.map(clip=>{
   const {start,offset,duration}=clip,gain=sourceGain(clip);
   if(![start,offset,duration].every(Number.isFinite)||start<0||offset<0||duration<=0)throw Error('视频原声片段时间无效');
   const length=Math.round(Math.min(duration,total/sampleRate-start)*sr);
   if(length<=0)throw Error('视频原声片段超出工程时长');
   const sourceStart=Math.round(offset*sr);
   return {start,sourceStart,length,gain,buffer:offline.createBuffer(channels,length,sr)};
  });
  const ranges=mergeSourceRanges(jobs.map(j=>[j.sourceStart,j.sourceStart+j.length]));
  const sink=new AudioBufferSink(track);
  for(const [lo,hi] of ranges){
   for await(const packet of sink.buffers(lo/sr,hi/sr)){
    check();const buf=packet.buffer;
    if(buf.sampleRate!==sr||buf.numberOfChannels!==channels)throw Error('视频原声采样格式在解码过程中变化');
    const packetStart=Math.round(packet.timestamp*sr);
    for(const job of jobs){
     const span=packetCopySpan(packetStart,buf.length,job.sourceStart,job.length);
     if(!span)continue;
     for(let channel=0;channel<channels;channel++)job.buffer.copyToChannel(buf.getChannelData(channel).subarray(span.from,span.from+span.length),channel,span.to);
    }
   }
  }
  for(const job of jobs){
   check();
   const source=offline.createBufferSource(),gain=offline.createGain();
   source.buffer=job.buffer;gain.gain.value=job.gain;source.connect(gain);gain.connect(offline.destination);
   source.start(job.start,0,job.length/sr);
  }
 }
}
