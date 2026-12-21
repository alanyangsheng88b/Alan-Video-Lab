import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,realpath,rm,lstat,symlink} from 'node:fs/promises';
import {join,dirname} from 'node:path';import {tmpdir} from 'node:os';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';
import {withStagedLocalMedia} from '../server/local-media-stage.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),rate=48000,n=4800;
function wave(){
 const b=Buffer.alloc(44+2*n);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(2*n,40);for(let i=0;i<n;i++)b.writeInt16LE(12*((i%200)-100),44+i*2);return b;
}
const wav=wave(),ref=(key,bytes,type)=>({key,bytes:bytes.length,name:key,type,sha256:sha(bytes)});
const caption={id:'caption',kind:'text',track:4,text:'test',start:0,offset:0,duration:.2};
const voice=(id,asset,track)=>({id,asset,kind:'audio',track,start:.01,offset:.005,duration:.04,gain:.5});
const project=(clips,mediaRefs)=>({projectSchema:'alan.video-project.v2',motionProjectVersion:1,ratio:'16:9',fps:30,clips:[caption,...clips],mediaRefs});
const local=async t=>{const d=await realpath(await mkdtemp(join(tmpdir(),'alan-stage-test-')));t.after(()=>rm(d,{recursive:true,force:true}));return d};
const ff=(args)=>execFileSync('ffmpeg',['-v','error','-threads','1',...args],{timeout:10000,maxBuffer:65536});
test('actual tiny WAV+MP3 decode: exact source and copied fingerprints, 48k channels, sample spans, cleanup',async t=>{
 const d=await local(t),w=join(d,'source.wav'),m=join(d,'source.mp3');await writeFile(w,wav);
 ff(['-i',w,'-t','0.1','-c:a','libmp3lame','-b:a','96k',m]);
 const mp3=await readFile(m),refs=[ref('wav',wav,'audio/wav'),ref('mp3',mp3,'audio/mpeg')];
 const p=project([voice('first','wav',5),voice('second','mp3',6)],refs);
 let copies=[];
 const result=await withStagedLocalMedia(p,new Map([['wav',w],['mp3',m]]),async({staged,decoded,spans,receipt})=>{
  copies=[...staged.values()].map(x=>x.file);
  for(const [key,row] of staged){assert.equal(sha(await readFile(row.file)),refs.find(x=>x.key===key).sha256);assert.equal((await lstat(row.file)).mode&0o777,0o600)}
  assert.equal((await lstat(dirname(copies[0]))).mode&0o777,0o700);
  const a=decoded.get('wav'),b=decoded.get('mp3');
  assert.equal(a.samples,n);assert.equal(a.sampleRate,rate);assert.equal(a.channels,1);
  for(let i=0;i<n;i++)assert.equal(a.pcm.readFloatLE(i*4),wav.readInt16LE(44+i*2)/32768);
  assert.equal(b.sampleRate,rate);assert.equal(b.channels,1);assert(b.samples>=n-1&&b.samples<=n+1);
  assert(Math.max(...Array.from({length:b.samples},(_,i)=>Math.abs(b.pcm.readFloatLE(i*4))))>.005);
  assert.deepEqual(spans.map(s=>[s.start,s.offset,s.length,s.gain]),[[480,240,1920,.5],[480,240,1920,.5]]);
  assert(!JSON.stringify(receipt).includes(d));return receipt;
 });
 assert.equal(result.media.length,2);for(const p of copies)await assert.rejects(lstat(p),{code:'ENOENT'});
 t.diagnostic('actual WAV samples='+result.media[0].decodedSamples+' MP3 samples='+result.media[1].decodedSamples+' both at 48k');
});
test('invalid mapping, paths, changed bytes and mismatched declared MIME fail closed; callback never runs',async t=>{
 const d=await local(t),w=join(d,'source.wav'),bad=join(d,'wrong.wav'),link=join(d,'symlink.wav');await writeFile(w,wav);const corrupt=Buffer.from(wav);corrupt[44]^=2;await writeFile(bad,corrupt);await symlink(w,link);
 const p=project([voice('first','wav',5)],[ref('wav',wav,'audio/wav')]);let calls=0;const use=()=>calls++;
 for(const map of [new Map(),new Map([['wav',w],['extra',w]]),new Map([['wav','https://invalid.example/a.wav']]),new Map([['wav',d+'/../'+d.split('/').at(-1)+'/source.wav']]),new Map([['wav',link]]),new Map([['wav',bad]])])
  await assert.rejects(withStagedLocalMedia(p,map,use));
 const wrongType=project([voice('first','wav',5)],[ref('wav',wav,'audio/mpeg')]);
 await assert.rejects(withStagedLocalMedia(wrongType,new Map([['wav',w]]),use),/signature/);
 const aborted=new AbortController();aborted.abort();await assert.rejects(withStagedLocalMedia(p,new Map([['wav',w]]),use,{signal:aborted.signal}));
 assert.equal(calls,0);
});
test('verified explicit silent video metadata only; no decoded frames or hidden audio; cleanup on throwing callback',async t=>{
 const d=await local(t),file=join(d,'tiny.webm');
 ff(['-f','lavfi','-i','color=c=red:s=32x32:r=30','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','0.1','-c:v','libvpx-vp9','-threads','1','-c:a','libopus',file]);
 const bytes=await readFile(file),v={id:'video',kind:'video',track:0,start:0,offset:0,duration:.1,gain:0,asset:'footage'};
 const p=project([v],[ref('footage',bytes,'video/webm')]);let stagedPath;
 await assert.rejects(withStagedLocalMedia(p,new Map([['footage',file]]),async({staged,decoded,receipt})=>{
  const x=staged.get('footage');stagedPath=x.file;assert.equal(x.meta.codec,'vp9');assert.equal(x.meta.width,32);assert.equal(x.meta.height,32);assert.equal(x.meta.audioPresent,true);assert.equal(x.meta.audioExcluded,true);assert.equal(decoded.size,0);assert.equal(receipt.video,'metadata verification only; video frame rendering/hydration not implemented');throw Error('test callback fails');
 }),/test callback fails/);
 assert(stagedPath);await assert.rejects(lstat(stagedPath),{code:'ENOENT'});
});
