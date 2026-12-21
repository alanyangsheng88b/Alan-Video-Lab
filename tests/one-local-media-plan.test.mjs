import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {planPortableLocalMedia,verifyOfflineMediaBytes,localAudioSpans} from '../server/local-media-plan.mjs';
const rate=48000,n=4800,sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function wave(scale){
 const b=Buffer.alloc(44+2*n);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
 b.write('data',36);b.writeUInt32LE(2*n,40);for(let i=0;i<n;i++)b.writeInt16LE(scale*((i%200)-100),44+i*2);
 return b;
}
const a=wave(12),b=wave(16),pin=(key,bytes)=>({key,bytes:bytes.length,name:key+'.wav',type:'audio/wav',sha256:sha(bytes)});
const refs=[pin('voice',a),pin('music',b)];
const clips=[{id:'caption',kind:'text',track:4,text:'proof',start:0,offset:0,duration:.1},
 {id:'voice',kind:'audio',track:5,asset:'voice',start:.01,offset:.005,duration:.04,gain:.5},
 {id:'music',kind:'audio',track:6,asset:'music',start:.03,offset:.01,duration:.04,gain:.25}];
const project={projectSchema:'alan.video-project.v2',motionProjectVersion:1,ratio:'16:9',fps:30,clips,mediaRefs:refs};
const decoded=new Map(refs.map(r=>[r.key,{sampleRate:rate,channels:1,samples:n}]));
test('same authored clip clock and browser mixSpan for overlapped two-source audio; no paths in plan',()=>{
 const p=planPortableLocalMedia(project);
 assert.deepEqual(p.pictureClipIds,['caption']);assert.equal(p.frames,3);assert.equal(p.totalSamples,4800);
 assert.deepEqual(p.media.map(r=>r.key),['voice','music']);assert.ok(p.media.every(r=>!Object.hasOwn(r,'name')));
 assert.deepEqual(localAudioSpans(p,decoded),[
  {id:'voice',key:'voice',track:5,start:480,offset:240,length:1920,gain:.5},
  {id:'music',key:'music',track:6,start:1440,offset:480,length:1920,gain:.25}]);
 const muted=planPortableLocalMedia({...project,muted:[6]});assert.equal(muted.audio.length,1);assert.equal(muted.totalSamples,4800);
 assert.deepEqual(muted.media.map(r=>r.key),['voice']);
 const shorter=new Map(decoded);shorter.set('voice',{sampleRate:rate,channels:1,samples:1440});
 assert.equal(localAudioSpans(p,shorter)[0].length,1200);
 shorter.set('voice',{sampleRate:rate,channels:1,samples:240});
 assert.throws(()=>localAudioSpans(p,shorter));
 const tail=planPortableLocalMedia({...project,clips:[...clips,{...clips[2],id:'tail',start:.1,duration:.03}]});
 assert.equal(tail.frames,4);assert.equal(tail.totalSamples,6400);assert.equal(tail.media.length,2);
});
test('portable pin, supported MIME, explicit silent video, timeline limits and decoder readiness fail closed',()=>{
 for(const r of [[],[{...refs[0],sha256:null},refs[1]],[{...refs[0],type:'audio/ogg'},refs[1]],[{...refs[0],bytes:64*1024**2+1},refs[1]]])
  assert.throws(()=>planPortableLocalMedia({...project,mediaRefs:r}));
 for(const c of [{...clips[2],gain:1.1},{...clips[2],id:'voice'},{...clips[2],offset:-1},{...clips[2],duration:61}])
  assert.throws(()=>planPortableLocalMedia({...project,clips:[clips[0],clips[1],c]}));
 assert.throws(()=>planPortableLocalMedia({...project,assets:[]}));
 const noisy={id:'native-motion',kind:'scene',scene:'generated',track:2,start:0,offset:0,duration:.1,ir:createMotionScene('ui')};
 assert.throws(()=>planPortableLocalMedia({...project,clips:[...clips,noisy]}),/audible motion/);
 assert.equal(planPortableLocalMedia({...project,clips:[...clips,noisy],muted:[2]}).audio.length,2);
 const rv={key:'video',bytes:1,name:'sample.webm',type:'video/webm',sha256:'1'.repeat(64)},v={id:'video',kind:'video',track:0,start:.1,offset:14,duration:.1,gain:0,asset:'video'};
 const visual=planPortableLocalMedia({...project,clips:[...clips,v],mediaRefs:[...refs,rv]});
 assert.equal(visual.duration,.2);assert.equal(visual.frames,6);assert.deepEqual(visual.pictureClipIds,['caption','video']);
 assert.throws(()=>planPortableLocalMedia({...project,clips:[...clips,{...v,gain:1}],mediaRefs:[...refs,rv]}));
 assert.throws(()=>localAudioSpans(planPortableLocalMedia(project),new Map()));
 assert.throws(()=>localAudioSpans(planPortableLocalMedia(project),new Map([['voice',{sampleRate:44100,channels:1,samples:n}]])));
});
test('checks actual explicit source bytes before decoding; same-length corruption rejected',()=>{
 const p=planPortableLocalMedia(project);
 assert(verifyOfflineMediaBytes(p.media[0],a));assert(verifyOfflineMediaBytes(p.media[1],b));
 const tampered=Buffer.from(a);tampered[44]^=2;
 assert.throws(()=>verifyOfflineMediaBytes(p.media[0],tampered),/fingerprint/);
 assert.throws(()=>verifyOfflineMediaBytes(p.media[0],a.subarray(1)),/fingerprint/);
 assert.throws(()=>verifyOfflineMediaBytes(p.media[0],b),/fingerprint/);
});
test('actual tiny local FFmpeg mixed PCM matches frozen sample spans: offsets, gain, overlap, duplicated mono stereo, silent tail',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'alan-mix-golden-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const plan=planPortableLocalMedia(project);
 const files=[join(dir,'a.wav'),join(dir,'b.wav')];
 for(const [i,bytes] of [a,b].entries()){assert(verifyOfflineMediaBytes(plan.media[i],bytes));await writeFile(files[i],bytes)}
 const spans=localAudioSpans(plan,decoded);
 const expected=new Float32Array(plan.totalSamples*2);
 spans.forEach((s,k)=>{const bytes=[a,b][k];for(let i=0;i<s.length;i++){
  const x=bytes.readInt16LE(44+(s.offset+i)*2)/32768*s.gain;const j=(s.start+i)*2;
  expected[j]+=x;expected[j+1]+=x
 }});
 const filters=spans.map((s,i)=>'['+i+':a]aresample=48000,atrim=start_sample='+s.offset+':end_sample='+(s.offset+s.length)+',asetpts=PTS-STARTPTS,volume='+s.gain+',pan=stereo|c0=c0|c1=c0,adelay='+s.start+'S:all=1,apad=whole_len='+plan.totalSamples+',atrim=end_sample='+plan.totalSamples+'[s'+i+']');
 const result=execFileSync('ffmpeg',['-v','error','-protocol_whitelist','file','-f','wav','-i',files[0],'-protocol_whitelist','file','-f','wav','-i',files[1],'-filter_complex_threads','1','-filter_complex',filters.join(';')+';[s0][s1]amix=inputs=2:normalize=0:duration=longest[out]','-map','[out]','-ar','48000','-f','f32le','pipe:1'],{timeout:10000,maxBuffer:65536});
 assert.equal(result.length,expected.length*4);let error=0;
 for(let i=0;i<expected.length;i++)error=Math.max(error,Math.abs(result.readFloatLE(i*4)-expected[i]));
 assert(error<=1e-7,'PCM sample max error '+error);
 assert.equal(result.readFloatLE(0),0);assert.equal(result.readFloatLE((3360*2)*4),0);
 t.diagnostic('frames='+plan.frames+' samples per channel='+plan.totalSamples+' max PCM absolute error='+error);
});
