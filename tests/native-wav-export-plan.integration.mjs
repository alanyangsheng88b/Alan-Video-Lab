import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {prepareAuthoredWavAudio,mixAuthoredWavWindow,PCM_WINDOW_MAX} from '../src/audio-wav-window.mjs';
import {mixPcmWindow} from '../src/audio-window.mjs';
import {mixSpan,frameSamples} from '../src/browser-export-plan.mjs';

const SR=48000;
function wav(channels,frames,rate=SR){
 const b=Buffer.alloc(44+frames*channels*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(channels,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*channels*2,28);
 b.writeUInt16LE(channels*2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 return b;
}
class MeasuredBlob extends Blob{
 calls=[];fullReads=0;
 slice(a,b){this.calls.push([a,b]);return super.slice(a,b)}
 async arrayBuffer(){this.fullReads++;throw Error('unexpected full source read')}
}
const clip=(asset,start,offset,duration,gain)=>({kind:'audio',asset,start,offset,duration,gain});
function decodeIndependent(bytes,channels){
 const r=spawnSync('ffmpeg',['-v','error','-f','wav','-i','pipe:0','-f','s16le','-acodec','pcm_s16le','pipe:1'],{input:bytes,maxBuffer:16*1024*1024});
 assert.equal(r.status,0,r.stderr.toString());
 assert.equal(r.stdout.length%(channels*2),0);
 const length=r.stdout.length/(channels*2),data=Array.from({length:channels},()=>new Float32Array(length));
 for(let i=0;i<length;i++)for(let ch=0;ch<channels;ch++)data[ch][i]=r.stdout.readInt16LE((i*channels+ch)*2)/32768;
 return {sampleRate:SR,numberOfChannels:channels,length,getChannelData:ch=>data[ch]};
}

test('authored WAV export plan reads only selected windows and matches real FFmpeg-decode / legacy mixer',async()=>{
 // Synthetic nonmusic pulse/step values near end of long source; no user audio.
 const raw=wav(1,75*SR),rawStereo=wav(2,2*SR);
 for(let i=0;i<SR;i+=211)raw.writeInt16LE(i%2?4096:-8192,44+(73*SR+i)*2);
 for(let i=0;i<SR;i+=199){const p=44+i*4;rawStereo.writeInt16LE(8192,p);rawStereo.writeInt16LE(-4096,p+2)}
 const mono=new MeasuredBlob([raw]),st=new MeasuredBlob([rawStereo]);
 const assets=new Map([['long',{file:mono}],['alias',{file:mono}],['stereo',{file:st}]]);
 const clips=[clip('long',0.35,73,1,.5),clip('alias',0.35,73,1,.25),clip('stereo',.9,0,1,1)];
 const total=frameSamples(2.1,30),plan=await prepareAuthoredWavAudio(clips,assets,total);
 assert.equal(plan.mode,'authored');assert.equal(plan.readers.get('long'),plan.readers.get('alias'));
 assert.deepEqual(mono.calls,[[0,12],[12,20],[20,36],[36,44]]);
 assert.deepEqual(st.calls,[[0,12],[12,20],[20,36],[36,44]]);
 const d=new Map([['long',decodeIndependent(raw,1)],['stereo',decodeIndependent(rawStereo,2)]]);d.set('alias',d.get('long'));
 const full=clips.map(c=>({...mixSpan(c,d.get(c.asset).length,total),buffer:d.get(c.asset)}));
 let compared=0,nonzero=0;
 for(let offset=0;offset<total;offset+=PCM_WINDOW_MAX){
  const count=Math.min(PCM_WINDOW_MAX,total-offset);
  const actual=(await mixAuthoredWavWindow({...plan,start:offset,count})).pcm;
  const expected=mixPcmWindow(full,offset,count);
  assert.deepEqual(actual,expected);compared+=count*2;nonzero+=actual[0].filter(v=>v!==0).length;
 }
 const reads=b=>b.calls.reduce((n,[a,z])=>n+z-a,0);
 assert.equal(mono.fullReads,0);assert.equal(st.fullReads,0);
 assert.equal(reads(mono),44+SR*2);assert.equal(reads(st),44+SR*4);
 assert.ok(nonzero>0);
 console.log(JSON.stringify({totalFrames:total,comparedStereoSamples:compared,nonzeroSamples:nonzero,monoBytes:mono.size,monoReadBytes:reads(mono),stereoBytes:st.size,stereoReadBytes:reads(st),duplicateBlobOpenedOnce:true,fullReads:0,actualFFmpegDecode:true}));
});

test('strict WAV plan rejects malformed/unsupported formats and missing assets without implicit silent fallback',async()=>{
 const good=new MeasuredBlob([wav(1,SR)]),assets=new Map([['good',{file:good}],['wrong',{file:new Blob([wav(1,SR,44100)])}]]);
 const span=clip('good',0,0,1,1);
 await assert.rejects(prepareAuthoredWavAudio([clip('wrong',0,0,1,1)],assets,SR),/Unsupported WAV PCM/);
 await assert.rejects(prepareAuthoredWavAudio([clip('missing',0,0,1,1)],assets,SR),/音频素材缺失/);
 await assert.rejects(prepareAuthoredWavAudio([{...span,kind:'video'}],assets,SR),/Unsupported audio source/);
 await assert.rejects(prepareAuthoredWavAudio([{...span,ir:{motion:{}}}],assets,SR),/Unsupported audio source/);
 await assert.rejects(prepareAuthoredWavAudio([{...span,offset:2}],assets,SR),/音频片段/);
 const silent=await prepareAuthoredWavAudio([],assets,SR);
 assert.equal(silent.mode,'silent');assert.equal((await mixAuthoredWavWindow({...silent,start:0,count:1})).pcm,null);
 assert.equal(good.fullReads,0);
});

test('aborted source planning or in-flight window exposes no PCM',async()=>{
 const cancel=new AbortController();cancel.abort();
 const raw=wav(1,SR),assets=new Map([['src',{file:new MeasuredBlob([raw])}]]);
 await assert.rejects(prepareAuthoredWavAudio([clip('src',0,0,1,1)],assets,SR,cancel.signal),/Cancelled/);
 const inFlight=new AbortController();
 class InterruptBlob extends Blob{
  slice(a,b){const part=super.slice(a,b);if(a<44)return part;
   return {arrayBuffer:async()=>{const bytes=await part.arrayBuffer();inFlight.abort();return bytes}}}
 }
 const plan=await prepareAuthoredWavAudio([clip('src',0,0,1,1)],new Map([['src',{file:new InterruptBlob([raw])}]]),SR);
 await assert.rejects(mixAuthoredWavWindow({...plan,start:0,count:PCM_WINDOW_MAX,signal:inFlight.signal}),/Cancelled/);
});
