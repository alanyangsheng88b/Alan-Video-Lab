import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {portableRenderOptions,preparePortableRender,mixStagedPortableAudio,PORTABLE_MODE} from '../server/local-portable-render.mjs';
import {renderOptions} from '../server/local-narration.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const exporter=await readFile(new URL('../src/export.js',import.meta.url));
const s=Buffer.from('source'),r=(key,type)=>({key,bytes:s.length,name:key,type,sha256:sha(s)});
const video={id:'video',kind:'video',track:0,asset:'footage',gain:1,start:.1,offset:.1,duration:.1};
const text={id:'text',kind:'text',track:4,text:'verified',start:0,offset:0,duration:.2};
const audio={id:'audio',kind:'audio',track:5,asset:'voice',gain:.5,start:0,offset:0,duration:.2};
const p={projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,muted:[],clips:[video,text,audio],mediaRefs:[r('footage','video/webm'),r('voice','audio/wav')]};
const pins=['index.html','assets/editor-abc.js'].map(path=>({path,bytes:s.length,sha256:sha(s)}));
const inputs=[{key:'footage',file:'/tmp/footage.webm'},{key:'voice',file:'/tmp/voice.wav'}];
const b=Buffer.from(JSON.stringify(p));
const m={schema:'alan.local-portable-render.v1',projectSha256:sha(b),videoAudioPolicy:PORTABLE_MODE,exporterSourceSha256:sha(exporter),media:inputs,buildRoot:'/tmp/build',buildFiles:pins};
const withProject=(x,changes={})=>{const z=Buffer.from(JSON.stringify(x));return preparePortableRender(z,{...m,projectSha256:sha(z),...changes},exporter)};
test('legacy options preserved and opt-in is explicit, last, MP4/720 only; no silent narration coexistence',()=>{
 assert.deepEqual(renderOptions(['p.json','out.mp4']),{projectPath:'p.json',outputPath:'out.mp4',quality:'1080',format:'mp4',fps:undefined,wav:undefined});
 assert.equal(renderOptions(['p.json','out.mp4','720','mp4','60','--narration','voice.wav']).fps,60);
 const o=portableRenderOptions(['p.json','new.mp4','720','mp4','30','--portable-manifest','pins.json']);assert.equal(o.fps,30);assert(o.manifestPath.endsWith('/pins.json'));
 for(const bad of [['p','x.mp4','720'],['p','x.mp4','720','png','--portable-manifest','pins'],['p','x.mp4','1080','mp4','--portable-manifest','pins'],['p','x.mp4','720','--narration','x.wav','--portable-manifest','pins'],['p','x.mp4','720','--portable-manifest','pins','--portable-manifest','pins'],['p','x.mp4','720','--portable-manifest','https://example.invalid/m']])assert.throws(()=>portableRenderOptions(bad));
});
test('project immutable and all three clips copied; gain map explicitly declared and only visual video, active audio and media unchanged',()=>{
 const x=preparePortableRender(b,m,exporter);
 assert.equal(x.renderProject.clips[0].gain,0);assert.equal(x.renderProject.clips[2].gain,.5);
 assert.equal(x.plan.frames,6);assert.equal(x.plan.audio.length,1);assert.equal(x.plan.media.length,2);
 assert.deepEqual(x.receipt.videoGainMappings,[{clip:'video',from:1,to:0,authoredGainPresent:true}]);assert.equal(x.receipt.sourceProjectModified,false);
 const copied=structuredClone(x.renderProject);copied.clips[0].gain=1;assert.deepEqual(copied,JSON.parse(b));assert.equal(sha(b),m.projectSha256);
});
test('wrong project, no explicit opt-in and changed browser source refuse before any media access',()=>{
 for(const c of [{...m,projectSha256:'0'.repeat(64)},{...m,videoAudioPolicy:'include'},{...m,exporterSourceSha256:'1'.repeat(64)},{...m,unknown:1}])assert.throws(()=>preparePortableRender(b,c,exporter));
 assert.throws(()=>preparePortableRender(b,m,Buffer.concat([exporter,Buffer.from(' ')])),/pinned browser/);
});
test('missing, extra, duplicate, URI, traversal and malformed manifest file pairs fail',()=>{
 for(const media of [inputs.slice(0,1),[inputs[0],inputs[0]],[inputs[0],{...inputs[1],file:'/tmp/../secret'}],[inputs[0],{...inputs[1],file:'https://example.invalid/a'}],[inputs[0],{...inputs[1],file:'/tmp/a',url:'wrong'}],[inputs[0],{...inputs[1],key:'wrong'}]])
  assert.throws(()=>preparePortableRender(b,{...m,media},exporter),/map/);
});
test('unknown build filenames, private model paths, traversal, duplicate and missing entry refuse; no blind web root',()=>{
 for(const buildFiles of [[pins[1],pins[1]],[pins[0],{...pins[1],path:'../secret.js'}],[pins[0],{...pins[1],path:'models/private.glb'}],[pins[0],{...pins[1],path:'assets/a..js'}],[pins[0],{...pins[1],bytes:64*1024*1024}],[pins[0],{...pins[1],sha256:'bad'}],[pins[1],{...pins[1],path:'assets/x.js'}]])
  assert.throws(()=>preparePortableRender(b,{...m,buildFiles},exporter),/pin|index/);
 assert.throws(()=>preparePortableRender(b,{...m,buildRoot:'/tmp/../x'},exporter),/pins/);
});
test('unknown picture assets, audible motion, unsupported image, invalid gain and overlong projects reject',()=>{
 for(const x of [
  {...p,clips:[{...video,gain:2},text,audio]},
  {...p,clips:[{...video,kind:'image'},text,audio]},
  {...p,clips:[{...video,duration:13},text,audio]},
  {...p,clips:[{...video,kind:'scene',ir:{presenter:{asset:'alan-original'}}},text,audio]},
  {...p,clips:[{...video,kind:'scene',ir:{electronics:{}}},text,audio]},
  {...p,clips:[{...video,kind:'scene',ir:{motion:{}}},text,audio]}
 ])assert.throws(()=>withProject(x));
});
test('muted visual video is retained in render descriptor, not transformed or staged; no extra media mapping',()=>{
 const x=withProject({...p,muted:[0]},{media:[inputs[1]]});assert.deepEqual(x.receipt.videoGainMappings,[]);assert.equal(x.renderProject.clips[0].gain,1);assert.equal(x.plan.media.length,1);
});
test('shared actual PCM mixing uses exact spans, mono duplication and stereo channels, rejects clipping and invalid inputs',()=>{
 function floats(xs){const b=Buffer.alloc(xs.length*4);xs.forEach((x,i)=>b.writeFloatLE(x,i*4));return b}
 const decoded=new Map([['a',{sampleRate:48000,channels:1,samples:3,pcm:floats([.2,.4,.6])}],['b',{sampleRate:48000,channels:2,samples:2,pcm:floats([.2,-.2,.4,-.4])}]]);
 const stage={plan:{totalSamples:4},decoded,spans:[{key:'a',start:0,offset:1,length:2,gain:.5},{key:'b',start:1,offset:0,length:2,gain:.5}]};
 const x=mixStagedPortableAudio(stage),samples=Array.from({length:8},(_,i)=>x.bytes.readFloatLE(i*4));const expected=[.2,.2,.4,.2,.2,-.2,0,0];samples.forEach((a,i)=>assert(Math.abs(a-expected[i])<1e-7));
 assert.throws(()=>mixStagedPortableAudio({...stage,spans:[{...stage.spans[0],offset:5}]}),/span/);
 const clipped={...stage,spans:[...Array(4)].map(()=>({key:'a',start:0,offset:2,length:1,gain:1}))};assert.throws(()=>mixStagedPortableAudio(clipped),/clips/);
});
