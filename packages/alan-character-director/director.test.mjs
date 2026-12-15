import test from 'node:test';
import assert from 'node:assert/strict';
import {createState, sampleState} from '../alan-character-core/index.mjs';
import {createTimeline,insertKey} from '../alan-character-timeline/index.mjs';
import {PROMPTS,planPerformance,authoredProposal,parseProposal,requestProposal,createModelInput} from './index.mjs';
import {previewCommands} from '../alan-character-command/index.mjs';

const context=patch=>({selection:{bone:'RightHand',object:'pcb',tracks:['hands'],channels:[]},state:createState({timeline:createTimeline()}),version:3,...patch});
function run(plan,ctx){
  return previewCommands(ctx.state,plan.commands,{scope:ctx.scope,scene:ctx.scene,version:ctx.version,locks:ctx.locks,source:'ai'});
}
const keys=(plan,lane)=>plan.commands.filter(c=>c.op==='motion.key'&&c.lane===lane);

test('A decomposes complementary hands, grip, lower face aim, weight shift and can reverse sides',()=>{
  const ctx=context(),before=structuredClone(ctx);
  const a=planPerformance(PROMPTS.A,ctx),b=planPerformance(PROMPTS.A,ctx);
  assert.deepEqual(a,b);assert.deepEqual(ctx,before);
  assert.equal(a.source,'local-rules');
  const result=run(a,ctx),frame=sampleState(result.state,a.previewTime);
  assert.ok(a.steps.length>1);
  assert.ok(frame.targets.LeftHand&&frame.targets.RightHand);
  assert.ok(frame.bones.LeftHandIndex1&&frame.bones.RightHandMiddle2);
  assert.ok(frame.bones.Spine[0]>0&&frame.gaze[1]<0);
  assert.ok(result.scene.objects.pcb);
  assert.ok(a.commands.some(c=>c.op==='scene.grasp'&&c.id==='pcb'&&c.side==='right'));
  const flipped=planPerformance('左手握住电路板，右手指着芯片，身体前倾，注视板子。',ctx);
  assert.ok(flipped.commands.some(c=>c.op==='scene.grasp'&&c.side==='left'));
  assert.notDeepEqual(keys(flipped,'hands'),keys(a,'hands'));
  run(flipped,ctx);
});

test('B coordinates brows and gaze with a blink and real intermediate facial keys; no hand edit',()=>{
  const ctx=context(),p=planPerformance(PROMPTS.B,ctx);
  const r=run(p,ctx),frames=r.state.timeline.tracks.face;
  assert.ok(frames.length>=5&&r.state.timeline.tracks.gaze.length>=2);
  assert.equal(keys(p,'hands').length,0);
  assert.ok(frames.some(k=>Object.keys(k.value.faceControls).some(n=>n.startsWith('brow'))));
  assert.ok(frames.some(k=>Object.keys(k.value.faceControls).some(n=>n.startsWith('eyeBlink'))));
  assert.ok(frames.some(k=>k.value.expression==='happy'||k.value.faceControls.mouthSmileLeft>.3));
});

test('C plans around a manual right-hand edit and never writes that hand or the other lane keys',()=>{
  const wrist=[-.105,.51,.14],finger=[.18,.01,.07];
  let tl=insertKey(createTimeline(),'hands',1.5,{targets:{RightHand:wrist},bones:{RightHandIndex2:finger}});
  tl=insertKey(tl,'hands',3,{targets:{RightHand:[-.1,.48,.13]},bones:{RightHandIndex2:[.11,.01,.12]}});
  const ctx=context({state:createState({time:1.5,timeline:tl}),locks:{bones:['RightHand']}});
  const p=planPerformance(PROMPTS.C,ctx),r=run(p,ctx);
  assert.ok(!/RightHand|RightArm/.test(JSON.stringify(p.commands)));
  const next=sampleState(r.state,1.5);
  assert.deepEqual(next.targets.RightHand,wrist);
  assert.deepEqual(next.bones.RightHandIndex2,finger);
  assert.ok(next.targets.LeftHand);
  assert.ok(next.bones.Spine||next.bones.Spine1);
  for(let i=0;i<=40;i++)assert.deepEqual(sampleState(r.state,i/10).targets.RightHand,sampleState(ctx.state,i/10).targets.RightHand);
});

test('D uses the requested ranges, avoids hardcoded duration and replays deterministically',()=>{
  for(const text of [PROMPTS.D,'0-1 秒自然站立观察 PCB，1-3 秒右手拿起 PCB，3-5 秒左手指向芯片，5-7 秒疑惑转为开心，7-9 秒面向镜头展示 PCB。']){
    const ctx=context(),plan=planPerformance(text,ctx),r=run(plan,ctx),end=text===PROMPTS.D?10:9;
    assert.equal(r.state.duration,end);assert.equal(plan.steps.length,5);
    assert.equal(plan.steps.at(-1).end,end);
    assert.deepEqual(run(plan,ctx),run(structuredClone(plan),ctx));
    assert.ok(r.scene.events.length>=1);
  }
});
test('Safety: rejects intentionally ambiguous text, reversed time, unknown commands, supplied code, stale versions',()=>{
  const ctx=context();
  for(const phrase of ['','随便帮我一下','8-2 秒右手拿起 PCB','别动左手，左手拿起 PCB','x'.repeat(2500)]){
    assert.throws(()=>planPerformance(phrase,ctx));
  }
  for(const bad of ['{"__proto__":{"x":1}}','[{"op":"eval","code":"alert(1)"}]','[{"op":"pose.rotate","bone":"Head","rotation":[0,0,0],"js":1}]','{"baseVersion":1,"commands":[{"op":"face.expression","id":"happy","intensity":1}]}','[]']){
    assert.throws(()=>parseProposal(bad,ctx));
  }
  assert.throws(()=>parseProposal('[{"op":"pose.target","target":"RightHand","position":[0,0,0]}]',{...ctx,locks:{bones:['RightHand']}}));
});
test('Authored example scores are rechecked against host scope and use different provenance',()=>{
  for(const id of Object.keys(PROMPTS)){
    const ctx=context(),p=authoredProposal(id,ctx);
    assert.equal(p.source,'authored');run(p,ctx);
    assert.ok(p.commands.length<257);assert.equal(p.version,ctx.version);
    run(parseProposal(JSON.stringify({commands:p.commands,baseVersion:3}),ctx),ctx);
  }
  assert.throws(()=>authoredProposal('A',context({locks:{bones:['RightHand']}})));
});

test('Explicit speech yields estimated keys under smile; stage selection limits work by time/track',()=>{
  const ctx=context(),draft=planPerformance('微笑着说：“你好，电路板。”',ctx);
  assert.ok(keys(draft,'speech').length>=4&&keys(draft,'face').length>=2);
  assert.match(draft.warnings.join(''),/估/);
  run(draft,ctx);
  const scoped=context({scope:{tracks:['face'],range:[1,3]}});
  const part=planPerformance('先疑惑然后开心，注视镜头',scoped);
  assert.ok(part.commands.every(c=>c.op==='motion.key'&&c.lane==='face'&&c.time>=1&&c.time<=3));
  run(part,scoped);
});
test('Loopback is explicit, credential-free, bounded, confirmed and revision-checked (mock transport)',async t=>{
  const ctx=context({privateURL:'https://private.invalid/model.glb',token:'private-sentinel',state:createState({material:{roughness:1}})});
  const json=JSON.stringify(createModelInput('微笑',ctx));
  assert.doesNotMatch(json,/private-sentinel|private\.invalid/);
  const options={approved:true,endpoint:'http://127.0.0.1:11434/v1/chat/completions',model:'offline-model'};
  let calls=0;
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls++;
    assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
    assert.ok(!init.headers.Authorization);
    assert.equal(String(url),options.endpoint);
    const content=JSON.stringify({baseVersion:3,commands:[{op:'face.expression',id:'happy',intensity:.55}]});
    return Response.json({choices:[{message:{content}}]});
  });
  await assert.rejects(()=>requestProposal('微笑',ctx,{...options,approved:false}));
  for(const endpoint of ['http://127.0.0.1.evil.invalid/v1/chat/completions','https://user:pw@localhost/v1/chat/completions','http://localhost:11434/admin','http://localhost:11434/v1/chat/completions?secret=2']){
    await assert.rejects(()=>requestProposal('微笑',ctx,{...options,endpoint}));
  }
  assert.equal(calls,0);
  const proposal=await requestProposal('微笑',ctx,options);
  assert.equal(calls,1);assert.equal(proposal.source,'loopback-model');
  assert.equal(run(proposal,ctx).state.expression,'happy');
});
test('Manual 113/30-second timestamp survives an A → human edit → C follow-up without a duplicate key',()=>{
  const initial=context(),first=run(planPerformance(PROMPTS.A,initial),initial);
  const time=113/30;
  const hand=sampleState(first.state,time).targets.RightHand;
  const moved=hand.map((v,i)=>v+[.012,-.011,0][i]);
  const manual=previewCommands({...first.state,time},[{op:'pose.target',target:'RightHand',position:moved}],{scene:first.scene,source:'human'});
  const ctx=context({state:manual.state,scene:manual.scene,locks:{bones:['RightHand']}});
  const p=planPerformance(PROMPTS.C,ctx),r=run(p,ctx),before=sampleState(ctx.state,time),after=sampleState(r.state,time);
  assert.equal(p.previewTime,time);
  assert.equal(keys(p,'hands')[0].time,time);
  assert.equal(r.state.timeline.tracks.hands.length,manual.state.timeline.tracks.hands.length);
  assert.deepEqual(after.targets.RightHand,moved);
  assert.notDeepEqual(after.targets.LeftHand,before.targets.LeftHand);
  assert.ok(Math.abs(after.targets.LeftHand[0]-before.targets.LeftHand[0]-.012)<1e-6);
});

test('Real sidebar distinguishes an empty incidental face selection from an empty authorization scope',()=>{
  const ui=context({selection:{bone:'RightHand',object:'pcb',tracks:['hands'],channels:[]},scope:{}});
  const p=planPerformance(PROMPTS.B,ui);
  assert.ok(keys(p,'face').length>6&&keys(p,'gaze').length>3);
  assert.throws(()=>planPerformance(PROMPTS.B,{...ui,scope:{tracks:['face'],channels:[]}}));
  const onlyMouth=planPerformance(PROMPTS.B,{...ui,scope:{tracks:['face'],channels:['mouthSmileLeft','jawOpen']}});
  assert.ok(onlyMouth.commands.every(k=>k.lane==='face'&&Object.keys(k.value.faceControls).every(c=>['mouthSmileLeft','jawOpen'].includes(c))));
  assert.ok(onlyMouth.commands.some(k=>k.value.faceControls.mouthSmileLeft>.4));
});
test('A pickup followed by release resolves a nonzero actor position into host-space board coordinates',()=>{
  const ctx=context({state:createState({position:[.7,.1,.06],rotation:[0,Math.PI/2,0]})});
  const p=planPerformance('右手拿起 PCB，然后右手放下 PCB',ctx);
  const r=run(p,ctx),released=r.scene.events.at(-1);
  assert.equal(released.op,'scene.release');
  assert.ok(Math.abs(released.position[0]-(.7+r.scene.objects.pcb.position[2]))<1e-6);
  assert.ok(Math.abs(released.position[1]-(.1+r.scene.objects.pcb.position[1]))<1e-6);
});
test('Explicit offsets target one selected wrist or scene prop, with millimetre precision and no stray writes',()=>{
  const hand=context({selection:{bone:'LeftHand'},scope:{tracks:['hands'],bones:['LeftHand'],objects:[],channels:[]},
    state:createState({targets:{LeftHand:[.18,.45,.12]}})});
  const p=planPerformance('选中的手向上移动 12 毫米',hand);
  const r=run(p,hand);
  assert.deepEqual(sampleState(r.state,p.previewTime).targets.LeftHand,[.18,.462,.12]);
  const item=context({selection:{object:'pcb'},scope:{objects:['pcb'],bones:[],tracks:[],channels:[]},
    scene:{objects:{pcb:{id:'pcb',position:[.1,.4,.2]}},events:[]}});
  const q=planPerformance('PCB 向右移 3 厘米',item);
  assert.deepEqual(run(q,item).scene.objects.pcb.position,[.13,.4,.2]);
  assert.throws(()=>planPerformance('PCB 向右移 1 米',item));
});
test('Right-hand lock with no IK pin conservatively keeps the body, too',()=>{
  const p=planPerformance(PROMPTS.C,context({locks:{bones:['RightHand']}}));
  assert.equal(keys(p,'body').length,0);
  assert.ok(p.warnings.some(w=>w.includes('躯干')));
});
test('B handles a close IC without steep head pitch; the eyes still lead before the head returns',()=>{
  const p=planPerformance(PROMPTS.B,context());
  const gaze=keys(p,'gaze'),first=gaze[0].value;
  const [x,y,z]=first.targets.Head;
  const pitch=Math.atan2(.624-y,Math.hypot(x,z+.045));
  assert.ok(pitch>0&&pitch<.18&&first.gaze[1]<-.2);
  assert.ok(gaze.at(-1).value.targets.Head[2]>z);
});
