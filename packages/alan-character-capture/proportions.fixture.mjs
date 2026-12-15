// Analytic, synthetic pose landmarks for comparisons ONLY. Not video inference.
// Y up, actor's left is screen-right; media axes y and z are inverted below.
import {Vector3} from 'three';
const v=(x,y,z)=>new Vector3(x,y,z);
const shapes={
  compact:[1.12,.88,.56,1.13],standard:[1.72,.79,.55,1.29],tall:[2.04,.67,.42,1.35],
  broad:[1.30,1.03,.74,1.24],longLeg:[2.35,.72,.48,1.40],shortLeg:[1.18,.78,.54,1.29]
};
export const bodyShapes=Object.keys(shapes);
// Analytical two-link source (separate from the target IK solver).
function hinge(a,b,length,pole){
  const line=b.clone().sub(a),axis=line.clone().normalize();
  const normal=pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  return a.clone().lerp(b,.5).addScaledVector(normal,Math.sqrt(Math.max(0,(length*length-line.lengthSq())*.25)));
}

export function squatFrame(t,shape='longLeg',depth=1,{shift=0,yaw=0,roll=-.2,cross=.16,lean=.22,zoom=.159}={}){
  const [leg,width,pelvis,reach]=shapes[shape];
  const hipHeight=leg*(.90-.255*depth);
  const hip=v(shift,hipHeight,0),shoulder=v(-Math.sin(roll)*Math.cos(lean),Math.cos(roll)*Math.cos(lean),Math.sin(lean)).add(hip);
  const p=Array(33).fill(null);
  for(const i of [0,1]){
    const s=i?-1:1;
    const root=p[23+i]=v(pelvis*.5*s,0,0).add(hip);
    const ankle=p[27+i]=v(s*(pelvis*.5+.48),0,0);
    p[25+i]=hinge(root,ankle,leg,v(.18*s,0,1));
    p[29+i]=ankle.clone().add(v(0,-.076,-.058));p[31+i]=ankle.clone().add(v(.04*s,-.076,.16));
    const arm=p[11+i]=v(width*.5*s*Math.cos(roll),width*.5*s*Math.sin(roll),0).add(shoulder);
    const wrist=p[15+i]=v(-cross*s,.025*s,.405+.063*s).add(hip.clone().lerp(shoulder,.48));
    p[13+i]=hinge(arm,wrist,reach,v(.74*s,-.9,.05));
  }
  const worldLandmarks=p.map(pt=>{
    if(!pt)return null;
    pt.applyAxisAngle(v(0,1,0),yaw);
    return {x:pt.x,y:-pt.y,z:-pt.z,visibility:.99};
  });
  const landmarks=worldLandmarks.map(pt=>pt&&({x:.5+pt.x*zoom,y:.84+pt.y*zoom,z:pt.z*zoom,visibility:.99}));
  return {t,pose:{landmarks,worldLandmarks},hands:[]};
}
export function squatTake(shape='longLeg'){
  return Array.from({length:49},(_,i)=>{
    const depth=.5-.5*Math.cos(i*Math.PI/24);
    return squatFrame(i/24,shape,depth,{lean:depth*.22,roll:-depth*.2,cross:depth*.32-.16,shift:.055*depth});
  });
}
