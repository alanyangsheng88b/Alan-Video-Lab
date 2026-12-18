// Apple's ARFaceAnchor.BlendShapeLocation convention is subject-relative.
// A binding is NOT certification of anatomical quality or a tracking source.
const paired=prefixes=>prefixes.flatMap(n=>[n+'Left',n+'Right']);
export const ARKIT_CHANNELS=Object.freeze([
 ...paired(['eyeBlink','eyeLookDown','eyeLookIn','eyeLookOut','eyeLookUp','eyeSquint','eyeWide']),
 'jawForward','jawLeft','jawRight','jawOpen','mouthClose','mouthFunnel','mouthPucker','mouthLeft','mouthRight',
 ...paired(['mouthSmile','mouthFrown','mouthDimple','mouthStretch']),
 'mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper',
 ...paired(['mouthPress','mouthLowerDown','mouthUpperUp','browDown']),
 'browInnerUp',...paired(['browOuterUp']),'cheekPuff',...paired(['cheekSquint','noseSneer']),'tongueOut'
]);
const names=new Map();
for(const name of ARKIT_CHANNELS){
 names.set(name.toLowerCase(),name);
 names.set(name.replace(/Left$/,'L').replace(/Right$/,'R').toLowerCase(),name);
}
const canonical=name=>typeof name==='string'&&name.length<=64?names.get(name.toLowerCase().replace(/[ ._-]/g,'')):undefined;
export const VISEME_CHANNELS=['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv'];
export const V9_ORAL_CORRECTIVES=Object.freeze(['mouthV9Grin','mouthV9Round']);
const legacy=new Set([...VISEME_CHANNELS,...V9_ORAL_CORRECTIVES,'mouthSmile','mouthOpen','browRaise','browUp','blink','eyeBlink']);
const invalid=()=>{throw Error('面部曲线无效：使用有序的 {time,value}，标准通道名和 0 到 1 的权重')};
const object=o=>o&&typeof o==='object'&&!Array.isArray(o);

export const IRIS_CONTROLS=['irisLeft','irisRight','irisUp','irisDown'];
// Blinks and legacy smile remain in the original four-weight expression keys.
const independent=new Set([...ARKIT_CHANNELS.filter(id=>!id.startsWith('eyeBlink')),...VISEME_CHANNELS,...IRIS_CONTROLS,...V9_ORAL_CORRECTIVES]);
const oralAccents=new Set(['viseme_aa','viseme_oh']);
export function validateFaceControls(raw,duration,accentsOnly=false){
 if(!object(raw)||!Object.keys(raw).length)invalid();
 const controls={};
 for(const [id,keys] of Object.entries(raw)){
  if(!(accentsOnly?oralAccents:independent).has(id)||!Array.isArray(keys)||!keys.length||keys.length>120)invalid();
  let last=-1;
  controls[id]=keys.map(k=>{
   if(!object(k)||Object.keys(k).some(p=>p!=='time'&&p!=='value'))invalid();
   const {time,value}=k;
   if(!Number.isFinite(time)||time<0||time>duration||time<=last||!Number.isFinite(value)||value<0||value>1)invalid();
   last=time;return {time,value};
  });
 }
 return controls;
}

// The persisted track is rectangular. Only its columns override automatic
// animation; a missing value in an authored column means neutral on that key.
export function validateFaceTrack(track,duration){
 if(!object(track)||Object.keys(track).some(k=>k!=='channels'&&k!=='keys'))invalid();
 const {channels,keys}=track;
 if(!Array.isArray(channels)||!channels.length||channels.length>52||channels.some(k=>!ARKIT_CHANNELS.includes(k))||new Set(channels).size!==channels.length)invalid();
 if(!Array.isArray(keys)||!keys.length||keys.length>601)invalid();
 let last=-1;
 return {channels:[...channels],keys:keys.map(k=>{
  if(!object(k)||Object.keys(k).some(k=>k!=='time'&&k!=='value'))invalid();
  const {time,value}=k;
  if(!Number.isFinite(time)||time<0||time>duration||time<=last||!Array.isArray(value)||value.length!==channels.length||value.some(v=>!Number.isFinite(v)||v<0||v>1))invalid();
  last=time;return {time,value:[...value]};
 })};
}
export function parseFaceTrack(raw,duration){
 if(!Array.isArray(raw)||!raw.length||raw.length>601)invalid();
 const channels=new Set(),rows=raw.map(k=>{
  if(!object(k)||!object(k.value)||Object.keys(k).some(key=>key!=='time'&&key!=='value'))invalid();
  const row=new Map();
  for(const [name,v] of Object.entries(k.value)){
   const channel=canonical(name);
   if(!channel||row.has(channel))invalid();
   channels.add(channel);row.set(channel,v);
  }
  return {time:k.time,row};
 });
 return validateFaceTrack({channels:[...channels],keys:rows.map(({time,row})=>({time,value:[...channels].map(c=>row.has(c)?row.get(c):0)}))},duration);
}

function hasMovement(geometry,i){
 const base=geometry.attributes.position,attr=geometry.morphAttributes?.position?.[i];
 if(!base||!attr||base.count!==attr.count)return false;
 let moves=false;
 for(let j=0;j<attr.count;j++){
  const x=attr.getX(j)-(geometry.morphTargetsRelative?0:base.getX(j));
  const y=attr.getY(j)-(geometry.morphTargetsRelative?0:base.getY(j));
  const z=attr.getZ(j)-(geometry.morphTargetsRelative?0:base.getZ(j));
  if(!Number.isFinite(x+y+z))return false;
  if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>1e-6)moves=true;
 }
 return moves;
}
export function bindFaceChannels(meshes,hasEyeMeshes,subjectSide){
 const bindings=[],available=new Set();
 for(const mesh of meshes){
  for(const [raw,i] of Object.entries(mesh.morphTargetDictionary)){
   let channel=canonical(raw)??(legacy.has(raw)?raw:null);
   if(!channel||!Number.isInteger(i)||i<0||i>=mesh.morphTargetInfluences.length||!hasMovement(mesh.geometry,i))continue;
   // Some legacy eyelids were named in screen space. Never swap sides on
   // ordinary ARKit meshes, or infer anatomy from the camera orientation.
   if(/^eyeBlink(Left|Right)$/.test(channel)&&mesh.parent?.name==='Alan_Facial_V3_1_HeadFollower'&&/^Alan_(Lid|Lash)(Upper|Lower)_[LR]$/.test(mesh.name)){
    const side=subjectSide?.(mesh);if(side)channel='eyeBlink'+side;
   }
   bindings.push({weights:mesh.morphTargetInfluences,i,channel});available.add(channel);
  }
 }
 const arkitChannels=ARKIT_CHANNELS.filter(k=>available.has(k));
 const visemeCount=VISEME_CHANNELS.filter(k=>available.has(k)).length;
 const any=re=>[...available].some(k=>re.test(k));
 const capabilities={
  boundChannels:[...available],arkitChannels,arkitCount:arkitChannels.length,visemeCount,
  smile:any(/smile/i),brow:any(/^brow(InnerUp|OuterUp|Raise|Up)/),blinkLeft:available.has('eyeBlinkLeft'),blinkRight:available.has('eyeBlinkRight'),
  blink:any(/blink/i),mouth:visemeCount>0||any(/^(jawOpen|mouthOpen|mouthFunnel|mouthPucker|mouthClose|mouthStretch|mouthRollLower)/),
  gaze:hasEyeMeshes||any(/^eyeLook/),gazeMeshes:hasEyeMeshes,expression:any(/smile|brow|frown/i)
 };
 return {bindings,capabilities,bound:available};
}

const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
export function blinkEnvelope(t){
 // Absolute time: different intervals, short closure, slower reopening.
 const phase=t%12.8;
 for(const close of [2,5.9,8.65,12.12]){
  const d=phase-close;
  if(d>=-.085&&d<=.17)return smooth((d+.085)/.085)*smooth((.17-d)/.15);
 }
 return 0;
}
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;

// Imported channels own their inputs. Eyelids close over, never through, a
// squint or a wide eye. Antagonists cancel on their own anatomical side.
function limitLids(values,side){
 const closed=unit(values['eyeBlink'+side]);
 const difference=unit(values['eyeWide'+side])-unit(values['eyeSquint'+side]);
 values['eyeWide'+side]=(1-closed)*Math.max(0,difference);
 values['eyeSquint'+side]=(1-closed)*Math.max(0,-difference);
}

// Opposite translations share one anatomical axis. Cancel antagonists on
// local curves only; never write back an adjustment to the captured track.
// A bilateral recording remains authoritative on both of its columns.
function limitLateral(values,bound,explicit,left,right){
 const l=bound.has(left)?unit(values[left]):0,r=bound.has(right)?unit(values[right]):0;
 if(!l&&!r)return;
 const capturedLeft=Object.hasOwn(explicit,left),capturedRight=Object.hasOwn(explicit,right);
 const contact=bound.has('viseme_mbp')?1-unit(values.viseme_mbp):1;
 if(!capturedLeft)values[left]=Math.max(0,l-r)*contact;
 if(!capturedRight)values[right]=Math.max(0,r-l)*contact;
}

const oral=['mouthOpen','jawOpen','mouthSmile','mouthSmileLeft','mouthSmileRight','mouthFrownLeft','mouthFrownRight'];
function mixMouth(values,bound,controls){
 // Use a single deformation budget on rigs with both surface visemes and
 // an additional jaw. Without a measured viseme, the ARKit fallback remains
 // available. We never normalize a recording on disk or mutate its tracks.
 const amount=name=>bound.has(name)?unit(values[name]):0;
 let voiced=0,manual=0;
 for(const id of VISEME_CHANNELS){
  voiced+=amount(id);
  if(bound.has(id))manual+=unit(controls[id]);
 }
 const voicedScale=1/Math.max(1,voiced);
 const remaining=Math.max(0,1-voiced);
 const manualScale=manual>0?Math.min(1,remaining/manual):0;
 for(const id of VISEME_CHANNELS)values[id]=amount(id)*voicedScale+unit(controls[id])*manualScale;
 const budget=Math.max(0,remaining-manual*manualScale);
 const closed=Math.max(amount('mouthClose'),amount('viseme_mbp'));
 for(const id of ['mouthOpen','jawOpen'])values[id]=amount(id)*(1-closed);
 // The four independent lip lifts must also honor authored m/b/p
 // contact, including when they came from legacy advanced controls.
 const lipContact=amount('viseme_mbp');
 for(const side of ['Left','Right'])for(const prefix of ['mouthUpperUp','mouthLowerDown']){
  const key=prefix+side;
  if(bound.has(key))values[key]=amount(key)*(1-lipContact);
 }

 // Left and right smiles move separate corners. Do not halve a symmetric
 // expression, but do not stack an extra legacy smile on top either.
 const left=amount('mouthSmileLeft')+amount('mouthFrownLeft');
 const right=amount('mouthSmileRight')+amount('mouthFrownRight');
 const demand=amount('mouthOpen')+amount('jawOpen')+amount('mouthSmile')+Math.max(left,right);
 if(demand>budget)for(const id of oral)values[id]=amount(id)*budget/demand;
}


// A physical axis must move THIS exact primitive. A target name alone (or a
// binding on another primitive) must never disable the legacy mesh fallback.
export function v11GazeAxes(rig,mesh){
 if(!rig.capabilities.reconstructedV11)return 0;
 const live=new Set(rig.bindings.filter(b=>b.weights===mesh.morphTargetInfluences).map(b=>b.channel));
 let mask=0;
 for(const side of ['Left','Right']){
  if(live.has('eyeLookIn'+side)&&live.has('eyeLookOut'+side))mask|=1;
  if(live.has('eyeLookUp'+side)&&live.has('eyeLookDown'+side))mask|=2;
 }
 return mask;
}

// One signed muscle axis. A captured *zero* must clear procedural movement
// on its opposing side, too. Never rewrite the original capture or user keys.
function v11Axis(values,bound,explicit,controls,a,b){
 if(!bound.has(a)||!bound.has(b))return;
 const owns=o=>Object.hasOwn(o,a)||Object.hasOwn(o,b);
 const src=owns(explicit)?explicit:owns(controls)?controls:values;
 const value=unit(src[a])-unit(src[b]);
 values[a]=Math.max(0,value);values[b]=Math.max(0,-value);
}
function constrainV11(values,bound,explicit,controls,narrated){
 for(const side of ['Left','Right']){
  v11Axis(values,bound,explicit,controls,'eyeLookIn'+side,'eyeLookOut'+side);
  v11Axis(values,bound,explicit,controls,'eyeLookUp'+side,'eyeLookDown'+side);
 }
 if(!bound.has('tongueOut'))return;
 const amount=id=>bound.has(id)?unit(values[id]):0;
 const seal=Math.max(amount('mouthClose'),amount('viseme_mbp'),Math.min(amount('mouthPressLeft'),amount('mouthPressRight')));
 const articulated=VISEME_CHANNELS.some(k=>amount(k)>0);
 // tongueOut carries its own lip, jaw, tongue and lower-teeth deltas.
 // A voiced take owns articulation even on inter-phoneme silences.
 const tongue=values.tongueOut=narrated||articulated?0:amount('tongueOut')*(1-seal);
 const room=(1-seal)*(1-tongue);
 for(const id of ['jawForward','mouthFunnel','mouthPucker','mouthRollLower','mouthRollUpper','mouthV9Round','mouthV9Grin'])
  values[id]=amount(id)*room;
 // mixMouth already budgets bilabial phonemes and mouthClose for jawOpen.
 values.jawOpen=amount('jawOpen')*(1-tongue)*(1-Math.min(amount('mouthPressLeft'),amount('mouthPressRight')));
 for(const side of ['Left','Right']){
  const press=amount('mouthPress'+side);
  const localRoom=(1-Math.max(press,amount('mouthClose')))*(1-tongue);
  for(const prefix of ['mouthUpperUp','mouthLowerDown','mouthStretch']){
   const id=prefix+side;values[id]=amount(id)*localRoom;
  }
 }
}

export function driveFaceChannels(rig,{blink=0,expression=[0,0,0,0],serious=false,visemes=null,speech=0,explicit={},controls={},layers=[],lookX=0,lookY=0}){
 const [smile,brow,left,right]=expression;
 const [aa,ee,oh,ou,mbp,fv]=visemes??[speech,0,0,0,0,0];
 const jaw=visemes?.length ? .78*aa+.23*ee+.56*oh+.26*ou+.08*fv:speech;
 const values={blink:Math.max(blink,left,right),eyeBlinkLeft:Math.max(blink,left),eyeBlinkRight:Math.max(blink,right),
  mouthSmile:smile,browInnerUp:brow,browRaise:brow,browUp:brow,mouthOpen:jaw,jawOpen:jaw,
  mouthClose:mbp,mouthFunnel:oh,mouthPucker:ou,mouthRollLower:fv,
  eyeLookInLeft:-lookX,eyeLookOutRight:-lookX,eyeLookInRight:lookX,eyeLookOutLeft:lookX
 };
 values.eyeBlink=values.blink;
 for(const side of ['Left','Right']){
  values['mouthSmile'+side]=smile;values['browOuterUp'+side]=brow;
  values['mouthFrown'+side]=serious ? .2:0;values['browDown'+side]=serious ? .24:0;
  values['mouthPress'+side]=mbp;values['mouthStretch'+side]=ee;
  values['eyeLookUp'+side]=lookY;values['eyeLookDown'+side]=-lookY;
 }
 VISEME_CHANNELS.forEach((name,i)=>values[name]=[aa,ee,oh,ou,mbp,fv][i]);
 let drivenCount=0;
 for(const name of rig.capabilities.arkitChannels){
  if(Object.hasOwn(explicit,name)){values[name]=explicit[name];drivenCount++}
  else if(Object.hasOwn(controls,name)){
   // A zero expression must not silence the ongoing narration.
   const spoken=/^(?:jawOpen|mouth(?:Close|Funnel|Pucker|RollLower|PressLeft|PressRight|StretchLeft|StretchRight))$/.test(name);
   values[name]=spoken?Math.max(unit(values[name]),controls[name]):controls[name];
  }
 }
 // Additive layer transport. Captured channels and phoneme curves are not
 // replaced by expressions; during narration the base mouth/closure wins.
 const blockedCorrectives=!!visemes||speech>0||Object.keys(explicit).some(k=>/^(jaw|mouth|tongue)/.test(k))||
  Object.keys(controls).some(k=>/^(jaw|viseme_)/.test(k));
 const correction=Object.fromEntries(V9_ORAL_CORRECTIVES.map(k=>[k,blockedCorrectives?0:unit(controls[k])]));
 const layerOral={};
 for(const layer of layers){
  const w=unit(layer.strength);
  for(const [name,value] of Object.entries(layer.weights)){
   if(!rig.bound.has(name)||Object.hasOwn(explicit,name))continue;
   if(V9_ORAL_CORRECTIVES.includes(name)){
    if(!blockedCorrectives)correction[name]+=w*(unit(value)-correction[name]);
    continue;
   }
   if(name.startsWith('viseme_')){
    if(!visemes&&!speech&&!Object.hasOwn(controls,name)){
     // A fading segment must not "own" the channel until its last
     // nonzero frame. Composite silent accents just like other targets.
     const prior=layerOral[name]??0;
     layerOral[name]=prior+(unit(value)-prior)*w;
    }
    continue;
   }
   if((visemes||speech)&&/^(jaw|tongue|mouth(?!Smile|Frown|Dimple))/.test(name))continue;
   const base=unit(values[name]);
   values[name]=base+(unit(value)-base)*w;
   if(/^eyeBlink|^blink$/.test(name))values[name]=Math.max(unit(blink),values[name]);
  }
 }
 for(const side of ['Left','Right'])limitLids(values,side);
 mixMouth(values,rig.bound,{...layerOral,...controls});
 limitLateral(values,rig.bound,explicit,'jawLeft','jawRight');
 limitLateral(values,rig.bound,explicit,'mouthLeft','mouthRight');
 // Correctives are real delta fields, not ARKit channels. Never compound
 // the two extreme oral silhouettes or override measured articulation.
 const correctionSum=Math.max(1,Object.values(correction).reduce((a,b)=>a+b,0));
 for(const name of V9_ORAL_CORRECTIVES)if(rig.bound.has(name))values[name]=correction[name]/correctionSum;
 if(rig.capabilities.reconstructedV11)constrainV11(values,rig.bound,explicit,controls,!!visemes||speech>0);
 const applied={};
 for(const {weights,i,channel} of rig.bindings)applied[channel]=weights[i]=unit(values[channel]);
 return {drivenCount,applied};
}
export function describeFace(caps){
 const mouth=caps.visemeCount?caps.visemeCount+'/6 口型':caps.mouth?'口部形变':'无口型';
 return 'ARKit '+caps.arkitCount+'/52 · '+mouth+' · '+(caps.blink?'可眨眼':'无眨眼')+' · '+(caps.gaze?'可转眼':'无眼动');
}
