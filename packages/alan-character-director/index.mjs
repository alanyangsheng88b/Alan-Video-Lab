// Director output is always a reviewable JSON score. No writes to the host,
// GLB, animation clock, browser or engine history happen while planning.
import {normalizeState,sampleState,CHANNELS} from '../alan-character-core/index.mjs';
import {generateMandarin} from '../alan-character-viseme/index.mjs';
import {normalizeScene,normalizeLocks,normalizeScope,previewCommands} from '../alan-character-command/index.mjs';
import {revelationKeys} from '../alan-character-acting/index.mjs';
import {composeDemonstration} from '../alan-character-composer/index.mjs';
import {parseIntent} from './intent.mjs';
import {planPose,allow,eyeTarget,restricted,hasLimbScope} from './pose.mjs';
export {PROMPTS} from './intent.mjs';
export {createModelInput,parseProposal,requestProposal} from './provider.mjs';

const round=n=>Number(n.toFixed(6));
const lerp=(a,b,t)=>a.map((x,i)=>round(x*(1-t)+b[i]*t));
const regions={all:/./,brows:/^brow/,eyes:/^eye/,mouth:/^(mouth|jaw|tongue)/,cheeks:/^cheek/};
const summary=(steps)=>[...new Set(steps.map(s=>s.label))].join(' · ').slice(0,150);
const named={neutral:'平静',smile:'微笑',happy:'开心',laugh:'大笑',excited:'兴奋',smug:'得意',
  surprised:'惊讶',curious:'疑惑',sad:'难过',angry:'生气',taunt:'挑衅',wink:'眨眼',soften:'柔化表情'};

function context(input){
  const state=normalizeState(input.state);
  const ctx={...input,state,locks:normalizeLocks(input.locks),scope:normalizeScope(input.scope),
    scene:normalizeScene(input.scene,state.duration),frame:sampleState(state),
    version:input.version??0,commands:[],steps:[],warnings:[],previewTime:state.time};
  const pending=new Map();
  ctx.key=(lane,seconds,value,ease)=>{
    // Never quantize a human stamp (e.g. 113/30 s) into an adjacent key.
    const existing=state.timeline?.tracks[lane]?.find(k=>Math.abs(k.time-seconds)<1e-6);
    const time=existing?.time??(Math.abs(seconds-state.time)<1e-8?state.time:round(seconds)),id=lane+':'+time;
    const prior=pending.get(id)?.value;
    const merged={...prior,...value};
    for(const k of ['bones','targets','faceControls','wardrobe']){
      if(prior?.[k]&&value[k])merged[k]={...prior[k],...value[k]};
    }
    const entry={op:'motion.key',lane,time,value:merged,ease:ease??existing?.ease??'smooth'};
    if(lane==='speech')entry.replace=true;
    pending.set(id,entry);
  };
  ctx.step=(start,end,label)=>ctx.steps.push({start:round(start),end:round(end),label});
  ctx.flush=()=>{
    ctx.commands.push(...[...pending.values()].sort((a,b)=>a.time-b.time));
    pending.clear();
  };
  return ctx;
}

function planFace(ctx,goal,start,end,local){
  if(!goal.emotion&&!goal.reveal&&!goal.furrow&&!goal.blink)return;
  if(!allow(ctx,'face')){ctx.warnings.push('保留未授权的表情轨。');return}
  const region=goal.region??'all';
  const requested=ctx.scope.channels??(ctx.selection?.channels?.length?ctx.selection.channels:undefined);
  const includeGaze=allow(ctx,'gaze')&&region==='all'&&!requested;
  const filtered=region!=='all'||requested!==undefined||ctx.locks.channels.length>0;
  const permission=k=>regions[region].test(k)&&(!requested||requested.includes(k))&&!ctx.locks.channels.includes(k);
  function apply(time,value,ease){
    const faceControls=Object.fromEntries(Object.entries(value.faceControls??{}).filter(([k])=>permission(k)));
    if(!filtered)ctx.key('face',time,value,ease);
    else if(Object.keys(faceControls).length)ctx.key('face',time,{faceControls},ease);
  }
  const at=u=>round(start+(end-start)*u);
  if(goal.reveal){
    const eye=includeGaze?eyeTarget(ctx,goal,start):null;
    const keys=revelationKeys({
      start,end,from:eye?.from??[-.16,-.29],to:[0,.01],region,includeGaze,
      holdSeconds:goal.holdSeconds,intensity:goal.gain??1
    });
    const pivot=keys.find(k=>k.lane==='face'&&k.value.expression==='surprised')?.time??at(.45);
    for(const k of keys){
      if(k.lane==='face')apply(k.time,k.value,k.ease);
      else {
        const v=k.value;
        if(eye) {
          const progress=Math.max(0,Math.min(1,(k.time-pivot)/(end-pivot)*2.4));
          // A direct aim at a near-waist IC hid the eyes behind the cap.
          // Let the eyes take most of the downward saccade; the head only
          // shadows it lightly, then returns to the lens during the insight.
          const nod=lerp([0,.60,1.08],eye.target,.30);
          v.targets={Head:lerp(nod,[0,.658,1.8],progress)};
        }
        ctx.key(k.lane,k.time,v,k.ease);
      }
    }
    ctx.step(start,pivot,'疑惑：一侧压眉，另一侧抬起');
    ctx.step(pivot,at(.75),'领悟：眨眼后抬眉，视线转移');
    ctx.step(at(.75),end,'开心：提颊、嘴角上扬后回落');
    ctx.previewTime=at(.81);
    return;
  }
  const id=goal.emotion??(goal.furrow?'curious':'neutral');
  const gain=goal.gain??1;
  const soft=id==='soften';
  const frames={
    wink:{eyeBlinkLeft:.985,eyeBlinkRight:.025,cheekSquintLeft:.46,mouthSmileLeft:.43},
    angry:{browDownLeft:.61,browDownRight:.72,eyeSquintLeft:.22,eyeSquintRight:.28,mouthPressLeft:.26,mouthPressRight:.36},
    sad:{browInnerUp:.65,mouthFrownLeft:.58,mouthFrownRight:.52,jawOpen:.06},
    curious:{browDownLeft:.2,browDownRight:.52,browOuterUpLeft:.56,browInnerUp:.29,eyeSquintRight:.26,jawOpen:.12},
    surprised:{browInnerUp:.78,browOuterUpLeft:.64,browOuterUpRight:.63,eyeWideLeft:.56,eyeWideRight:.52,jawOpen:.47},
    soften:{browDownLeft:.035,browDownRight:.04,browInnerUp:.09,eyeSquintLeft:.065,eyeSquintRight:.055,
      mouthSmileLeft:.23,mouthSmileRight:.2,cheekSquintLeft:.16,cheekSquintRight:.14,jawOpen:.025}
  };
  const smile=['smile','happy','excited','laugh'].indexOf(id);
  const original=ctx.frame.expressionControls??ctx.frame.faceControls;
  const controls=frames[id]??(smile<0?{}:{
    mouthSmileLeft:.48+.1*smile,mouthSmileRight:.45+.09*smile,
    cheekSquintLeft:.29+.12*smile,cheekSquintRight:.25+.12*smile,
    eyeSquintLeft:smile===2?.04:.13+.065*smile,eyeSquintRight:smile===2?.03:.12+.055*smile,
    jawOpen:[.05,.18,.34,.62][smile],browOuterUpLeft:smile===2?.61:.21,browOuterUpRight:smile===2?.57:.15
  });
  if(soft||id==='neutral'){
    for(const [k,v] of Object.entries(original))controls[k]??=soft?v*.32:0;
    if(filtered&&requested)for(const k of requested)if(CHANNELS.includes(k))controls[k]??=0;
  }
  const peak=soft?.33:.72;
  const style=soft?'smile':id;
  const value=(u)=>({expression:style,intensity:round(Math.min(1,u*peak*gain)),
    faceControls:Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,round(v*u*gain)]))});
  if(local){
    apply(ctx.previewTime,value(1));ctx.step(ctx.previewTime,ctx.previewTime,named[id]);return;
  }
  const startControls=Object.fromEntries(Object.keys(controls).map(k=>[k,original[k]??0]));
  apply(start,{expression:ctx.frame.expression,intensity:ctx.frame.intensity,faceControls:startControls});
  if(id==='wink'){
    apply(at(.24),{expression:'neutral',intensity:.5,faceControls:startControls});
    apply(at(.31),value(1));apply(at(.39),{expression:'smile',intensity:.45,faceControls:startControls});
  }else{
    apply(at(.38),value(1));apply(at(.84),value(.91));apply(end,value(.7));
  }
  ctx.step(start,end,named[id]+'：进入、保持与缓落');
}
function buildScore(intent,input,source){
  const ctx=context(input);
  const {state,scope}=ctx;
  if(intent.demo){
    if(restricted(ctx))throw Error('五段完整示范会重排六轨，请取消局部选区或仅描述要调整的局部。');
    const out=composeDemonstration({
      state,scene:ctx.scene,duration:intent.requested??10,beats:intent.spans?.map(({start,end,label})=>({start,end,label})),
      fps:state.timeline?.fps??30,rig:ctx.rig
    });
    return validate({...out,summary:'五段科普演示 · 观察、拿取、指向、领悟与展示'},input,ctx,source);
  }
  const selected=scope.range;
  const requested=intent.requested??state.duration;
  if(selected&&(selected[1]>state.duration||selected[1]-selected[0]<.1))
    throw RangeError('选择的时间段须在工程内且至少 0.1 秒。');
  if(selected&&intent.requested!==undefined&&intent.requested>selected[1])
    throw RangeError('请在已选时间段内编排，或先调整选区。');
  const begin=selected?.[0]??0,finish=selected?.[1]??requested;
  const config={op:'motion.configure'};
  if(requested>state.duration)config.duration=requested;
  if(intent.loop)config.loop=true;
  if(intent.dialogue){
    if(!allow(ctx,'speech'))throw Error('台词需要口型轨道的编辑权限。');
    if(!selected){config.speechText=intent.dialogue;config.speechTiming='text-estimate'}
  }
  if(Object.keys(config).length>1)ctx.commands.push(config);
  ctx.previewTime=round(begin+(finish-begin)*.78);
  for(const part of intent.spans){
    const {goal}=part,start=part.start??begin,end=part.end??finish;
    if(start<begin||end>finish)throw RangeError('请将各段时间放在当前选区内。');
    const before=ctx.steps.length;
    if(goal.protectedHands.length)ctx.warnings.push('保留'+goal.protectedHands.map(h=>h==='right'?'右手':'左手').join('和')+'及原有手部关键帧。');
    if(goal.clip){
      if(hasLimbScope(ctx))throw Error('全身动作会影响锁定或未选中的关节，请使用局部姿势。');
      const d=round(end-start);
      ctx.commands.push({op:'motion.clip',motion:goal.clip,start,duration:d,loop:!!intent.loop,fadeIn:Math.min(.23,d*.14),fadeOut:Math.min(.32,d*.17)});
      ctx.step(start,end,'复用动作库：'+goal.clip);
    }
    const local=planPose(ctx,goal,start,end);
    planFace(ctx,goal,start,end,local);
    if(ctx.steps.length===before&&!intent.dialogue)throw Error('本机规则没有识别到可编辑目标。请说明手、物体、表情或动作，也可以导入模型生成的 JSON。');
  }
  if(intent.dialogue){
    const speech=generateMandarin(intent.dialogue,{duration:finish-begin,offset:begin,intensity:.86});
    for(const k of speech)ctx.key('speech',k.time,k.value,k.ease);
    ctx.step(begin,finish,'台词：普通话拼音到口型');
    ctx.warnings.push('普通话口型按文字规则估时，不是声学强制对齐，也没有生成声音。');
  }
  ctx.flush();
  if(!ctx.commands.some(c=>['motion.key','motion.clip','scene.transform'].includes(c.op)))throw Error('所选部位不包含此动作的可编辑通道。');
  if(ctx.commands.length>256)throw Error('命令超过 256 条，请缩短台词或分段编排。');
  ctx.steps.sort((a,b)=>a.start-b.start);
  return validate({summary:summary(ctx.steps),commands:ctx.commands,steps:ctx.steps,warnings:[...new Set(ctx.warnings)],previewTime:ctx.previewTime},input,ctx,source);
}
function validate(plan,input,ctx,source){
  const version=ctx.version;
  const preview=previewCommands(ctx.state,plan.commands,{
    scene:input.scene,locks:ctx.locks,scope:ctx.scope,source:'ai',version
  });
  return {...plan,commands:preview.commands,source,version};
}
export function planPerformance(text,ctx={}){
  return buildScore(parseIntent(text,ctx),ctx,'local-rules');
}

// Original directed scores authored during development, not live inference.
// These come from explicit movement notation, never a keyword-to-sample switch.
// Commands are compiled in actor space and rechecked with the caller's locks.
const goal=(properties)=>({hands:[],protectedHands:[],region:'all',gain:1,...properties});
const examples={
  A:()=>({spans:[{goal:goal({hands:[
    {kind:'take',hand:'right',target:'pcb'},{kind:'point',hand:'left',target:'chip'}
  ],lean:true,headDown:true,look:'chip'})}]}),
  B:()=>({spans:[{goal:goal({reveal:true,holdSeconds:1.32,look:'chip',gain:.94})}]}),
  C:()=>({spans:[{goal:goal({hands:[{kind:'near',hand:'left',target:'pcb'}],
    protectedHands:['right'],turn:true,emotion:'soften',gain:.83})}]}),
  D:()=>({demo:true,requested:10,spans:['先看板面，再靠近','右手承重，抬板离台','左手食指引导视线','短暂疑惑，理解后微笑','回看镜头，向前展示']
    .map((label,i)=>({start:2*i,end:2*i+2,label}))})
};
export function authoredProposal(id,ctx={}){
  if(typeof id!=='string'||!Object.hasOwn(examples,id))throw TypeError('请选择 A、B、C 或 D。');
  const plan=buildScore(examples[id](),{...ctx,score:id==='A'?{grasp:.355}:undefined},'authored');
  return {...plan,provenance:{kind:'offline-score',model:'gpt-6.3-astra',effort:'persistent'}};
}
