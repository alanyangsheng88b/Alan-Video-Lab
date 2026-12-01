import {validateScene} from './scene-ir.mjs';
// Position keys are generated from immutable assembly transforms. Existing animated
// parts, nested meshes, physics, operators and grasp-controlled objects are excluded.
export function assemblyTracks(raw,ids,{axis='y',distance=1.2,start=0,end=raw.duration,mode='axial'}={}){
 const scene=validateScene(raw),index=['x','y','z'].indexOf(axis);
 if(index<0||!['axial','radial'].includes(mode)||!Number.isFinite(distance)||distance<=0||distance>5||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>scene.duration||end-start<.3)throw Error('Invalid assembly parameters');
 if(scene.physics||scene.ik||scene.electrical)throw Error('Assembly requires a static mechanical scene');
 const blocked=new Set([...scene.tracks.filter(t=>t.property==='position').map(t=>t.object),...scene.operators.map(o=>o.object),...(scene.presenter?.grasps??[]).map(g=>g.object)]);
 const selected=scene.objects.filter(o=>ids.includes(o.id)&&!o.parent&&!scene.objects.some(c=>c.parent===o.id)&&!blocked.has(o.id));
 if(!selected.length)throw Error('No unanimated independent assembly parts');
 const center=[0,1,2].map(i=>selected.reduce((n,o)=>n+o.position[i],0)/selected.length);
 const sorted=selected.slice().sort((a,b)=>a.position[index]-b.position[index]||a.id.localeCompare(b.id));
 const mid=start+(end-start)*.45,hold=start+(end-start)*.6;
 const tracks=sorted.map((o,i)=>{
  const delta=o.position.map((v,k)=>v-center[k]),len=Math.hypot(...delta);
  const dir=mode==='radial'&&len>1e-6?delta.map(v=>v/len):[0,1,2].map(k=>k===index?1:0);
  const amount=distance*(i+1)/sorted.length,expanded=o.position.map((v,k)=>Math.max(-30,Math.min(30,v+dir[k]*amount)));
  return {object:o.id,property:'position',keys:[[start,o.position],[mid,expanded],[hold,expanded],[end,o.position]].map(([time,value])=>({time,value:value.slice(),ease:'smooth'}))};
 });
 return validateScene({...scene,tracks:[...scene.tracks,...tracks]});
}
export function cameraMove(raw,object,mode='orbit'){
 const scene=validateScene(raw),o=scene.objects.find(v=>v.id===object&&!v.parent);
 if(!o||!['orbit','push','truck'].includes(mode))throw Error('Select a root object');
 const target=o.position.slice(),r=Math.min(9,Math.max(1.2,Math.hypot(...o.scale)*1.6));
 const pos=(a,h,d)=>[target[0]+Math.cos(a)*d,target[1]+h,target[2]+Math.sin(a)*d].map(v=>Math.max(-30,Math.min(30,v)));
 const values=mode==='orbit'?[pos(.65,r*.5,r),pos(1.35,r*.42,r),pos(2.05,r*.5,r)]:mode==='push'?[pos(.95,r*.6,r*1.5),pos(.95,r*.45,r),pos(.95,r*.3,r*.65)]:[pos(.55,r*.45,r),pos(1,r*.45,r),pos(1.45,r*.45,r)];
 const times=[0,scene.duration/2,scene.duration],track=(property,vs)=>({object:'@camera',property,keys:times.map((time,i)=>({time,value:vs[i],ease:'smooth'}))});
 scene.camera={...scene.camera,position:values[0],target,autoFocus:o.id,follow:'off',shot:'wide'};
 scene.tracks=[...scene.tracks.filter(t=>t.object!=='@camera'),track('position',values),track('target',[target,target,target])];
 return validateScene(scene);
}
