import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {openPcm16Wav,mixAuthoredWavWindow,PCM_WINDOW_MAX} from '../src/audio-wav-window.mjs';
const wav=(channels,frames)=>{
 const b=Buffer.alloc(44+frames*channels*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(channels,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(48000*channels*2,28);b.writeUInt16LE(channels*2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b;
};
class MeasuredBlob extends Blob{
 calls=[];slice(a,b){this.calls.push([a,b]);return super.slice(a,b)}
}
const raw=wav(1,48004);raw.writeInt16LE(16384,44+47999*2);raw.writeInt16LE(-16384,44+48000*2);raw.writeInt16LE(8192,44+48001*2);
const blob=new MeasuredBlob([raw]),reader=await openPcm16Wav(blob);
assert.equal(reader.length,48004);assert.equal(reader.numberOfChannels,1);
assert.deepEqual(blob.calls,[[0,12],[12,20],[20,36],[36,44]]);
const readers=new Map([['mono',reader]]);
const span={kind:'authored-audio',asset:'mono',start:100,offset:47999,length:3,gain:.5};
const spans=[span,{...span,gain:.5}];
const a=await mixAuthoredWavWindow({mode:'authored',spans,readers,start:99,count:3});
assert.deepEqual([...a.pcm[0]],[0,.5,-.5]);assert.deepEqual([...a.pcm[1]],[0,.5,-.5]);
assert.deepEqual(blob.calls.at(-1),[44+47999*2,44+48001*2]);assert.equal(blob.calls.length,5);
const b=await mixAuthoredWavWindow({mode:'authored',spans,readers,start:102,count:3});
assert.deepEqual([...b.pcm[0]],[.25,0,0]);assert.equal(blob.calls.length,6);
const verify=spawnSync('ffmpeg',['-v','error','-f','wav','-i','pipe:0','-f','s16le','-acodec','pcm_s16le','pipe:1'],{input:raw});assert.equal(verify.status,0);
assert.equal(verify.stdout.readInt16LE(47999*2)/32768,a.pcm[0][1]);assert.equal(verify.stdout.readInt16LE(48000*2)/32768,a.pcm[0][2]);assert.equal(verify.stdout.readInt16LE(48001*2)/32768,b.pcm[0][0]);
const raw2=wav(2,2);raw2.writeInt16LE(-8192,44);raw2.writeInt16LE(16384,46);const stereo=await openPcm16Wav(new Blob([raw2]));const c=await mixAuthoredWavWindow({mode:'authored',spans:[{kind:'authored-audio',asset:'st',start:0,offset:0,length:2,gain:1}],readers:new Map([['st',stereo]]),start:0,count:2});
assert.deepEqual([...c.pcm[0]],[-.25,0]);assert.deepEqual([...c.pcm[1]],[.5,0]);
const silent=await mixAuthoredWavWindow({mode:'silent',spans:[{kind:'video-original'}],start:0,count:1});assert.equal(silent.pcm,null);
for(const kind of ['video-original','motion-audio','compressed'])await assert.rejects(mixAuthoredWavWindow({mode:'authored',spans:[{...span,kind}],readers,start:0,count:1}),/Unsupported audio source/);
await assert.rejects(reader.read(0,PCM_WINDOW_MAX+1),/Invalid PCM window/);
const wrong=Buffer.from(raw);wrong.writeUInt32LE(44100,24);await assert.rejects(openPcm16Wav(new Blob([wrong])),/Unsupported WAV PCM/);
const truncated=raw.subarray(0,-1);await assert.rejects(openPcm16Wav(new Blob([truncated])),/Unsupported RIFF/);
const ctrl=new AbortController();ctrl.abort();await assert.rejects(reader.read(0,1,ctrl.signal),/Cancelled/);
assert.equal(blob.calls.length,6);
console.log(JSON.stringify({pass:9,actualFFmpegSampleAgreement:true,rangeReads:blob.calls,headerBytes:44,sourceBytes:blob.size,readDataBytes:6,exactDuplicateReadOnce:true,monoStereo:true,explicitSilenceNoTrack:true,unsupportedReject:true,windowBound:true,cancelled:true}));

// Cancellation after a bounded Blob.arrayBuffer has begun must not expose its decoded PCM.
const inFlight=new AbortController();
class AbortOnDataBlob extends Blob{
 slice(a,b){
  const part=super.slice(a,b);
  if(a!==44)return part;
  return {arrayBuffer:async()=>{const bytes=await part.arrayBuffer();inFlight.abort();return bytes}};
 }
}
const interrupted=await openPcm16Wav(new AbortOnDataBlob([raw]));
await assert.rejects(interrupted.read(0,1,inFlight.signal),/Cancelled/);
console.log(JSON.stringify({pass:1,cancellationDuringRead:true,pcmReturned:false}));
