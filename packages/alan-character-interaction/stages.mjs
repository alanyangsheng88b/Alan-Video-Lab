// SI metres in the actor frame, subject-right is negative X. Resting pose
// positions are not transformed twice: the calling planner keys local wrists.
import {Euler,Quaternion,Vector3} from 'three';
export const DEFAULT_POSITIONS={pcb:[0,.406,.118],chip:[.137,.442,.133],probe:[-.15,.46,.147]};
export const PCB_IC=[.042,.006,.0065];
export const dimensions={pcb:[.164,.106,.005],chip:[.034,.034,.009],probe:[.019,.175,.019]};
const delta=(p,offset)=>p.map((x,i)=>x+offset[i]);
const place=(p,q,offset)=>delta(p,new Vector3(...offset).applyQuaternion(q).toArray());
const pins={pcb:[.041,.007,.0325],chip:[.054,.027,.0335],probe:[.048,.003,.029]};
export function gripOffset(id,side,scale=1) {
  const [x,y,z]=pins[id],sign=side==='right'?1:-1;
  return [sign*(x+(id==='pcb'?dimensions.pcb[0]/2*scale:0)),y,z];
}
export function stagesFor({id='pcb',position=DEFAULT_POSITIONS[id],rotation=[0,0,0],scale=1}={}){
  if(!Object.hasOwn(dimensions,id))throw TypeError('无效的器件');
  const q=new Quaternion().setFromEuler(new Euler(...rotation,'XYZ'));
  const stage=(dy,dz)=>{
    const center=delta(position,[0,dy,dz]);
    const chip=place(center,q,(id==='pcb'?PCB_IC:[0,0,0]).map(n=>n*scale));
    const grip=side=>place(center,q,gripOffset(id,side,scale).map(n=>-n));
    const point=sign=>place(chip,q,[sign*.1038,.064,.024]);
    return {center,chip,right:grip('right'),left:point(1),rightGrip:grip('right'),leftGrip:grip('left'),
      rightPoint:point(-1),leftPoint:point(1)};
  };
  return {table:stage(0,0),hold:stage(.08,.017),lens:stage(.105,.064)};
}
export const STAGES=stagesFor();
