/** Real source geometry; a manually selected close-surface subset and an
 * imposed local rigid transform only. No temporal capture, learned rig,
 * face fitting, identity recognition or auto-animation.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMeasuredGaussianBinding, CorrespondenceFailure} from '../../../apps/alan-character-studio/gaussian-correspondence.mjs';
const [file,out]=process.argv.slice(2);
const rows=JSON.parse(readFileSync(file,'utf8'));
const root=new T.Group();
const input=rows.flatMap(row=>{
 const p=row.positions.map(point=>new T.Vector3(...point));
 const u=p[1].clone().sub(p[0]),v=p[2].clone().sub(p[0]);
 const maxEdge=Math.max(u.length(),v.length(),p[2].distanceTo(p[1]));
 const area=u.clone().cross(v).length();
 if(!(.499*maxEdge>row.distance)||!(area>maxEdge*maxEdge*1e-6))return [];
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p.flatMap(v=>v.toArray()),3));g.setIndex([0,1,2]);
 const mesh=new T.Mesh(g,new T.MeshBasicMaterial());
 root.add(mesh);
 return [{entry:{mesh,triangle:0,center:row.center,axes:row.axes,color:row.color,opacity:row.opacity,region:1},p,dist:row.distance}];
});
assert.ok(input.length>=12);
const binding=createMeasuredGaussianBinding(root,input.map(r=>r.entry));
const axes=[binding.axisU,binding.axisV,binding.axisW];
const get=(array,i)=>new T.Vector3().fromArray(array,i*3);
assert.equal(binding.stats.active,input.length);
const original=axes.map(a=>a.slice());
let restCenterError=0;
for(let i=0;i<input.length;i++)restCenterError=Math.max(restCenterError,get(binding.positions,i).distanceTo(new T.Vector3(...input[i].entry.center)));
const pivot=input.reduce((v,row)=>v.add(new T.Vector3(...row.entry.center)),new T.Vector3()).multiplyScalar(1/input.length);
const angle=12*Math.PI/180,t=new T.Vector3(.021,-.013,.004),axis=new T.Vector3(0,0,1);
function move(v){return v.clone().sub(pivot).applyAxisAngle(axis,angle).add(pivot).add(t);}
for(const row of input)for(const [i,v] of row.p.entries()){
 row.entry.mesh.geometry.attributes.position.setXYZ(i,...move(v).toArray());
}
binding.update();
assert.equal(binding.stats.active,input.length);
let maxCenterError=0,maxAxisError=0,maxDisplacement=0;
for(let i=0;i<input.length;i++){
 const originalCenter=new T.Vector3(...input[i].entry.center),now=get(binding.positions,i);
 maxCenterError=Math.max(maxCenterError,now.distanceTo(move(originalCenter)));
 maxDisplacement=Math.max(maxDisplacement,now.distanceTo(originalCenter));
 for(let j=0;j<3;j++)maxAxisError=Math.max(maxAxisError,get(axes[j],i).distanceTo(get(original[j],i).applyAxisAngle(axis,angle)));
}
assert.ok(maxCenterError<3e-7&&maxAxisError<1e-6&&maxDisplacement>.02);
input[0].entry.mesh.geometry.index.setX(1,0);
binding.update();
assert.equal(binding.stats.active,input.length-1);assert.equal(binding.status[0],CorrespondenceFailure.topologyChanged);
assert.equal(binding.opacities[0],0);
binding.dispose();
const result={scope:'originally trained static Brush splats, spatially filtered against same-capture licensed mesh; numerical imposed rigid transform only.',
 candidateAnchorCount:rows.length,checkedCount:input.length,rejectedSlenderOrFar:rows.length-input.length,maxPriorSurfaceDistance:Math.max(...input.map(x=>x.dist)),
 imposedAngleDeg:12,imposedTranslationUnits:t.toArray(),maxSplatDisplacementUnits:maxDisplacement,centerErrorMaxUnits:maxCenterError,prePoseCenterErrorMaxUnits:restCenterError,
 covarianceFactorAxisErrorMaxUnits:maxAxisError,verifiedTopologyChangeHidesAnchor:true,usesRadianceDegree:'DC only; full PLY SH coefficients not animated'};
writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(result);
