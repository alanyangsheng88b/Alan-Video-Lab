// Offline sampling against an independent instance of the approved rig.
// The original actor, selected time, transport, undo stack and scene are never
// mutated. Bake and validation both sample absolute seconds, including the end.
import {Group,Matrix4,Vector3} from 'three';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {sampleState} from '../alan-character-core/index.mjs';
import {normalizeScene} from '../alan-character-command/schema.mjs';
import {rotationLimits} from '../alan-character-rig/index.mjs';

// G4 eyelids: row 0 is the moving margin. Project deformed margin samples
// onto triangles of the *actual* eye white. This is a depth test in the eye
// shell's local +Z, not a blanket self-collision or iris visibility guarantee.
function lidProbe(model,side){
  const shell=model.getObjectByName('Alan_EyeSclera_'+side);
  const lids=['Upper','Lower'].map(part=>model.getObjectByName('Alan_Lid'+part+'_'+side));
  if(!shell?.geometry.index||shell.morphTargetInfluences?.length||
     !lids.every(n=>n?.geometry.attributes.position.count===1755))return null;
  const g=shell.geometry,p=g.attributes.position,indices=g.index.array;
  const cell=x=>Math.floor(x*200), bucket=(x,y)=>x+4096*y;
  const bins=new Map();
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>new Vector3().fromBufferAttribute(p,indices[i+k]));
    const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,den=dx*ey-dy*ex;
    if(Math.abs(den)<1e-15)continue;
    const depth=point=>{
      const x=point.x-a.x,y=point.y-a.y,u=(x*ey-y*ex)/den,v=(dx*y-dy*x)/den;
      if(u<0||v<0||u+v>1)return null;
      return a.z+u*(b.z-a.z)+v*(c.z-a.z)-point.z;
    };
    for(let x=cell(Math.min(a.x,b.x,c.x));x<=cell(Math.max(a.x,b.x,c.x));x++)
      for(let y=cell(Math.min(a.y,b.y,c.y));y<=cell(Math.max(a.y,b.y,c.y));y++){
        const id=bucket(x,y);
        if(!bins.has(id))bins.set(id,[]);
        bins.get(id).push(depth);
      }
  }
  const point=new Vector3(), matrix=new Matrix4();
  return metrics=>{
    const mm=1000*new Vector3().setFromMatrixColumn(shell.matrixWorld,2).length();
    for(const lid of lids){
      matrix.copy(shell.matrixWorld).invert().multiply(lid.matrixWorld);
      for(let i=0;i<65;i+=2){
        lid.getVertexPosition(i,point).applyMatrix4(matrix);
        for(const depth of bins.get(bucket(cell(point.x),cell(point.y)))??[]){
          const distance=depth(point);
          if(distance===null)continue;
          metrics.eyeSamples++;
          metrics.maxLidIntrusionMm=Math.max(metrics.maxLidIntrusionMm,distance*mm);
        }
      }
    }
  };
}

const names=['Head','Hips',...['Left','Right'].flatMap(side=>['Hand','ForeArm','Foot','HandIndex4','HandThumb4'].map(n=>side+n))];
const feet=['LeftFoot','RightFoot'];
const wait=()=>new Promise(done=>setTimeout(done,0));

export async function validatePerformanceAsync(actor,{scene={},fps=8,signal}={}){
  if(!Number.isInteger(fps)||fps<1||fps>60)throw RangeError('采样频率须为 1–60 整数');
  signal?.throwIfAborted();
  const state=actor.getState(), data=normalizeScene(scene,state.duration);
  const m={samples:0,maxIkErrorMm:0,maxFootSlipMm:0,maxFootIntrusionMm:0,
    maxSpeedMps:0,maxAccelerationMps2:0,loopGapMm:0,gripSamples:0,pointSamples:0,
    maxGripGapMm:0,maxPointGapMm:0,maxHandIntrusionMm:0,eyeSamples:0,maxLidIntrusionMm:0};
  const flags=new Map();
  const warn=(key,t,message)=>{if(!flags.has(key))flags.set(key,{key,time:t,message})};
  const group=new Group(),clone=await loadCharacter({manifest:actor.manifest,scene:group,state:{...state,playing:false},signal});
  let fixtures;
  try{
    if(Object.keys(data.objects).length){
      const {createInteraction}=await import('../alan-character-interaction/index.mjs');
      fixtures=createInteraction(group,clone);
    }
    const probes=['L','R'].map(side=>lidProbe(clone.model,side)).filter(Boolean);
    const n=Math.ceil(state.duration*fps),dt=state.duration/n/state.speed;
    let previous,velocity,first,anchors={},yielded=performance.now();
    const limits=new Map();
    for(let i=0;i<=n;i++){
      signal?.throwIfAborted();
      const t=i*state.duration/n;
      clone.seek(t);
      const status=fixtures?.update(data,t),frame=sampleState(state,t);
      const {constraints}=clone.getRig();
      const p=Object.fromEntries(names.map(name=>[name,clone.bones.get(name).getWorldPosition(new Vector3())]));
      first??=p;
      for(const probe of probes)probe(m);
      if(m.maxLidIntrusionMm>.3)warn('eyelid',t,'眼睑边缘进入眼白表面，请检查近景');
      for(const [name,x] of Object.entries(constraints)){
        m.maxIkErrorMm=Math.max(m.maxIkErrorMm,x.error*1000);
        if(x.limited)warn('reach:'+name,t,name+' 超出 IK 可达范围或足底边界');
        if(x.poleLimited)warn('pole:'+name,t,name+' 弯曲方向受限');
      }
      for(const [name,v] of Object.entries(frame.bones)){
        if(!limits.has(name))limits.set(name,rotationLimits(name));
        if(v.some((x,j)=>Math.abs(x)>limits.get(name)[j][1]+1e-6))
          warn('angle',t,name+' 局部旋转超过安全范围');
      }
      if(Object.values(frame.faceControls).some(x=>!(x>=0&&x<=1)))warn('face',t,'面部权重越界');
      for(const name of feet){
        const foot=constraints[name];
        m.maxFootIntrusionMm=Math.max(m.maxFootIntrusionMm,(foot.floor-p[name].y)*1000);
        if(m.maxFootIntrusionMm>2)warn('ground',t,'检测到脚底低于地面');
        if(!foot.grounded){delete anchors[name];continue}
        const a=anchors[name]??=p[name];
        const slip=Math.hypot(p[name].x-a.x,p[name].z-a.z)*1000;
        m.maxFootSlipMm=Math.max(m.maxFootSlipMm,slip);
        if(slip>8)warn('slide',t,'承重期间脚踝水平偏移超过 8 mm');
      }
      for(const contact of status?.contacts??[]){
        const {role,gapMm,penetrationMm}=contact;
        if(!Number.isFinite(gapMm)||!Number.isFinite(penetrationMm)){
          warn('contact-missing',t,'无法测量实际蒙皮接触点');
          continue;
        }
        if(role==='grip'){
          m.gripSamples++;
          m.maxGripGapMm=Math.max(m.maxGripGapMm,gapMm);
          if(gapMm>8)warn('grip',t,'物体与握持手之间有空隙');
        }else if(role==='point'){
          m.pointSamples++;
          m.maxPointGapMm=Math.max(m.maxPointGapMm,gapMm);
          if(gapMm>20)warn('point',t,'指尖距指示目标超过 20 mm');
        }
        m.maxHandIntrusionMm=Math.max(m.maxHandIntrusionMm,penetrationMm);
        if(penetrationMm>4)warn('penetration',t,'手部接触区存在明显穿透风险');
      }
      if(previous){
        const next={};
        for(const name of names){
          const v=next[name]=p[name].clone().sub(previous[name]).divideScalar(dt);
          m.maxSpeedMps=Math.max(m.maxSpeedMps,v.length());
          if(velocity)m.maxAccelerationMps2=Math.max(m.maxAccelerationMps2,v.distanceTo(velocity[name])/dt);
          if(state.loop&&i===n)m.loopGapMm=Math.max(m.loopGapMm,p[name].distanceTo(first[name])*1000);
        }
        velocity=next;
      }
      if(m.maxSpeedMps>2.5)warn('speed',t,'肢体移动速度突变');
      if(m.maxAccelerationMps2>35)warn('accel',t,'关节加速度偏高，请检查过渡');
      if(m.loopGapMm>12)warn('loop',t,'循环首尾关节位置不连续');
      previous=p;
      m.samples++;
      if(performance.now()-yielded>=12){await wait();yielded=performance.now()}
    }
    signal?.throwIfAborted();
    if(!m.eyeSamples)warn('eyes-unavailable',0,'当前网格未完成眼睑深度检查');
    if(data.events.some(e=>e.op==='scene.grasp')&&!m.gripSamples)warn('no-contact',0,'握持区间无接触样本，请提高采样率');
    const issues=[...flags.values()];
    return {warnings:issues.map(x=>x.time.toFixed(2)+'s · '+x.message),metrics:m,issues};
  }finally{
    fixtures?.dispose();
    clone.dispose();
  }
}
