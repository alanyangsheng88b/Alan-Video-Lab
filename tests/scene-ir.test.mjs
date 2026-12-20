import test from 'node:test';import assert from 'node:assert/strict';import {validateScene,sample,sourceModule,bezierEase} from '../src/scene-ir.mjs';
export const fixture=()=>({version:1,title:'SAR ADC 逐次逼近',duration:2,background:'#081326',camera:{position:[4,3,7],target:[0,0,0],fov:40},objects:[{id:'dac',name:'DAC 试探位',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#34d399',opacity:1,metalness:.2,roughness:.5}],tracks:[{object:'dac',property:'position',keys:[{time:0,value:[0,0,0]},{time:2,value:[2,0,0]}]}],captions:[{start:0,end:2,text:'试探位比较'}],signals:[{name:'归一化 DAC',color:'#38bdf8',samples:[{time:0,value:.5},{time:2,value:.75}]}],review:['理想化逐次逼近过程，非真实器件时序']});
test('arbitrary scene validates and deterministic sampling',()=>{const s=validateScene(fixture());assert.deepEqual(sample(s.tracks[0].keys,1),[1,0,0]);assert.deepEqual(sample(s.tracks[0].keys,0),[0,0,0]);assert.match(sourceModule(s),/makeGeneratedRuntime/)});
test('reject executable fields, external assets, excessive geometry and invalid tracks',()=>{for(const alter of [s=>s.script='fetch("https://example.com")',s=>s.objects[0].url='https://example.com',s=>s.objects[0].shape='custom',s=>s.objects[0].scale=[1e8,1,1],s=>s.tracks[0].object='missing',s=>s.tracks[0].keys.reverse(),s=>s.objects=Array(101).fill(s.objects[0]),s=>s.objects[0].position[0]=Infinity]){const s=fixture();alter(s);assert.throws(()=>validateScene(s),/Scene IR/)}}); 

import {ganScene,inspectFrame,taskText} from '../src/procedural.mjs';
test('V1.2 procedural GaN deterministic, validates and scrubs in any order',()=>{
 const scene=ganScene(42);assert.deepEqual(scene,ganScene(42));assert.notDeepEqual(scene,ganScene(43));assert.deepEqual(validateScene(scene),scene);assert.equal(scene.duration,30);assert.equal(scene.objects.length,44);assert.equal(scene.tracks.length,74);
 const f=inspectFrame(scene,12);assert.equal(f.signals[0].value,1);assert.equal(inspectFrame(scene,0).signals[0].value,0);assert.deepEqual(inspectFrame(scene,12),f);assert.ok(f.events.includes(9));assert.match(taskText('修改镜头',scene),/修改镜头/);
});

import {objectCode} from '../src/object-code.mjs';
test('stable nonzero object codes independent of ordering',()=>{const ids=ganScene().objects.map(o=>o.id),codes=ids.map(objectCode);assert.equal(new Set(codes).size,ids.length);assert.ok(codes.every(n=>n>0&&n<=0xffffff));assert.deepEqual(ids.slice().reverse().map(objectCode),codes.slice().reverse())});

import {evaluateObjects} from '../src/scene-ir.mjs';
import {rigScene} from '../src/procedural.mjs';
test('IR v2 hierarchy, bounded geometry and deterministic operators',()=>{
 const s=rigScene();assert.equal(s.version,2);assert.deepEqual(validateScene(s),s);
 assert.equal(s.objects.find(o=>o.id==='elbow').parent,'shoulder');
 const pose=evaluateObjects(s,3);assert.notEqual(pose.get('elbow').rotation[2],0);evaluateObjects(s,7);assert.deepEqual(evaluateObjects(s,3),pose);
 for(const modify of [n=>n.objects.find(o=>o.id==='shoulder').parent='elbow',n=>n.objects[0].parent='missing',n=>n.operators[0].frequency=999,n=>n.objects.find(o=>o.id==='guide').geometry.segments=10000,n=>n.operators[0].script='eval(1)']){const n=structuredClone(s);modify(n);assert.throws(()=>validateScene(n),/Scene IR/)}
});

import {twoBone,fabrik,dynamicsScene,physicsAt} from '../src/dynamics.mjs';
import {evaluateFrame} from '../src/scene-ir.mjs';
test('two bone analytic reachability, pole and length',()=>{const s=twoBone([0,0,0],[1,1,0],[0,0,1],[1,1]);assert.ok(s.error<1e-9);assert.ok(s.points[1][2]>0);assert.ok(Math.abs(Math.hypot(...s.points[1])-1)<1e-9);assert.equal(twoBone([0,0,0],[4,0,0],[0,1,0],[1,1]).error,2)});
test('FABRIK converges and maintains segment lengths',()=>{const s=fabrik([[0,0,0],[1,0,0],[1,1,0]],[1.1,.7,.2],[1,1]);assert.ok(s.error<.0001);for(let i=0;i<2;i++)assert.ok(Math.abs(Math.hypot(...s.points[i+1].map((v,j)=>v-s.points[i][j]))-1)<1e-8)});
test('XPBD deterministic scrub, pinned particles and finite energy',()=>{const ir=validateScene(dynamicsScene('xpbd'));const s=physicsAt(ir,3);physicsAt(ir,9);assert.deepEqual(physicsAt(ir,3),s);assert.deepEqual(s.positions[0],ir.objects[0].position);assert.ok(Number.isFinite(s.diagnostics.kineticEnergy));assert.ok(s.diagnostics.maxConstraintError<1);assert.deepEqual(evaluateFrame(ir,3),evaluateFrame(validateScene(structuredClone(ir)),3));});
test('dynamics schema round trip and rejects unsafe/invalid inputs',()=>{const ir=validateScene(dynamicsScene('two-bone'));assert.deepEqual(validateScene(ir),ir);assert.ok(evaluateFrame(ir,3).dynamics.ik.error<1e-8);for(const edit of [s=>s.ik.script='eval(1)',s=>s.ik.target='missing',s=>s.ik.lengths[0]=0]){const s=structuredClone(ir);edit(s);assert.throws(()=>validateScene(s),/Scene IR/)}const p=dynamicsScene('xpbd');p.physics.iterations=999;assert.throws(()=>validateScene(p),/Scene IR/)});

import {ganCinemaProject} from '../src/gan-cinema.mjs';
test('60 second storyboard has continuous editable clips, real IR and diagnostics',()=>{const p=ganCinemaProject();assert.deepEqual(p,ganCinemaProject());let end=0;for(const c of p.clips){assert.equal(c.start,end);assert.ok(c.offset+c.duration<=c.ir.duration);assert.deepEqual(validateScene(c.ir),c.ir);end+=c.duration}assert.equal(end,60);assert.ok(p.clips.some(c=>c.inspect&&c.ir.ik));assert.ok(p.clips.some(c=>c.inspect&&c.ir.physics));assert.deepEqual(p.clips.filter(c=>['normal','depth','id','ink'].includes(c.style)).map(c=>c.style),['normal','depth','id','ink']);const ir=dynamicsScene('two-bone');delete ir.ik.links;const n=validateScene(ir);assert.deepEqual(validateScene(n),n)});

import {presenterScene} from '../src/presenter-scene.mjs';
test('presenter uses only authorized asset and editable target; included in cinema',()=>{const ir=presenterScene();assert.deepEqual(validateScene(ir),ir);assert.equal(ir.presenter.asset,'alan-original');assert.ok(ir.tracks.some(t=>t.object===ir.presenter.target));assert.ok(ganCinemaProject().clips.some(c=>c.ir.presenter?.asset==='alan-original'));for(const edit of [s=>s.presenter.asset='https://example.com/model.glb',s=>s.presenter.target='missing',s=>s.presenter.height=100]){const bad=structuredClone(ir);edit(bad);assert.throws(()=>validateScene(bad),/Scene IR/)}});

test('presenter motion and limb targets are validated and survive serialization',()=>{const ir=presenterScene('walk');assert.equal(ir.presenter.motion,'walk');assert.deepEqual(validateScene(ir),ir);const point=presenterScene();assert.equal(point.presenter.targets.RightHand,'rightTarget');for(const edit of [s=>s.presenter.motion='arbitrary',s=>s.presenter.targets.LeftFoot='missing',s=>s.presenter.targets.Neck='pointTarget']){const bad=structuredClone(point);edit(bad);assert.throws(()=>validateScene(bad),/Scene IR/)}});

test('cinema retains independent IK diagnostics and skinned role in each geometry pass',()=>{const p=ganCinemaProject();assert.ok(p.clips.some(c=>c.ir.presenter&&c.inspect));assert.ok(p.clips.some(c=>c.ir.ik&&c.inspect));for(const mode of ['normal','depth','id'])assert.ok(p.clips.some(c=>c.style===mode&&c.ir.presenter));});

import {initialMotion,advanceMotion,validateTake,sampleTake,authorMotion,concatenateMotion,motionBlend,MOTION_LIBRARY,stanceAnchor} from '../src/motion-controller.mjs';
test('recorded Alan take has bounded movement, deterministic seeking and strict validation',()=>{
 const frames=[initialMotion()];for(let i=0;i<25;i++)frames.push(advanceMotion(frames.at(-1),{up:true,run:true}));
 frames.push(advanceMotion(frames.at(-1),{action:'wave'}));
 assert.equal(frames.at(-1).mode,'wave');assert.ok(frames.every(f=>f.position[2]>=-1.05));
 const clean=validateTake(frames,10);assert.deepEqual(clean,frames);
 const pose=sampleTake(clean,.15);sampleTake(clean,2.6);assert.deepEqual(sampleTake(clean,.15),pose);
 assert.throws(()=>validateTake([{...frames[0],script:'eval(1)'}],10),/Scene IR/);
 assert.throws(()=>validateTake([frames[0],frames[0]],10),/Scene IR/);
 assert.throws(()=>validateTake([{...frames[0],yaw:Infinity}],10),/Scene IR/);
});

test('analog movement preserves partial speed and normalized diagonal bounds',()=>{const origin=initialMotion(),half=advanceMotion(origin,{x:.5}),full=advanceMotion(origin,{x:1}),diagonal=advanceMotion(origin,{x:1,z:1});assert.ok(Math.abs((half.position[0]-origin.position[0])*2-(full.position[0]-origin.position[0]))<1e-9);assert.ok(Math.abs(Math.hypot(diagonal.position[0]-origin.position[0],diagonal.position[2]-origin.position[2])-.085)<1e-9);assert.equal(advanceMotion(origin,{x:NaN,z:Infinity}).mode,'idle')});

test('Alpha 5 pelvis and head targets survive validated Scene IR roundtrip',()=>{
 const ir=presenterScene();ir.presenter.targets.Hips='pointTarget';ir.presenter.targets.Head='rightTarget';
 const checked=validateScene(ir);assert.equal(checked.presenter.targets.Hips,'pointTarget');assert.equal(checked.presenter.targets.Head,'rightTarget');
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(checked))),checked);
 ir.presenter.targets.Head='nonexistent';assert.throws(()=>validateScene(ir),/Scene IR/);
});
test('Alpha 5 authored motion assets and skeletal transition are deterministic',()=>{
 for(const {id} of MOTION_LIBRARY){const take=authorMotion(id);assert.equal(take[0].time,0);assert.deepEqual(validateTake(take,2),take);assert.deepEqual(authorMotion(id),take)}
 const a=authorMotion('walk'),b=authorMotion('wave'),combined=concatenateMotion(a,b);
 assert.deepEqual(combined[a.length].position,a.at(-1).position);
 assert.equal(combined[a.length].mode,'wave');
 assert.equal(motionBlend(combined,combined[a.length].time).weight,0);
 assert.ok(motionBlend(combined,combined[a.length].time+.15).weight>0);
 assert.deepEqual(validateTake(combined,combined.at(-1).time),combined);
});

test('Pro camera, interpolation and blend duration survive project validation',()=>{
 const ir=presenterScene();ir.camera.follow='compose';ir.presenter.blendDuration=.7;ir.tracks[0].keys[0].ease='smooth';
 const checked=validateScene(ir);assert.equal(checked.camera.follow,'compose');assert.equal(checked.presenter.blendDuration,.7);assert.equal(checked.tracks[0].keys[0].ease,'smooth');
 assert.equal(sample([{time:0,value:0,ease:'smooth'},{time:1,value:1}],.25),.15625);
 assert.equal(sample([{time:0,value:0,ease:'hold'},{time:1,value:1}],.9),0);
 assert.throws(()=>validateScene({...ir,camera:{...ir.camera,follow:'invalid'}}),/Scene IR/);
});
test('Pro support foot anchors use the same authored stance start on seek',()=>{
 const f=authorMotion('walk');const a=stanceAnchor(f,.2),b=stanceAnchor(f,.4);
 assert.deepEqual(a,b);assert.equal(stanceAnchor(f,.8),null);
 const mixed=concatenateMotion(f,authorMotion('explain'));const start=mixed[f.length].time;
 assert.ok(motionBlend(mixed,start+.4,.7));assert.equal(motionBlend(mixed,start+.8,.7),null);
});

test('Bezier handle validation and per-bone rotation keys survive round trip',()=>{
 const ir=presenterScene();ir.tracks[0].keys[0].ease='bezier';ir.tracks[0].keys[0].bezier=[.2,0,.8,1];ir.presenter.boneTracks=[{bone:'Head',keys:[{time:0,value:[0,0,0],ease:'bezier',bezier:[.1,.2,.6,1]},{time:1,value:[0,.5,0]}]}];
 const saved=validateScene(ir);assert.deepEqual(validateScene(JSON.parse(JSON.stringify(saved))),saved);
 assert.ok(Math.abs(bezierEase(.5,[.2,0,.8,1])-.5)<1e-6);assert.ok(Math.abs(bezierEase(.25,[.3,.3,.7,.7])-.25)<1e-6);assert.notEqual(sample(saved.presenter.boneTracks[0].keys,.25)[1],.125);
 const bad=structuredClone(ir);bad.tracks[0].keys[0].bezier=[.9,0,.1,1];assert.throws(()=>validateScene(bad),/Scene IR/);
});

test('NLA pose weights, free tangents and camera recording round trip',()=>{
 const ir=presenterScene();ir.presenter.ikWeight=.35;ir.presenter.footLock=.8;ir.presenter.cameraOrbit=[{time:0,value:[0,0,1]},{time:2,value:[.6,-.2,.8]}];
 ir.presenter.boneTracks=[{bone:'LeftArm',keys:[{time:0,value:[0,0,0],ease:'bezier',bezier:[.2,1.8,.8,1.8]},{time:2,value:[0,.4,0]}]}];
 const checked=validateScene(ir);assert.deepEqual(validateScene(JSON.parse(JSON.stringify(checked))),checked);
 assert.ok(sample(checked.presenter.boneTracks[0].keys,1)[1]>.4);
 assert.deepEqual(sample(checked.presenter.cameraOrbit,1),[.3,-.1,.9]);
 assert.throws(()=>validateScene({...ir,presenter:{...ir.presenter,ikWeight:1.1}}),/Scene IR/);
 assert.throws(()=>validateScene({...ir,presenter:{...ir.presenter,cameraOrbit:[{time:0,value:[0,0,0]}]}}),/Scene IR/);
});

import {planNarration,directorTake,weightAt,extractTake} from '../src/animation-director.mjs';
import {phaseAnchor} from '../src/motion-controller.mjs';
test('director matches scene objects, limits duration and creates validated editable shots',()=>{
 const scene=presenterScene('walk');const plan=planNarration('大家好！我们看看栅极。为什么需要电压？最后总结。',scene.objects,20);
 assert.deepEqual(plan.shots.map(s=>s.motion),['wave','point','think','show']);
 assert.equal(plan.shots[1].target.id,'gate');
 const shot=directorTake(scene,plan.shots[1]);assert.equal(shot.presenter.take[0].mode,'point');
 assert.deepEqual(shot.objects.find(o=>o.id===shot.presenter.target).position,plan.shots[1].target.position);
 assert.equal(shot.presenter.cameraOrbit.length,2);assert.deepEqual(validateScene(shot),shot);
 assert.ok(planNarration('大家好！我们看看栅极。为什么需要电压？',scene.objects,2).truncated);
});
test('per-axis curve, keyframed NLA weight and transition use actual sampled values',()=>{
 const ir=presenterScene();ir.presenter.boneTracks=[{bone:'Head',keys:[{time:0,value:[0,0,0],axisBezier:[[.2,1.8,.8,1.8],null,[.2,0,.8,0]]},{time:2,value:[.4,.4,.4]}]}];
 const checked=validateScene(ir),v=sample(checked.presenter.boneTracks[0].keys,1);assert.ok(v[0]>.4);assert.equal(v[1],.2);assert.ok(v[2]<.2);assert.deepEqual(validateScene(checked),checked);
 assert.equal(weightAt({weight:.8,blendIn:0,blendOut:0,weightKeys:[{time:0,value:0},{time:2,value:1}]},1,2),.4);
 assert.ok(weightAt({weight:1,blendIn:1,blendOut:0,transition:[.2,0,.8,0]},.5,2)<.5);
});
test('extract editable time range and preserve distinct locomotion anchors',()=>{
 const ir=presenterScene('walk');ir.presenter.take=authorMotion('walk',{duration:4});ir.presenter.cameraOrbit=[{time:0,value:[0,0,1]},{time:4,value:[.4,0,.8]}];const out=extractTake(ir,1,3);
 assert.equal(out.duration,2);assert.equal(out.presenter.take[0].time,0);assert.equal(out.presenter.take.at(-1).time,2);assert.equal(out.presenter.cameraOrbit[0].value[0],.1);
 const a=phaseAnchor(ir.presenter.take,.8),b=phaseAnchor(ir.presenter.take,.8,0,true);assert.ok(b.time>a.time);
});

import {ELECTRONICS,electronicsScene,classifyTopic} from '../src/electronics-library.mjs';
import {createScienceFilm,speechEnvelope} from '../src/science-film.mjs';
test('all six electronics families generate independently editable geometry',()=>{
 for(const [kind] of ELECTRONICS){const s=electronicsScene(kind,{duration:12,section:.65,explode:.8});assert.equal(s.duration,12);assert.ok(s.objects.length>=5);assert.deepEqual(validateScene(s),s)}
 assert.equal(classifyTopic('碳化硅 MOSFET'),'sic');assert.equal(classifyTopic('SAR ADC 逐次逼近'),'adc');
});
test('one-line GaN production has exact editable 60s timeline, 8 shots and face cues',()=>{
 const p=createScienceFilm('制作60秒的氮化镓 GaN 科普视频');assert.equal(p.duration,60);assert.equal(p.narration.length,8);
 assert.equal(p.clips.filter(c=>c.track===7).length,8);assert.equal(p.clips.filter(c=>c.track===4).length,8);
 assert.equal(p.clips.filter(c=>c.track===1).length,1);assert.equal(p.narration.at(-1).end,60);
 for(let i=0;i<p.narration.length;i++)assert.equal(p.narration[i].start,i?p.narration[i-1].end:0);
 for(const c of p.clips.filter(c=>c.ir))assert.deepEqual(validateScene(c.ir),c.ir);
 assert.equal(p.clips[0].ir.cinema.shadow,true);assert.ok(p.clips[0].ir.objects.some(o=>o.id==='pgan'));
 const actor=p.clips.find(c=>c.track===7);assert.ok(actor.ir.presenter.face.speech.length>5);assert.equal(speechEnvelope('你好！',2).at(-1).time,2);
 const sub=extractTake(actor.ir,1,3);assert.equal(sub.duration,2);assert.ok(sub.presenter.face.speech.every(k=>k.time<=2));
});

test('31s GaN scene and film keep terminal samples inside the declared interval',()=>{
 const scene=electronicsScene('gan',{duration:31,section:.72});
 assert.equal(scene.captions.at(-1).end,31);
 const ir=createScienceFilm('31 秒氮化镓',{duration:31}).clips[0].ir;
 assert.equal(ir.electrical.gate.at(-1).time,31);
 assert.deepEqual(ir,validateScene(ir));
});
test('local science films fit complete Chinese cues to all six topics and 55 durations',()=>{
 for(const [kind,prompt] of ELECTRONICS){
  for(let duration=6;duration<=60;duration++){
   const p=createScienceFilm(prompt,{duration}),actors=p.clips.filter(c=>c.track===7);
   assert.equal(p.kind,kind);assert.equal(p.duration,duration);
   assert.equal(p.clips[0].ir.duration,duration);
   assert.equal(actors.length,p.narration.length);
   assert.deepEqual(narrationCues(p.clips),p.narration);
   let at=0;
   for(const [i,cue] of p.narration.entries()){
    const actor=actors[i],span=cue.end-cue.start;
    assert.equal(cue.start,at);assert.equal(actor.start,at);
    assert.equal(actor.duration,span);assert.equal(actor.ir.duration,span);
    assert.equal(actor.ir.presenter.face.visemes.at(-1).time,span);
    assert.equal(actor.ir.presenter.face.speech.at(-1).time,span);
    assert.match(cue.text,/[。！？]$/);
    assert.ok(cue.text.length<=span*6,kind+' '+duration+'s: '+cue.text+' in '+span+'s');
    at=cue.end;
   }
   assert.equal(at,duration);
  }
 }
});
test('short GaN storyboard explains switching, not only a greeting',()=>{
 const p=createScienceFilm('做一条氮化镓短片',{duration:10});
 assert.match(p.narration.map(x=>x.text).join(''),/栅/);
 assert.ok(p.narration.length<8);
});

test('GaN camera keeps the speaker beside the device and above signal plots',async()=>{
 const {PerspectiveCamera,Vector3,Spherical}=await import('three');
 for(const ratio of ['16:9','4:3','1:1','9:16']){
  const {clips}=createScienceFilm('氮化镓',{duration:60,ratio}),ir=clips[0].ir;
  const [w,h]=ratio.split(':').map(Number),cam=new PerspectiveCamera(ir.camera.fov,w/h,.01,100);
  const target=new Vector3(...ir.camera.target);
  const path=ir.tracks.find(tr=>tr.object==='@camera'&&tr.property==='position');
  assert.equal(ir.labels.length,7);
  for(let t=0;t<60;t+=.5){
   const actor=clips.find(c=>c.track===7&&c.start<=t&&t<c.start+c.duration);
   const p=actor.ir.presenter,[yaw,pitch,zoom]=sample(p.cameraOrbit,t-actor.start);
   const view=new Spherical().setFromVector3(new Vector3(...sample(path.keys,t)).sub(target));
   view.theta+=yaw;view.phi+=pitch;view.radius*=zoom;
   cam.position.copy(target).add(new Vector3().setFromSpherical(view));
   cam.lookAt(target);cam.updateMatrixWorld();
   const feet=new Vector3(...p.position),head=feet.clone().add(new Vector3(0,p.height,0));
   const screen=v=>v.clone().project(cam).multiply(new Vector3(.5,-.5,1)).add(new Vector3(.5,.5,0));
   const nearEdge=screen(new Vector3(-4,0,1.44));
   assert.ok(screen(head).x>.08&&screen(feet).x+.08<nearEdge.x,ratio+' occluded at '+t);
   assert.ok(screen(head).y>.32&&screen(feet).y<.6,ratio+' outside safe height at '+t);
   const facing=Math.atan2(cam.position.x-feet.x,cam.position.z-feet.z);
   assert.ok(p.take.every(frame=>Math.abs(frame.yaw-facing)<.35),ratio+' facing away at '+t);
  }
 }
});

import {compileFilm} from '../src/film-director.mjs';
import {visemeTimeline,syllableVisemes} from '../src/facial-rig.mjs';
import {electricalAt} from '../src/electrical-state.mjs';

import {synthesizeVoice} from '../server/minimax-voice.mjs';
test('open-topic LLM film schema compiles novel geometry and exact independent tracks',()=>{
 const p=compileFilm({title:'任意主题',shots:[{duration:2,narration:'比较器试探位',motion:'point',target:'dac',scene:fixture()}]},2,'4:3',60);assert.equal(p.ratio,'4:3');assert.equal(p.fps,60);assert.equal(p.source,'llm');assert.deepEqual(p.clips.map(c=>c.track),[1,7,4]);assert.equal(p.clips[0].ir.objects[0].id,'dac');assert.ok(p.clips[1].ir.presenter.face.visemes.length>2);
 assert.throws(()=>compileFilm({title:'invalid',shots:[{duration:2,narration:'test',motion:'point',target:'missing',scene:fixture()}]},2),/Film IR/);
});
test('Mandarin visemes map labials and independently timed vowels',()=>{
 assert.deepEqual(syllableVisemes('ma'),['mbp','aa']);assert.deepEqual(syllableVisemes('fu'),['fv','ou']);assert.deepEqual(syllableVisemes('ni'),['ee']);
 const v=visemeTimeline('',2,[{text:'妈',start:.4,end:1.4}]);assert.ok(v.some(k=>k.value[4]>0&&k.time>=.4));assert.ok(v.some(k=>k.value[0]>0));assert.equal(v.at(-1).time,2);
});
test('GaN electrical state drives current, field and carriers from the same normalized gate',()=>{
 const p=createScienceFilm('GaN',{duration:60,ratio:'4:3',fps:60}),ir=p.clips[0].ir,e=ir.electrical;
 assert.equal(p.fps,60);assert.equal(electricalAt(e,20).current,0);assert.equal(electricalAt(e,32).current,e.drain);assert.equal(electricalAt(e,32).blockingField,0);
 const off=evaluateObjects(ir,20),on=evaluateObjects(ir,32);assert.ok(on.get(e.channel).opacity>off.get(e.channel).opacity);assert.ok(on.get(e.path[0]).opacity>off.get(e.path[0]).opacity);assert.ok(on.get(e.field[0]).opacity<off.get(e.field[0]).opacity);
 assert.deepEqual(evaluateObjects(ir,21).get(e.carriers[0]).position,off.get(e.carriers[0]).position);assert.equal(ir.signals[1].samples.find(k=>k.time===30).value,e.drain);assert.deepEqual(validateScene(ir),ir);
});
test('MiniMax voice adapter sends custom voice id and accepts only successful hex payload',async()=>{
 let sent;const mock=async(url,req)=>{
  if(url.endsWith('/get_voice'))return Response.json({base_resp:{status_code:0},voice_cloning:[{voice_id:'authorized-alan'}]});
  sent={url,body:JSON.parse(req.body),authorization:req.headers.Authorization};return new Response(JSON.stringify({base_resp:{status_code:0},data:{audio:'494433'},extra_info:{audio_length:1200}}),{status:200})};const out=await synthesizeVoice('测试',{key:'test-key',voiceId:'authorized-alan',model:'speech-2.8-hd',region:'global',paidEnabled:true},undefined,mock);assert.equal(sent.body.voice_setting.voice_id,'authorized-alan');assert.equal(sent.body.subtitle_type,'word');assert.equal(out.audio.toString(),'ID3');assert.equal(out.duration,1.2);assert.equal(sent.authorization,'Bearer test-key');
 await assert.rejects(synthesizeVoice('测试',{key:'',voiceId:''},undefined,mock),/Configure/);
});

import {naturalMotion,fingerCurl} from '../src/natural-motion.mjs';
test('Alan 3D reference gait is deterministic and reciprocal with mode-specific hand shapes',()=>{
 const a=naturalMotion('run',.25,1),b=naturalMotion('run',.75,2);
 assert.equal(a.arms.Left.hand,'run');assert.ok(a.arms.Left.forward<a.arms.Right.forward);assert.ok(b.arms.Left.forward>b.arms.Right.forward);
 assert.ok(a.arms.Left.bend>naturalMotion('walk',.25,1).arms.Left.bend);
 assert.ok(fingerCurl('run','Middle',2)>fingerCurl('relax','Middle',2));
 assert.ok(fingerCurl('point','Ring',2)>fingerCurl('point','Index',2)*10);
 assert.ok(naturalMotion('wave',0,.9,.9).arms.Left.lower<naturalMotion('idle',0,.9).arms.Left.lower);
 assert.equal(naturalMotion('wave',0,0,0).arms.Left.lower,naturalMotion('idle',0,0).arms.Left.lower);
 assert.deepEqual(naturalMotion('run',.25,1),a);
});

test('running support is shorter than walking and gestures ease from relaxed posture',()=>{
 const run=authorMotion('run',{duration:3});const walk=authorMotion('walk',{duration:3});
 assert.ok(run.at(-1).position[2]>walk.at(-1).position[2]);assert.ok(run.at(-1).phase/walk.at(-1).phase<1.5);
 assert.equal(naturalMotion('point',0,0,0,2).gestureWeight,0);assert.equal(naturalMotion('point',0,1,1,2).gestureWeight,1);assert.equal(naturalMotion('point',0,2,2,2).gestureWeight,0);
});

import {HAND_POSES,HAND_ACTIONS} from '../src/natural-motion.mjs';
import {naturalPerformanceTake} from '../src/motion-controller.mjs';
test('Alpha 9 hand profiles and 30 second continuous deterministic take',()=>{
 for(const style of HAND_POSES)for(const digit of ['Thumb','Index','Middle','Ring','Pinky'])for(let j=1;j<=3;j++){const v=fingerCurl(style,digit,j);assert.ok(Number.isFinite(v)&&v>=0&&v<=1.5)}
 assert.ok(fingerCurl('fist','Index',2)>fingerCurl('open','Index',2));
 assert.ok(fingerCurl('number3','Ring',2)<fingerCurl('number3','Pinky',2));
 for(const mode of HAND_ACTIONS)assert.equal(authorMotion(mode)[0].mode,mode);
 const take=naturalPerformanceTake();assert.equal(take.length,301);assert.equal(take.at(-1).time,30);assert.deepEqual(take,naturalPerformanceTake());assert.deepEqual(validateTake(take,30),take);
 for(let i=1;i<take.length;i++)assert.ok(Math.hypot(...take[i].position.map((v,j)=>v-take[i-1].position[j]))<.2);
});

import {customFingerCurl,sphereCorrection} from '../src/natural-motion.mjs';
test('Alpha 9 optional finger controls and bounded collision proxy validate',()=>{
 assert.equal(customFingerCurl('show','Index',2,[0,1,0,0,0]),fingerCurl('fist','Index',2));
 assert.deepEqual(sphereCorrection([0,0,0],[0,0,0],1),[0,0,1]);
 assert.deepEqual(sphereCorrection([2,0,0],[0,0,0],1),[2,0,0]);
 const ir=presenterScene('walk');ir.presenter.handPose={Left:{style:'pinch',weight:.8,digits:[.2,.5,.1,.1,.1]}};ir.presenter.collisionStrength=.7;
 assert.deepEqual(validateScene(ir),ir);ir.presenter.handPose.Left.digits[0]=2;assert.throws(()=>validateScene(ir),/Scene IR/);
});

import {handChannel,capsuleCorrection,gazeWeight} from '../src/natural-motion.mjs';
test('Alpha 9.1 independent hand channels sample smoothly and validate',()=>{
 const ir=presenterScene('walk');ir.presenter.handTracks={Left:[{time:0,value:handChannel('open'),ease:'smooth'},{time:2,value:handChannel('fist')}]};
 assert.deepEqual(validateScene(ir),ir);const mid=sample(ir.presenter.handTracks.Left,1);assert.ok(mid[1]>.4&&mid[1]<.6);assert.equal(mid[5],1);
 assert.deepEqual(capsuleCorrection([0,1,0],[0,0,0],[0,2,0],.5),[0,1,.5]);assert.deepEqual(capsuleCorrection([1,1,0],[0,0,0],[0,2,0],.5),[1,1,0]);assert.ok(gazeWeight('point',1)>gazeWeight('idle',1));
 const bad=structuredClone(ir);bad.presenter.handTracks.Left[1].value[5]=2;assert.throws(()=>validateScene(bad),/Scene IR/);
});

import {naturalPerformanceProject} from '../src/natural-performance.mjs';
test('production natural performance project is valid and exactly 30s / 4:3 / 60fps',()=>{
 const p=naturalPerformanceProject();assert.equal(p.ratio,'4:3');assert.equal(p.fps,60);assert.equal(p.clips[0].duration,30);assert.deepEqual(validateScene(p.clips[0].ir),p.clips[0].ir);assert.deepEqual(naturalPerformanceProject(),p);
});

import {mergeCueKeys} from '../src/facial-rig.mjs';
test('separate narration cues merge at actor-local offsets without deleting earlier cues',()=>{
 const first=mergeCueKeys([], [{time:0,value:0},{time:.5,value:.8},{time:1,value:0}],2,10,0);
 const second=mergeCueKeys(first,[{time:0,value:0},{time:.5,value:.6},{time:1,value:0}],5,10,0);
 assert.equal(sample(second,2.5),.8);assert.equal(sample(second,5.5),.6);assert.equal(second.at(-1).time,10);
 assert.equal(planNarration('捏取器件。双手托举。',[],10).shots[0].motion,'pinch');
});

import {narrationCues,applyNarrationCue} from '../src/narration-cues.mjs';
test('Alpha 9.2 ten narration cues share one continuous actor without overwriting earlier cues',()=>{
 const p=naturalPerformanceProject(),cues=narrationCues(p.clips),actor=p.clips[0];
 assert.equal(cues.length,10);assert.equal(cues[0].start,0);assert.equal(cues.at(-1).end,30);
 const speech=[{time:0,value:0},{time:1,value:.7},{time:3,value:0}],vis=[{time:0,value:[0,0,0,0,0,0]},{time:1,value:[.8,0,0,0,0,0]},{time:3,value:[0,0,0,0,0,0]}];
 for(const cue of cues)applyNarrationCue(p.clips,cue,speech,vis);
 const face=validateScene(actor.ir).presenter.face;
 for(const t of [1,4,7,10,13,16,19,22,25,28]){assert.equal(face.speech.find(k=>k.time===t)?.value,.7);assert.equal(face.visemes.find(k=>k.time===t)?.value[0],.8)}
 assert.equal(face.speech.at(-1).time,30);
});
test('Narration clips respect trim offsets and explicit caption precedence',()=>{
 const p=naturalPerformanceProject(),a=p.clips[0];a.start=5;a.duration=4;a.offset=3;
 const cues=narrationCues(p.clips);assert.equal(cues[0].start,5);assert.equal(cues.at(-1).end,9);
 applyNarrationCue(p.clips,cues[0],[{time:0,value:0},{time:1,value:.6},{time:3,value:0}],[{time:0,value:[0,0,0,0,0,0]},{time:3,value:[0,0,0,0,0,0]}]);
 assert.equal(validateScene(a.ir).presenter.face.speech.find(k=>k.time===4)?.value,.6);
 p.clips.push({track:4,kind:'text',start:6,duration:1,text:'显式旁白'});assert.deepEqual(narrationCues(p.clips),[{start:6,end:7,text:'显式旁白'}]);
});

import {componentGraspScene} from '../src/component-grasp-scene.mjs';
import {graspProfile,graspState,graspPlacement} from '../src/component-grasp.mjs';
test('Alpha 9.2 Pro four component attachment intervals are deterministic and release to authored positions',()=>{
 const s=componentGraspScene(),events=s.presenter.grasps;assert.equal(events.length,4);assert.deepEqual(validateScene(s),s);
 for(const g of events){assert.equal(graspState(events,g.start).attach,0);assert.equal(graspState(events,(g.start+g.end)/2).attach,1);assert.equal(graspState(events,g.end),null);assert.deepEqual(graspPlacement(events,g.object,g.end,[0,0,0]),g.place)}
 assert.equal(graspProfile('chip',[.12,.03,.12],2.8).style,'pinch');assert.equal(graspProfile('pcb',[.34,.03,.23],2.8).style,'lift');
 const bad=structuredClone(s);bad.presenter.grasps[1].start=bad.presenter.grasps[0].start;assert.throws(()=>validateScene(bad),/grasp/);
});
test('Six independent hand Bézier channels preserve and interpolate validated keys',()=>{
 const s=componentGraspScene();s.presenter.handTracks={Left:[{time:0,value:[0,0,0,0,0,1],ease:'bezier',axisBezier:[[.1,.9,.2,1],null,null,null,null,null],bezier:[.25,.25,.75,.75]},{time:1,value:[1,1,1,1,1,1]}]};
 const k=validateScene(s).presenter.handTracks.Left,v=sample(k,.5);assert.ok(v[0]>v[1]);assert.ok(Math.abs(v[1]-.5)<.001);
});

import {studioShowcase} from '../src/studio-showcase.mjs';
test('cinematic studio is editable and legacy IR remains compatible',()=>{const ir=studioShowcase();assert.deepEqual(validateScene(ir),ir);assert.equal(ir.cinema.studio,true);assert.ok(ir.objects.some(o=>o.id==='studioBack'));const bad=structuredClone(ir);bad.cinema.studio='yes';assert.throws(()=>validateScene(bad),/studio lighting/);delete ir.cinema.studio;assert.equal(validateScene(ir).cinema.studio,undefined)});

import {packageShowcase} from '../src/package-showcase.mjs';
import {qualityStep,speechAccent} from '../src/render-profiles.mjs';
test('package showcase material profiles and deterministic camera tracks',()=>{const ir=packageShowcase();assert.deepEqual(validateScene(ir),ir);assert.ok(ir.objects.some(o=>o.material==='glass'));assert.equal(ir.objects.filter(o=>o.shape==='tube').length,12);const bad=structuredClone(ir);bad.objects[0].material='invalid';assert.throws(()=>validateScene(bad),/material profile/);assert.equal(ir.cinema.fxaa,true)});
test('adaptive quality requires sustained samples and speech accent is bounded',()=>{let s={scale:1/3,bad:0,good:0};s=qualityStep(s,{fps:18,ms:40});assert.equal(s.scale,1/3);s=qualityStep(s,{fps:18,ms:40});assert.ok(s.scale<1/3);const low=s.scale;for(let i=0;i<5;i++)s=qualityStep(s,{fps:30,ms:8});assert.ok(s.scale>low);assert.ok(speechAccent([{time:1,value:1}],1)>.6);assert.equal(speechAccent([{time:1,value:1}],2),0)});

test('Alpha 9.6 package variants, animated section and optical controls roundtrip',()=>{for(const kind of ['generic','qfn','soic']){const ir=packageShowcase(kind);assert.deepEqual(validateScene(ir),ir);assert.equal(ir.camera.autoFocus,'die');assert.equal(ir.cinema.section.object,'mold');assert.equal(ir.cinema.batch,true);assert.ok(ir.objects.length<=100);assert.ok(ir.objects.some(o=>o.detail>0))}const q=packageShowcase('qfn');assert.ok(q.objects.some(o=>o.id==='thermalPad'));assert.throws(()=>validateScene({...q,camera:{...q.camera,autoFocus:'bad'}}),/focus target/);});
test('facial blend tracks are bounded and preserved',()=>{const s=studioShowcase();s.presenter.face={blink:true,expressionKeys:[{time:0,value:[0,0,0,0]},{time:2,value:[.4,.3,1,0]}]};assert.deepEqual(validateScene(s).presenter.face.expressionKeys,s.presenter.face.expressionKeys);});

import {assemblyTracks,cameraMove} from '../src/assembly-pro.mjs';
import {packageShowcase as alpha97Package} from '../src/package-showcase.mjs';
import {test as alpha97Test} from 'node:test';
import {strict as alpha97Assert} from 'node:assert';
alpha97Test('Alpha 9.7 non-destructive assembly and editable camera tracks',()=>{const raw=alpha97Package('qfn'),before=JSON.stringify(raw),out=assemblyTracks(raw,['die','attach','mold']);alpha97Assert.equal(JSON.stringify(raw),before);const tr=out.tracks.find(t=>t.object==='die'&&t.property==='position');alpha97Assert.deepEqual(tr.keys[0].value,tr.keys.at(-1).value);alpha97Assert.notDeepEqual(tr.keys[0].value,tr.keys[1].value);alpha97Assert.deepEqual(out.tracks.find(t=>t.object==='mold'&&t.property==='position'),raw.tracks.find(t=>t.object==='mold'&&t.property==='position'));const cam=cameraMove(out,'die','push');alpha97Assert.equal(cam.camera.autoFocus,'die');alpha97Assert.equal(cam.tracks.filter(t=>t.object==='@camera').length,2)});
alpha97Test('Alpha 9.7 section and physical material validation',()=>{const raw=alpha97Package('soic');raw.cinema.section.cap=true;raw.cinema.section.capColor='#abcdef';raw.cinema.section.secondaryAxis='z';raw.objects[0].physical={ior:1.5,clearcoat:.4};const out=validateScene(raw);alpha97Assert.equal(out.cinema.section.secondaryAxis,'z');alpha97Assert.equal(out.objects[0].physical.ior,1.5);raw.cinema.section.secondaryAxis='x';alpha97Assert.throws(()=>validateScene(raw));});

import {importCAD} from '../src/cad-import.js';
import {makeTextureCache} from '../src/texture-pro.js';
import {makePBR as alpha98PBR} from '../src/pbr-materials.js';
alpha97Test('Alpha 9.8 embedded mesh and texture validation and runtime color spaces',()=>{const s=alpha98Fixture();s.objects[0].maps={baseColor:{width:1,height:1,rgba:'/////w=='},orm:{width:1,height:1,rgba:'gIAg/w=='}};const o=validateScene(s).objects[0],m=alpha98PBR(o,false),cache=makeTextureCache();cache.apply(m,o);alpha97Assert.equal(m.map.colorSpace,'srgb');alpha97Assert.equal(m.roughnessMap.colorSpace,'');alpha97Assert.equal(m.roughnessMap,m.metalnessMap);alpha97Assert.equal(m.roughnessMap,m.aoMap);cache.clear();m.dispose();s.objects[0].geometry.indices=[0,1,3];alpha97Assert.throws(()=>validateScene(s))});
function alpha98Fixture(){return {version:2,title:'CAD triangle',duration:2,background:'#101c2b',camera:{position:[4,3,5],target:[0,0,0],fov:38},objects:[{id:'mesh1',name:'Mesh',shape:'mesh',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#ffffff',opacity:1,metalness:.4,roughness:.5,geometry:{positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],uvs:[0,0,1,0,0,1]}}],tracks:[],captions:[],signals:[],labels:[],review:['Synthetic test triangle, not a manufacturer model.']}}
alpha97Test('Alpha 9.8 real static GLB import preserves original dimensions and triangles',async()=>{const positions=new Float32Array([0,0,0,.01,0,0,0,.02,0]);const data={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:'PCB'}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36,target:34962}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[.01,.02,0]}]};const raw=Buffer.from(JSON.stringify(data)),json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),bin=Buffer.from(positions.buffer),buf=Buffer.alloc(28+json.length+bin.length);buf.writeUInt32LE(0x46546c67,0);buf.writeUInt32LE(2,4);buf.writeUInt32LE(buf.length,8);buf.writeUInt32LE(json.length,12);buf.writeUInt32LE(0x4e4f534a,16);json.copy(buf,20);buf.writeUInt32LE(bin.length,20+json.length);buf.writeUInt32LE(0x004e4942,24+json.length);bin.copy(buf,28+json.length);const scene=await importCAD(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'test.glb');alpha97Assert.equal(scene.objects[0].shape,'mesh');alpha97Assert.deepEqual(scene.objects[0].geometry.indices,[0,1,2]);alpha97Assert.match(scene.review[2],/10 × 20 × 0/);alpha97Assert.deepEqual(validateScene(scene),scene)});

import {stepScene} from '../src/step-import.mjs';
import {cadPartSize,catalogEntry,filterCatalog} from '../src/cad-library.mjs';
alpha97Test('Alpha 9.9 STEP tessellation adapter, millimeter dimensions and source metadata',()=>{const raw={success:true,meshes:[{name:'Test triangle',attributes:{position:{array:[0,0,0,10,0,0,0,20,0]}},index:{array:[0,1,2]}}]},s=stepScene(raw,'fixture.step');alpha97Assert.deepEqual(s.cad.dimensionsMm,[10,20,0]);alpha97Assert.deepEqual(cadPartSize(s,'cadPart0').map(v=>Math.round(v)),[10,20,0]);const a=catalogEntry(s,{partNumber:'ABC123',source:'Local test',license:'Synthetic fixture',classification:'teaching'});alpha97Assert.equal(validateScene(a).cad.partNumber,'ABC123');alpha97Assert.equal(filterCatalog([{scene:a,favorite:true}],'abc123',true).length,1);alpha97Assert.throws(()=>stepScene({success:false}));});

import {sectionTopology,sectionContours} from '../src/section-contours.mjs';
alpha97Test('Alpha 10 closed section topology, nested hole and unsafe mesh rejection',()=>{const p=[-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1,-1,-1,1,1,-1,1,1,1,1,-1,1,1],ix=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];const t=sectionTopology(p,ix),c=sectionContours(t,2,.15);alpha97Assert.equal(t.ok,true);alpha97Assert.equal(c.ok,true);alpha97Assert.equal(c.loops,1);alpha97Assert.equal(sectionTopology(p,ix.slice(0,-3)).ok,false);alpha97Assert.equal(sectionContours(t,2,1).ok,false);const h=sectionContours(sectionTopology([...p,...p.map(v=>v*.5)],[...ix,...ix.map((v,i)=>ix[i-i%3+(i%3===1?2:i%3===2?1:0)]+8)]),2,.15);alpha97Assert.equal(h.ok,true);alpha97Assert.equal(h.groups[0].holes.length,1);alpha97Assert.equal(sectionContours(sectionTopology([...p,...p.map(v=>v*.5)],[...ix,...ix.map(i=>i+8)]),2,.15).ok,false)});

import {cadAnchorPoint,cadDistanceMm} from '../src/cad-library.mjs';
alpha97Test('Alpha 10 CAD surface anchors, millimeter scale and persistent measurement validation',()=>{const s=stepScene({success:true,meshes:[{attributes:{position:{array:[0,0,0,10,0,0,0,20,0]}},index:{array:[0,1,2]}}]},'triangle.step');const a={object:'cadPart0',triangle:0,weights:[1,0,0]},b={object:'cadPart0',triangle:0,weights:[0,.5,.5]};const g=s.objects[0].geometry,pa=cadAnchorPoint(g,a),pb=cadAnchorPoint(g,b);alpha97Assert.ok(Math.abs(cadDistanceMm(pa,pb,s.cad.mmPerUnit)-Math.hypot(5,10))<1e-5);s.cad.measurements=[{a,b}];alpha97Assert.deepEqual(validateScene(s).cad.measurements,[{a,b}]);s.cad.measurements[0].b={...b,weights:[1,1,0]};alpha97Assert.throws(()=>validateScene(s),/barycentric/)});

import {stepAssembly,assemblyPartIds} from '../src/cad-assembly.mjs';
import {translateCADGroup} from '../src/cad-library.mjs';
alpha97Test('Alpha 10 source assembly hierarchy and millimeter group edit',()=>{const root={"name":"Root","meshes":[],"children":[{"name":"Housing","meshes":[0],"children":[{"name":"Pin","meshes":[1],"children":[]}]}]},raw={success:true,root,meshes:[0,1].map(i=>({name:'part'+i,attributes:{position:{array:[i*10,0,0,i*10+10,0,0,i*10,10,0]}},index:{array:[0,1,2]}}))},s=stepScene(raw,'assembly.step');alpha97Assert.equal(s.cad.assembly.length,3);alpha97Assert.deepEqual(assemblyPartIds(s.cad.assembly,1),['cadPart0','cadPart1']);const moved=translateCADGroup(s,1,'x',5);alpha97Assert.ok(Math.abs((moved.objects[1].position[0]-s.objects[1].position[0])*s.cad.mmPerUnit-5)<1e-8);alpha97Assert.deepEqual(validateScene(moved).cad.assembly,s.cad.assembly);alpha97Assert.equal(stepAssembly({name:'bad',meshes:[8],children:[]},2),null);const bad=structuredClone(s);bad.cad.assembly[1].parent=1;alpha97Assert.throws(()=>validateScene(bad),/assembly parent/)});

import {resizeRGBA,MAX_TEXTURE_EDGE,MOBILE_TEXTURE_EDGE,SCENE_TEXTURE_BYTES} from '../src/texture-budget.mjs';
import {makeGPUTimer} from '../src/gpu-timer.mjs';
alpha97Test('Alpha 10 bounded high resolution PBR and mobile texture reduction',()=>{const s=alpha98Fixture(),o=s.objects[0];o.maps={baseColor:{width:512,height:512,rgba:Buffer.alloc(512*512*4,128).toString('base64')}};o.mapStrength={normal:2,height:.1,ao:.5,emissive:3};const v=validateScene(s).objects[0],mat=alpha98PBR(v,false),cache=makeTextureCache(MOBILE_TEXTURE_EDGE);cache.apply(mat,v);alpha97Assert.equal(mat.map.image.width,256);alpha97Assert.equal(cache.bytes,256*256*4);alpha97Assert.equal(v.maps.baseColor.width,512);cache.clear();alpha97Assert.equal(cache.bytes,0);mat.dispose();alpha97Assert.equal(resizeRGBA(new Uint8Array([0,0,0,255,100,100,100,255,200,200,200,255,100,100,100,255]),2,2,1).data[0],100);s.objects[0].maps.normal={...o.maps.baseColor,width:513};alpha97Assert.throws(()=>validateScene(s));});
alpha97Test('Alpha 10 GPU timer asynchronous query and disjoint invalidation',()=>{const gl={QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,CURRENT_QUERY:3,ext:{TIME_ELAPSED_EXT:4,GPU_DISJOINT_EXT:5},isContextLost:()=>false,getExtension(){return this.ext},getQuery:()=>null,getParameter(){return this.disjoint??false},createQuery:()=>({}),beginQuery(){},endQuery(){},deleteQuery(){},getQueryParameter(q,k){return k===1?true:2400000}};const t=makeGPUTimer(gl);t.begin();t.end();alpha97Assert.equal(t.stats.gpuFrameMs,2.4);gl.disjoint=true;alpha97Assert.equal(t.stats.gpuFrameMs,null);alpha97Assert.equal(t.stats.gpuTimerStatus,'disjoint');t.dispose();const off=makeGPUTimer({...gl,getExtension:()=>null});alpha97Assert.equal(off.stats.gpuTimerStatus,'unsupported');alpha97Assert.equal(off.stats.gpuFrameMs,null)});

import {cadGraspScene} from '../src/component-grasp-scene.mjs';
import {meshGraspCandidates} from '../src/component-grasp.mjs';
alpha97Test('Alpha 10 real CAD grasp shot preserves source dimensions and mesh contact candidates',()=>{const s=stepScene({success:true,meshes:[{name:'fixture',attributes:{position:{array:[-10,-1,-10,10,-1,-10,10,1,-10,-10,1,-10,-10,-1,10,10,-1,10,10,1,10,-10,1,10]}},index:{array:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]}}]},'fixture.step'),old=JSON.stringify(s),shot=cadGraspScene(s,'cadPart0');alpha97Assert.equal(JSON.stringify(s),old);alpha97Assert.equal(shot.duration,10);alpha97Assert.deepEqual(shot.cad.dimensionsMm.map(x=>Math.round(x)),[20,2,20]);alpha97Assert.equal(shot.presenter.grasps[0].vertices.length,2);alpha97Assert.deepEqual(validateScene(shot),shot);const bad=structuredClone(shot);bad.presenter.grasps[0].vertices=[0,9999];alpha97Assert.throws(()=>validateScene(bad),/grasp surface/);shot.camera.trackObject='cadHeldPart';alpha97Assert.equal(validateScene(shot).camera.trackObject,'cadHeldPart');});

import {cameraAt,cameraMapBounds,editCameraKey} from '../src/camera-director.mjs';
alpha97Test('Alpha 10 camera path editor preserves independent channels and validates retiming',()=>{const s=alpha98Fixture(),original=JSON.stringify(s),a=editCameraKey(s,'position','set',{time:1,value:[2,3,4],ease:'smooth'});alpha97Assert.equal(JSON.stringify(s),original);alpha97Assert.deepEqual(cameraAt(a,1).position,[2,3,4]);alpha97Assert.deepEqual(cameraAt(a,1).target,s.camera.target);const b=editCameraKey(a,'position','move',{time:1,newTime:1.5});alpha97Assert.deepEqual(cameraAt(b,1.5).position,[2,3,4]);alpha97Assert.throws(()=>editCameraKey(b,'position','move',{time:1.5,newTime:0}));const c=editCameraKey(b,'position','delete',{time:1.5});alpha97Assert.deepEqual(cameraAt(c,2).position,s.camera.position);alpha97Assert.deepEqual(cameraMapBounds(b,'xy').axes,[0,1]);});

import {chipFilmProject} from '../src/chip-film.mjs';
alpha97Test('Alpha 10 chip film has 1800 editable frames, closed mesh section and six narration cues',()=>{const p=chipFilmProject();alpha97Assert.equal(p.ratio,'4:3');alpha97Assert.equal(p.fps*p.duration,1800);const scenes=p.clips.filter(c=>c.kind==='scene');alpha97Assert.deepEqual(scenes.map(c=>[c.start,c.duration]),[[0,10],[10,10],[20,5],[25,5]]);for(const c of scenes)alpha97Assert.deepEqual(validateScene(c.ir),c.ir);const section=scenes[1].ir,mold=section.objects.find(o=>o.id==='mold');alpha97Assert.equal(mold.shape,'mesh');alpha97Assert.equal(sectionTopology(mold.geometry.positions,mold.geometry.indices).ok,true);alpha97Assert.ok(scenes[0].ir.presenter.grasps[0].vertices.length===2);alpha97Assert.ok(scenes[2].ir.tracks.some(t=>t.object==='die'&&t.property==='position'));alpha97Assert.equal(p.clips.filter(c=>c.track===4).length,6);});

import {extractMaterial,applyMaterial,materialAsset,materialScene,MATERIAL_SWATCHES} from '../src/material-library.mjs';
alpha97Test('Alpha 10 material assets preserve geometry and reject UV-less mapped targets',()=>{const s=alpha98Fixture(),m=extractMaterial(s.objects[0]),asset=materialAsset('Gold',{...m,color:'#d5a847',material:'gold',metalness:.97});const result=applyMaterial(s,'mesh1',asset.material);alpha97Assert.deepEqual(result.objects[0].geometry,s.objects[0].geometry);alpha97Assert.deepEqual(result.objects[0].position,s.objects[0].position);alpha97Assert.equal(result.objects[0].material,'gold');alpha97Assert.notEqual(s.objects[0].material,'gold');alpha97Assert.equal(materialScene(asset.material).objects[0].shape,'sphere');alpha97Assert.equal(MATERIAL_SWATCHES.length,11);const noUV=structuredClone(s);delete noUV.objects[0].geometry.uvs;alpha97Assert.throws(()=>applyMaterial(noUV,'mesh1',{...m,maps:{baseColor:{width:1,height:1,rgba:'/////w=='}}}),/UV/)});

alpha97Test('Alpha 10 all built-in material swatches satisfy strict scene validation',()=>{for(const preset of MATERIAL_SWATCHES){const asset=materialAsset(preset.name,preset.material),preview=materialScene(asset.material,.7);alpha97Assert.ok(preview.review.length>0);alpha97Assert.deepEqual(validateScene(preview),preview);alpha97Assert.equal(preview.objects[0].rotation[1],.7);alpha97Assert.deepEqual(extractMaterial(preview.objects[0]),asset.material)}});

import {projectedDiameter,chooseLOD,lodEligible} from '../src/geometry-lod.mjs';
alpha97Test('Alpha 10 projected LOD hysteresis and scientific geometry protection',()=>{alpha97Assert.equal(chooseLOD(130,0),0);alpha97Assert.equal(chooseLOD(100,0),1);alpha97Assert.equal(chooseLOD(50,2),2);alpha97Assert.equal(chooseLOD(70,2),1);alpha97Assert.equal(chooseLOD(180,2),0);alpha97Assert.equal(projectedDiameter(1,1,40,720),Infinity);alpha97Assert.ok(projectedDiameter(.2,4,30,720)>projectedDiameter(.2,8,30,720));const s=alpha98Fixture(),o={id:'sphere',shape:'sphere'};alpha97Assert.equal(lodEligible(s,o),true);alpha97Assert.equal(lodEligible(s,s.objects[0]),false);alpha97Assert.equal(lodEligible({...s,cinema:{section:{object:'sphere'}}},o),false);alpha97Assert.equal(lodEligible({...s,presenter:{grasps:[{object:'sphere'}]}},o),false);alpha97Assert.equal(lodEligible({...s,physics:{}},o),false)});

// Alpha 10 Pro: query ownership and context loss regression.
function mockGL(){
 const gl={QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,CURRENT_QUERY:3,ext:{TIME_ELAPSED_EXT:4,GPU_DISJOINT_EXT:5},lost:false,disjoint:false,ready:true,current:null,created:0,deleted:0,extensions:0,failBegin:false,failResult:false,isContextLost(){return this.lost},getExtension(){this.extensions++;return this.ext},getQuery(){return this.current},getParameter(){return this.disjoint},createQuery(){return {id:++this.created}},beginQuery(target,q){if(this.failBegin)throw Error('begin');this.current=q},endQuery(){this.current=null},deleteQuery(){this.deleted++},getQueryParameter(q,k){if(k===1)return this.ready;if(this.failResult)throw Error('result');return 2400000}};
 return gl;
}
function testTimer(make,eq){
 const gl=mockGL(),t=make(gl);
 gl.failBegin=true;t.begin();eq(gl.created,1);eq(gl.deleted,1);eq(t.stats.gpuTimerStatus,'unavailable');gl.failBegin=false;
 t.begin();t.end();eq(t.stats.gpuFrameMs,2.4);eq(t.stats.gpuSamples,1);
 t.begin();gl.disjoint=true;eq(t.stats.gpuFrameMs,null);eq(t.stats.gpuDisjoints,1);eq(t.stats.gpuDisjoints,1);gl.disjoint=false;t.end();eq(t.stats.gpuPending,0);eq(gl.deleted,3);
 t.begin();t.end();gl.failResult=true;eq(t.stats.gpuTimerStatus,'unavailable');eq(gl.deleted,4);gl.failResult=false;
 gl.ready=false;for(let i=0;i<6;i++){t.begin();t.end()}eq(t.stats.gpuPending,4);eq(gl.created,8);
 gl.lost=true;eq(t.stats.gpuTimerStatus,'context-lost');eq(t.stats.gpuPending,0);eq(gl.deleted,4);gl.current=null;gl.lost=false;t.reset();gl.ready=true;t.begin();t.end();eq(t.stats.gpuFrameMs,2.4);
 const ex=gl.extensions;t.dispose();t.dispose();t.reset();t.begin();eq(t.stats.gpuTimerStatus,'disposed');eq(gl.extensions,ex);
}
alpha97Test('GPU timer cleans failed queries, bounds pending work and recovers without double-counting disjoint events',()=>testTimer(makeGPUTimer,alpha97Assert.equal));

import {pinchContactTarget} from '../src/component-grasp.mjs';
alpha97Test('Alpha 10 Pro pinch target opens and closes to the CAD contact span',()=>{
 alpha97Assert.deepEqual(pinchContactTarget([1,0,0],[0,0,0],.25),[.25,0,0]);
 alpha97Assert.deepEqual(pinchContactTarget([.25,0,0],[0,0,0],1),[1,0,0]);
 alpha97Assert.deepEqual(pinchContactTarget([0,0,0],[0,0,0],.5,[0,1,0]),[0,.5,0]);
 alpha97Assert.deepEqual(pinchContactTarget([2,3,4],[2,2,4],0),[2,2,4]);
 alpha97Assert.equal(pinchContactTarget([0,0,0],[0,0,0],-1),null);
 alpha97Assert.equal(pinchContactTarget([0,0,0],[0,0,0],Infinity),null);
 alpha97Assert.equal(pinchContactTarget([0,0,0],[0,0,0],.5,[0,0,0]),null);
});

import {contactResiduals} from '../src/component-grasp.mjs';
alpha97Test('Alpha 10 Pro fixed contact residuals distinguish inward offset from lateral error',()=>{
 alpha97Assert.deepEqual(contactResiduals([[0,0,0],[2,0,0]],[[0,0,0],[2,0,0]]),{errors:[0,0],total:0,inwardAxisOffset:[0,0]});
 alpha97Assert.deepEqual(contactResiduals([[.25,0,0],[1.5,0,0]],[[0,0,0],[2,0,0]]),{errors:[.25,.5],total:.75,inwardAxisOffset:[.25,.5]});
 alpha97Assert.deepEqual(contactResiduals([[-1,0,0],[3,0,0]],[[0,0,0],[2,0,0]]),{errors:[1,1],total:2,inwardAxisOffset:[0,0]});
 alpha97Assert.deepEqual(contactResiduals([[0,3,0],[2,4,0]],[[0,0,0],[2,0,0]]),{errors:[3,4],total:7,inwardAxisOffset:[0,0]});
 alpha97Assert.equal(contactResiduals([[0,0,0],[1,0,0]],[[0,0,0],[0,0,0]]).inwardAxisOffset,null);
 alpha97Assert.equal(contactResiduals([[0,0,0],[NaN,0,0]],[[0,0,0],[2,0,0]]),null);
});

import {makeMeshCollider} from '../src/mesh-collision.mjs';
alpha97Test('Alpha 10.1 BVH point depth, open mesh and scaled distance',()=>{const {positions,indices}={"positions":[-0.5,-0.5,-0.5,0.5,-0.5,-0.5,0.5,0.5,-0.5,-0.5,0.5,-0.5,-0.5,-0.5,0.5,0.5,-0.5,0.5,0.5,0.5,0.5,-0.5,0.5,0.5],"indices":[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};const c=makeMeshCollider(positions,indices);alpha97Assert.equal(c.status,'closed-topology');alpha97Assert.equal(c.query([0,0,0]).depth,.5);alpha97Assert.equal(c.query([.75,0,0]).distance,.25);alpha97Assert.equal(c.query([.75,0,0]).depth,0);alpha97Assert.equal(c.query([.5,0,0]).depth,0);alpha97Assert.equal(makeMeshCollider(positions,indices.slice(3)).query([0,0,0]).depth,null);alpha97Assert.equal(makeMeshCollider(positions.map((v,i)=>v*[2,4,6][i%3]),indices).query([.75,0,0]).depth,.25);alpha97Assert.equal(c.query([NaN,0,0]),null)});

alpha97Test('Alpha 10.1 capsule BVH detects centerline crossings, edge proximity and open surfaces',()=>{const {positions,indices}={"positions":[-0.5,-0.5,-0.5,0.5,-0.5,-0.5,0.5,0.5,-0.5,-0.5,0.5,-0.5,-0.5,-0.5,0.5,0.5,-0.5,0.5,0.5,0.5,0.5,-0.5,0.5,0.5],"indices":[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};const c=makeMeshCollider(positions,indices),near=(a,b)=>alpha97Assert.ok(Math.abs(a-b)<1e-9);near(c.capsule([-1,0,0],[1,0,0],.1).distance,0);near(c.capsule([.6,-.25,0],[.6,.25,0],.2).surfaceOverlap,.1);alpha97Assert.equal(c.capsule([.9,-.25,0],[.9,.25,0],.2).intersectsSurface,false);near(c.capsule([0,0,0],[0,0,0],.1).distance,.5);near(c.capsule([.6,.6,-.25],[.6,.6,.25],.2).distance,Math.sqrt(.02));near(makeMeshCollider(positions,indices.slice(3)).capsule([.6,-.25,0],[.6,.25,0],.2).surfaceOverlap,.1);alpha97Assert.equal(c.capsule([0,0,0],[1,1,1],-1),null)});

import {fitCapsuleRadius} from '../src/hand-proxy-fit.mjs';
alpha97Test('Alpha 10.1 weighted rest radius robust quantile and invalid/undersampled fallback',()=>{const p=[[0.25,0.1,0],[0.5,0.1,0],[0.75,0.1,0],[0.5,0,0.1],[0.6,0,-0.1],[0.4,0,0.1],[0.5,0.9,0],[9,9,9]],f=fitCapsuleRadius([0,0,0],[1,0,0],p,10);alpha97Assert.ok(Math.abs(f.radius-.1)<1e-9);alpha97Assert.equal(f.samples,7);alpha97Assert.equal(fitCapsuleRadius([0,0,0],[0,0,0],p,10),null);alpha97Assert.equal(fitCapsuleRadius([0,0,0],[1,0,0],p.slice(0,2),10),null);alpha97Assert.equal(fitCapsuleRadius([0,0,0],[1,0,0],Array(5).fill([.5,1,0]),10),null)});

test('wave and jump clocks cross a cycle seam without rewinding the whole action',()=>{
 for(const [mode,period] of [['wave',1.9],['jump',.9]]){
  const frames=authorMotion(mode,{duration:4});
  assert.ok(Math.abs(sampleTake(frames,period-.05).actionTime-(period-.05))<1e-8);
  for(const speed of [.45,1,1.25,2]){
   const take=authorMotion(mode,{duration:5,speed});
   for(let i=1;i<300;i++){
    const t=i/60,actual=sampleTake(take,t).actionTime,expected=(t*speed)%period;
    const d=Math.abs(actual-expected);
    assert.ok(Math.min(d,Math.abs(period-d))<1e-6,mode+' '+speed+'x at '+t);
   }
  }
 }
});

import './face-timing.test.mjs';
import './face-expressions.test.mjs';
import './edit-commands.test.mjs';
import './kokoro-alignment.test.mjs';

test('timed Mandarin cues keep the mouth closed before, between and after words',()=>{
 const keys=visemeTimeline('',4,[{text:'妈',start:.5,end:1},{text:'发',start:2,end:3}]);
 for(const t of [.1,.5,1,1.5,2,3,3.9])assert.deepEqual(sample(keys,t),[0,0,0,0,0,0]);
 assert.ok(sample(keys,.625)[4]>.8);assert.ok(sample(keys,2.25)[5]>.8);
});

test('face tracks are bounded, canonical and survive a trimmed take',async()=>{
 const {ARKIT_CHANNELS,parseFaceTrack}=await import('../src/face-channels.mjs');
 assert.equal(new Set(ARKIT_CHANNELS).size,52);
 const track=parseFaceTrack([{time:0,value:{eyeBlink_L:0,jawOpen:1}},{time:2,value:{eyeBlinkLeft:1}}],3);
 assert.deepEqual(track.channels,['eyeBlinkLeft','jawOpen']);
 assert.deepEqual(sample(track.keys,1),[.5,.5]);
 const s=studioShowcase();s.presenter.face={blink:true,arkitTrack:track};
 const trimmed=extractTake(validateScene(s),.5,1.5);
 assert.deepEqual(trimmed.presenter.face.arkitTrack.keys,[{time:0,value:[.25,.75]},{time:1,value:[.75,.25]}]);
 for(const value of [{eyeBlink:1},{jawOpen:1.01},{jawOpen:null},{jawOpen:1,Jaw_Open:0},{smileLeft:1}]){
  assert.throws(()=>parseFaceTrack([{time:0,value}],2));
 }
 assert.throws(()=>parseFaceTrack([{time:1,value:{jawOpen:0}},{time:1,value:{jawOpen:1}}],2));
 s.presenter.face.arkitTrack.channels[0]='x';assert.throws(()=>validateScene(s));
});

test('the 30 s quick start estimates mouth shapes for every caption with quiet boundaries',()=>{
 const ir=naturalPerformanceProject().clips[0].ir;
 for(const cue of ir.captions){
  const keys=ir.presenter.face.visemes;
  assert.ok(keys?.some(k=>k.time>cue.start&&k.time<cue.end&&k.value.some(v=>v>.5)));
  assert.deepEqual(sample(keys,cue.start),[0,0,0,0,0,0]);
 }
});
import './guided-science.test.mjs';

import './local-narration.test.mjs';

import './browser-audio.test.mjs';

test('planar NMOS depicts a continuous silicon cross-section and four inspectable contacts',()=>{
 const s=electronicsScene('mosfet',{duration:10,section:.55});
 const parts=new Map(s.objects.map(o=>[o.id,o]));
 for(const id of ['substrate','source','drain','oxide','gate','channel','body-contact','source-contact','drain-contact','surface-body'])
  assert.ok(parts.has(id),'missing cross-section part '+id);
 for(const id of ['gate','source-contact','drain-contact','body-contact','channel'])
  assert.ok(s.labels.some(l=>l.object===id),'missing inspection label '+id);
 const axis=(id,a,edge)=>parts.get(id).position[a]+edge*parts.get(id).scale[a]/2;
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} ≠ ${b}`);
 for(const id of ['source','drain','surface-body'])close(axis(id,1,-1),axis('substrate',1,1));
 for(const [terminal,region] of [['source-contact','source'],['drain-contact','drain']])close(axis(terminal,1,-1),axis(region,1,1));
 close(axis('channel',0,-1),axis('source',0,1));
 close(axis('channel',0,1),axis('drain',0,-1));
 close(axis('oxide',1,-1),axis('surface-body',1,1));
 assert.ok(axis('channel',1,1)<axis('surface-body',1,1));
 assert.ok(axis('channel',1,-1)>axis('surface-body',1,-1));
 assert.ok(axis('oxide',1,1)<=axis('gate',1,-1)+1e-9);
 assert.ok(s.review.some(x=>/东芝/.test(x)&&/非比例/.test(x)));
});

test('planar NMOS gate animation forms and removes only a qualitative inversion highlight',()=>{
 const s=electronicsScene('mosfet',{duration:13,explode:.6});
 const track=s.tracks.find(t=>t.object==='channel'&&t.property==='opacity');
 assert.equal(track.keys[0].value,0);
 assert.ok(track.keys.some(k=>k.value>=.75));
 assert.equal(track.keys.at(-1).value,0);
 assert.equal(track.keys.at(-1).time,13);
 assert.ok(s.review.some(text=>/以源极为参考/.test(text)&&/足够正栅压/.test(text)&&/栅氧仍绝缘/.test(text)));
 assert.equal(s.captions[0].text,'简化平面 NMOS：栅氧隔离，栅压形成反型沟道。',
   'preserve exact text for the existing verified Mandarin voice archive');
 assert.deepEqual(s.signals,[],'teaching model must not invent solved currents');
});
