// Deterministic adaptation of Alan 3D Lab src/alan-motion.js (original same-model rig).
// Motion is sampled from clip time/phase rather than a frame-rate-dependent slerp.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
export function naturalMotion(mode,phase,t,actionTime=t,duration=Infinity){
 const moving=mode==='walk'||mode==='run',run=mode==='run',amp=run?1:.5,p=2*Math.PI*phase;
 const sides={};const wave=smooth(actionTime/.27)*smooth((1.9-actionTime)/.3),gestureWeight=mode==='wave'?wave:['point','explain','think','show'].includes(mode)?smooth(t/.28)*smooth((duration-t)/.30):1;
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1,s=Math.sin(p+(side==='Left'?0:Math.PI)),opposite=-s;
  let lower=1.34,forward=moving?opposite*.65*amp:.035*Math.sin(t*2.2+sign),bend=run?1.25:mode==='walk'?.30:.16,spread=0,hand='relax';
  if(run){lower=1.28;forward+=.10;bend+=.15*s;hand='run'}
  if(mode==='wave'&&side==='Left'){lower=1.34-wave*1.82;forward=.16*wave;bend=.16+wave*.96;spread=.10*Math.sin(actionTime*12)*wave;hand='wave'}
  if(mode==='explain'){lower=1.30;forward=.26+.09*Math.sin(t*2.3+sign*.8);bend=.90+.13*Math.sin(t*2.8+sign);hand='explain'}
  if(mode==='show'){lower=1.05;forward=.36;bend=.75;hand='show'}
  if(mode==='think'&&side==='Right'){lower=1.34;forward=.46;bend=1.75;hand='think'}
  if(mode==='jump'){lower=1.06;forward=.38;bend=.45;hand='relax'}
  if(mode==='point'&&side==='Left'){hand='point';lower=1.22;forward=.33;bend=.45}
  if(['point','explain','think','show'].includes(mode)){lower=1.34+(lower-1.34)*gestureWeight;forward*=gestureWeight;bend=.16+(bend-.16)*gestureWeight}
  sides[side]={lower,forward,bend:clamp(bend,.08,2.2),spread,hand,sign,legPhase:s};
 }
 return {moving,run,gestureWeight,arms:sides,lean:moving?.085*amp:mode==='jump'?.06:0,torsoYaw:moving?Math.sin(p)*.055*amp:0,hipYaw:moving?Math.sin(p)*-.025*amp:0,headYaw:Math.sin(t*1.7)*.024,bob:moving?Math.abs(Math.sin(p))*.025*amp:.004*Math.sin(t*2.2),swingLift:run?.11:.055};
}
export function fingerCurl(hand,digit,joint){
 const profiles={relax:[.16,.25,.16],run:[.48,.76,.55],wave:[.065,.09,.06],explain:[.13,.20,.12],show:[.12,.19,.10],think:[.38,.58,.40],point:[.43,.68,.46]};
 if(digit==='Thumb')return (hand==='run'?.28:hand==='point'?.23:.10)*[1,.85,.65][joint-1];
 if(hand==='point'&&digit==='Index')return [.03,.035,.025][joint-1];
 const amount=(profiles[hand]??profiles.relax)[joint-1],scale=digit==='Pinky'?1.08:digit==='Ring'?1.04:1;
 return amount*scale;
}
