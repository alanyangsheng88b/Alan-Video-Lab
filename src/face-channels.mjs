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
const visemeNames=['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv'];
const legacy=new Set([...visemeNames,'mouthSmile','mouthOpen','browRaise','browUp','blink','eyeBlink']);
const invalid=()=>{throw Error('面部曲线无效：使用有序的 {time,value}，标准通道名和 0 到 1 的权重')};
const object=o=>o&&typeof o==='object'&&!Array.isArray(o);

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
 const visemeCount=visemeNames.filter(k=>available.has(k)).length;
 const any=re=>[...available].some(k=>re.test(k));
 const capabilities={
  arkitChannels,arkitCount:arkitChannels.length,visemeCount,
  smile:any(/smile/i),brow:any(/^brow(InnerUp|OuterUp|Raise|Up)/),blinkLeft:available.has('eyeBlinkLeft'),blinkRight:available.has('eyeBlinkRight'),
  blink:any(/blink/i),mouth:visemeCount>0||any(/^(jawOpen|mouthOpen|mouthFunnel|mouthPucker|mouthClose|mouthStretch|mouthRollLower)/),
  gaze:hasEyeMeshes||any(/^eyeLook/),gazeMeshes:hasEyeMeshes,expression:any(/smile|brow|frown/i)
 };
 return {bindings,capabilities};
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
export function driveFaceChannels(rig,{blink=0,expression=[0,0,0,0],serious=false,visemes=null,speech=0,explicit={},lookX=0,lookY=0}){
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
 visemeNames.forEach((name,i)=>values[name]=[aa,ee,oh,ou,mbp,fv][i]);
 let drivenCount=0;
 for(const name of rig.capabilities.arkitChannels)if(Object.hasOwn(explicit,name)){values[name]=explicit[name];drivenCount++}
 for(const {weights,i,channel} of rig.bindings)weights[i]=Math.max(0,Math.min(1,values[channel]??0));
 return {drivenCount};
}
export function describeFace(caps){
 const mouth=caps.visemeCount?caps.visemeCount+'/6 口型':caps.mouth?'口部形变':'无口型';
 return 'ARKit '+caps.arkitCount+'/52 · '+mouth+' · '+(caps.blink?'可眨眼':'无眨眼')+' · '+(caps.gaze?'可转眼':'无眼动');
}
