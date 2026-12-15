// V11 character rig only. Every key is intersected with real mesh bindings
// by expressionSupport. No artificial capture channels, time or textures.
import {faceSegmentWeight} from './face-pro-segments.mjs';
import {blinkEnvelope} from './face-channels.mjs';
import {v10PerformanceAt} from './v10-performance.mjs';

const pair=(k,l,r=l)=>({[k+'Left']:l,[k+'Right']:r});
const refine={
 neutral:{},
 smile:{...pair('mouthSmile',.59,.54),...pair('cheekSquint',.44,.39),...pair('eyeSquint',.18,.16),...pair('browOuterUp',.4,.35),browInnerUp:.28},
 happy:{...pair('mouthSmile',.97,.92),...pair('cheekSquint',.72,.67),...pair('eyeSquint',.12,.09),
  ...pair('browOuterUp',.41,.36),browInnerUp:.33,jawOpen:.19},
 laugh:{...pair('cheekSquint',.94,.9),...pair('eyeSquint',1),...pair('eyeBlink',.16,.14),
  ...pair('browOuterUp',.48,.52),jawOpen:.67},
 excited:{...pair('eyeWide',.97,.93),...pair('browOuterUp',.91,.89),browInnerUp:.85,
  ...pair('cheekSquint',.36),jawOpen:.51},
 smug:{mouthSmileLeft:.96,mouthSmileRight:.13,browDownRight:.53,eyeSquintRight:.54,cheekSquintLeft:.5},
 surprised:{...pair('eyeWide',1),...pair('browOuterUp',.95),browInnerUp:1,jawOpen:.91,mouthFunnel:.84},
 curious:{browOuterUpLeft:1,browDownRight:.69,eyeSquintRight:.52,eyeWideLeft:.66,mouthFrownRight:.38,jawOpen:.18},
 sad:{...pair('mouthFrown',.87,.8),...pair('browDown',.26,.21),...pair('eyeSquint',.32,.28),browInnerUp:1},
 angry:{...pair('browDown',1,.97),...pair('eyeSquint',.36,.31),...pair('noseSneer',.63,.67),
  ...pair('mouthUpperUp',.65),...pair('mouthLowerDown',.41),jawOpen:.16},
 taunt:{mouthSmileRight:.98,browDownLeft:.69,eyeSquintLeft:.82,eyeWideRight:.41,cheekSquintRight:.52},
 // A smiling wink closes on the upward squint arc rather than the lower
 // blink arc. limitLids budgets both weights to keep the seal intact.
 wink:{eyeBlinkLeft:.31,eyeSquintLeft:1,eyeWideRight:.52,browOuterUpRight:.66,browDownLeft:.14,
  cheekSquintLeft:.81,mouthSmileLeft:.8,mouthSmileRight:.36}
};
export function v11Refinement(id){return Object.hasOwn(refine,id)?refine[id]:{}}

// Whole-face acts take a different timing path for each muscle group.
// Begin and end at the authored boundaries even on a one-frame clip.
// Local eye/mouth/brow edits preserve their exact original timing.
export function prepareV11Layers(item,keys){
 if(item.group!=='all')return [{item,keys}];
 const groups=[{},{},{}];
 for(const [name,value] of Object.entries(keys)){
  const index=/^brow/.test(name)?0:/^(?:eye|nose|cheek)/.test(name)?1:2;
  groups[index][name]=value;
 }
 return groups.flatMap((keys,i)=>{
  if(!Object.keys(keys).length)return [];
  const early=i===0?.74:i===1?.88:1;
  const late=i===0?1:i===1?.88:.77;
  return [{item:{...item,entry:item.entry*early,exit:item.exit*late},keys}];
 });
}

// [pitch, yaw, roll] in degrees, [gaze X,Y]. The head lags the eyes; a
// laugh gets a soft recoil rather than landing on a frozen tilted portrait.
const direction={
 smile:[-1,0,1,0,.09],happy:[-2,1,1,.14,.12],laugh:[-6,0,2,0,.2],
 excited:[-4,0,0,0,.13],smug:[-3,4,7,-.63,.32],surprised:[-5,0,0,0,.06],
 curious:[-2,4,8,.64,.61],sad:[5,-2,-2,-.15,-.52],angry:[3,0,0,0,.12],
 taunt:[-3,-5,6,-.54,.24],wink:[-1,2,7,.31,.13]
};
const clamp=(v,limit)=>Math.min(limit,Math.max(-limit,v));
export function v11PerformanceAt(t,face){
 const seeded=Number.isInteger(face?.performanceSeed);
 const base=seeded?v10PerformanceAt(t,face.performanceSeed,face.speech):null;
 if(!face?.clips?.length)return base;
 let sum=0,gx=0,gy=0,active=false;
 const angles=[0,0,0];
 for(const item of face.clips){
  if(item.group!=='all'||!Object.hasOwn(direction,item.preset))continue;
  const eye=faceSegmentWeight(item,t);
  if(eye<=0)continue;
  active=true;
  const dt=t-item.start;
  const head=faceSegmentWeight(item,t-Math.min(.08,item.entry*.24));
  const weight=Math.min(eye,head);
  const [pitch,yaw,roll,x,y]=direction[item.preset];
  const laugh=item.preset==='laugh'?Math.sin(dt*12.8)*Math.sin(dt*2.8)*1.6:0;
  angles[0]+=weight*(pitch+laugh);angles[1]+=weight*yaw;angles[2]+=weight*roll;
  gx+=eye*x;gy+=eye*y;sum+=eye;
 }
 if(!active)return base;
 const out=base??{head:[0,0,0],eyeX:0,eyeY:0,chest:0,blink:blinkEnvelope(t),emphasis:0};
 const norm=1/Math.max(1,sum);
 const head=out.head.map((v,i)=>v+angles[i]*norm*Math.PI/180);
 const drift=1-.72*Math.min(1,sum);
 return {...out,head,eyeX:clamp(out.eyeX*drift+norm*gx,1),eyeY:clamp(out.eyeY*drift+norm*gy,1)};
}
