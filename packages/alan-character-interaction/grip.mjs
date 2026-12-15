// G4, relative to the neutral/attention finger pose. These are anatomical
// curl axes in the *individual local joint frames*, not mirrored XYZ. Derived
// from the canonical 65-bone rig's open/fist deltas via the V1.1 grip solver.
// Other gestures may already contain finger animation: this additive control
// intentionally does not change the underlying preset or elbow targets.
import {Euler,Quaternion,Vector3} from 'three';

const digits=['Thumb','Index','Middle','Ring','Pinky'];
const axes={
  Left:[
    [-.378182,-.925731],[-.406242,-.913766],[-.406248,-.913763],
    [-.065110,-.997878],[-.073613,-.997287],[-.073599,-.997288],
    [-.050564,-.998721],[-.048901,-.998804],[-.048908,-.998803],
    [-.030169,-.999545],[-.027648,-.999618],[-.027659,-.999617],
    [-.017528,-.999846],[0,-1],[0,-1]
  ],
  Right:[
    [-.498096,-.867122],[-.530020,-.847985],[-.530023,-.847983],
    [.067601,-.997712],[-.937658,-.347559],[-.937659,-.347557],
    [.051549,-.998670],[-.372699,.927952],[-.372702,.927951],
    [.999498,.031686],[.667907,.744245],[.667909,.744243],
    [-.676795,-.736171],[.388491,-.921452],[.388494,-.921451]
  ]
};
const start=[[-.020,-.017,-.013],[-.137567,-.215,-.138391],[-.137567,-.215,-.138391],[-.143966,-.225,-.144828],[-.150364,-.235,-.151264]];
const span=[[.44,.374,.286],[.835,1.305,.84]];
const title=s=>typeof s==='string'?s.charAt(0).toUpperCase()+s.slice(1).toLowerCase():'';
export function gripPose(side,amount,digit){
  const hand=title(side),which=digit==null||digit==='all'?null:title(digit);
  if(!Object.hasOwn(axes,hand)||!Number.isFinite(amount)||amount<0||amount>1||
     (which!==null&&!digits.includes(which))) throw TypeError('Alan: 无效的手指或抓握力度');
  const bones={};
  for(const [d,name] of digits.entries()){
    if(which && which!==name)continue;
    for(let j=0;j<3;j++){
      const [x,z]=axes[hand][d*3+j];
      const angle=start[d][j]+amount*span[d?1:0][j];
      const q=new Quaternion().setFromAxisAngle(new Vector3(x,0,z).normalize(),angle);
      const offset=new Euler().setFromQuaternion(q,'XYZ').toArray().slice(0,3);
      if(hand==='Right'&&name==='Index'&&j===1) offset[0]=Math.max(-53*Math.PI/180,offset[0]);
      bones[hand+'Hand'+name+(j+1)]=offset;
    }
  }
  return bones;
}
export function handPose(side,style,amount=1){
  const profiles={grip:[.445,.782,.746,.746,.79],point:[.27,0,.60,.68,.70],open:[0,0,0,0,0]};
  if(!Object.hasOwn(profiles,style)||!Number.isFinite(amount)||amount<0||amount>1)
    throw TypeError('Alan: 无效的手势');
  const controls={};
  for(const [i,digit] of digits.entries()){
    Object.assign(controls,gripPose(side,amount*profiles[style][i],digit));
  }
  // Authored wrist offsets are additive to the solved palm orientation.
  controls[title(side)+'Hand']=[0,0,0];
  return controls;
}
