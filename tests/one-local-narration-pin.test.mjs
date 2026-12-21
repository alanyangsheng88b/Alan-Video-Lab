import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {splitNarration,prepareWav,verifyNarrationPin,narrationFilter} from '../server/local-narration.mjs';
import {frameSamples,mixSpan} from '../src/browser-export-plan.mjs';

const visual={kind:'scene'};
const cue={id:'audio',asset:'cue-wav',kind:'audio',track:5,start:.02,offset:.01,duration:.04,gain:.5};
const rate=48000,samples=4800,duration=.1,fps=30;
function source(){
 const wav=Buffer.alloc(44+2*samples);
 wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);
 wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(2*samples,40);
 for(let i=0;i<samples;i++)wav.writeInt16LE(2*((i%200)-100),44+i*2);
 return wav;
}
const wav=source(),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const ref={key:cue.asset,bytes:wav.length,sha256:sha(wav),name:'tone.wav',type:'audio/wav'};
const executable=name=>{try{execFileSync(name,['-version'],{timeout:3000,stdio:'ignore'});return true}catch{return false}};
const mediaTools=executable('ffmpeg')&&executable('ffprobe');
const project={projectSchema:'alan.video-project.v2',clips:[visual,cue],mediaRefs:[ref]};

test('portable narration is bound to exact clip media ref; invalid/missing/unpinned refs fail closed',()=>{
 const p=splitNarration(project);
 assert.deepEqual(p.mediaPin,{bytes:ref.bytes,sha256:ref.sha256});
 assert.deepEqual(p.picture.clips,[visual]);assert.deepEqual(p.cue,cue);
 assert.deepEqual(splitNarration({...project,mediaRefs:[{...ref,type:'Audio/WAV'}]}).mediaPin,p.mediaPin);
 for(const refs of [[],[{...ref,sha256:null}],[{...ref,key:'other'}],[{...ref,type:'image/png'}],
  [{...ref,sha256:'z'.repeat(64)}],[{...ref,bytes:64*1024*1024+1}],[ref,ref]]){
  assert.throws(()=>splitNarration({...project,mediaRefs:refs}));
 }
 assert.throws(()=>splitNarration({projectSchema:project.projectSchema,clips:[visual,cue]}),/Portable narration/);
 // Existing raw legacy project contract is deliberately unchanged.
 assert.deepEqual(splitNarration({clips:[visual,cue]}),{picture:{clips:[visual]},cue});
 assert.equal(splitNarration({projectSchema:project.projectSchema,clips:[visual],mediaRefs:[]}).mediaPin,undefined);
});

test('pinned copied WAV rejects same-length different bytes and wrong size before encoding',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'alan-narration-pin-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const good=join(dir,'good.wav'),bad=join(dir,'bad.wav'),stage=join(dir,'stage');
 const modified=Buffer.from(wav);modified[44]^=2;
 await writeFile(good,wav);await writeFile(bad,modified);await mkdir(stage);
 const pin=splitNarration(project).mediaPin,signal=new AbortController().signal;
 await verifyNarrationPin(good,pin,signal);
 await assert.rejects(verifyNarrationPin(bad,pin,signal),/fingerprint/);
 await assert.rejects(verifyNarrationPin(good,{...pin,bytes:pin.bytes+1},signal),/fingerprint/);
 await assert.rejects(prepareWav(bad,stage,signal,pin),/fingerprint/);
 if(mediaTools){const pinned=await prepareWav(good,stage,signal,pin);
  assert.equal(pinned.duration,duration);
  assert.equal(sha(await readFile(pinned.file)),pin.sha256);
 }
});

test('tiny real FFmpeg PCM golden: pinned clip follows browser sample span, source trim/gain/delay and frame-clock padding',{skip:mediaTools?false:'FFmpeg/ffprobe not available; real PCM verification requires both'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'alan-narration-golden-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const input=join(dir,'source.wav'),stage=join(dir,'stage');await writeFile(input,wav);await mkdir(stage);
 const {cue,mediaPin}=splitNarration(project);
 const prepared=await prepareWav(input,stage,new AbortController().signal,mediaPin);
 const span=mixSpan(cue,samples,frameSamples(duration,fps));
 const expected=Buffer.alloc(frameSamples(duration,fps)*2);
 for(let i=0;i<span.length;i++)expected.writeInt16LE(wav.readInt16LE(44+(span.offset+i)*2)*span.gain,(span.start+i)*2);
 const actual=execFileSync('ffmpeg',['-v','error','-i',prepared.file,'-af',narrationFilter(cue,prepared.duration,duration,fps),
  '-ac','1','-ar',String(rate),'-f','s16le','pipe:1'],{timeout:10000,maxBuffer:65536});
 assert.deepEqual(actual,expected);
 assert.equal(actual.length,9600);assert.equal(span.start,960);assert.equal(span.offset,480);assert.equal(span.length,1920);
});
