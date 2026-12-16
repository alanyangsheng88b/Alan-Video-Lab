// Owner-local experimental retopology. Never modifies or serializes canonical GLBs.
import { BufferAttribute,BufferGeometry,Float32BufferAttribute,Matrix4,Mesh,Quaternion,Vector3 } from 'three';
import { partitionAlanWardrobe } from '../../../src/alan-wardrobe.mjs';
const inside=(v,t,d)=>d*(v.t-t)>=-1e-9;
function clip(v,t,d) {
 const out=[];
 for(let k=0;k<v.length;k++){
   const a=v[k],b=v[(k+1)%v.length],s=inside(a,t,d),w=inside(b,t,d);
   if(s)out.push(a);
   if(s!==w){
     const u=(t-a.t)/(b.t-a.t);
     out.push({t,f:a.f.map((v,i)=>v+(b.f[i]-v)*u)});
   }
 }
 return out;
}
const pos=(a,i)=>new Vector3().fromBufferAttribute(a,i);
const sum=(xs,f,out=new Vector3())=>{out.set(0,0,0);xs.forEach((x,i)=>out.addScaledVector(x,f[i]));return out};
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t)};
const sideRe=/^mixamorig[:_]?/;
export function fitKnee(actor){
 if(actor?.manifest?.revision!=='g4'||actor.manifest?.id!=='alan'||actor.manifest.version!=='11.3.0')throw Error('This offline study requires a verified owner G4 release');
 let source;
 actor.model.traverse(o=>{if(o.isSkinnedMesh&&o.material?.name==='tripo_mat_af9a3f0f')source=o;});
 if(!source)throw Error('No G4 atlas source');
 const g=source.geometry, {position:p,uv}=g.attributes, origIndex=g.index;
 const s=source.skeleton, parts=partitionAlanWardrobe(g);
 if(!parts||s.bones.length!==65||g.drawRange.count!==Infinity)throw Error('Unmatched G4 garment source');
 const bones=Object.fromEntries(s.bones.map((b,i)=>[b.name.replace(sideRe,''),i]));
 const bindspace=id=>new Vector3().setFromMatrixPosition(s.boneInverses[id].clone().invert());
 const replace=new Set(),uvs=[],samples=[],index=[],sharedPositions=[],map=new Map();
 const bins=[0,.16,.32,.48,.58,.66,.72,.78,.84,.92,1];
 const kneeBoundary=.18;
 for(const side of ['Left','Right']){
   const sign=side==='Left'?1:-1, kneeBone=bones[side+'Leg'],sourceIds=[bones[side+'Leg'],bones[side+'UpLeg'],bones[side+'Foot']];
   const K=bindspace(kneeBone);
   const shell=parts.body.filter(shell=>{
     const vs=shell.map(i=>p.getY(i)),xs=shell.map(i=>p.getX(i)*sign);
     return shell.length===144&&Math.min(...vs)>.08&&Math.min(...vs)<.105&&Math.max(...vs)>.26&&Math.max(...vs)<.29&&Math.min(...xs)>0&&Math.max(...xs)<.12;
   });
   if(shell.length!==1)throw Error('No matching inherited leg island');
   const certain=shell[0], count0=index.length;
   for(let j=0;j<certain.length;j+=3){
     const ids=certain.slice(j,j+3), v=ids.map((id,i)=>({t:+(p.getY(id)>kneeBoundary),f:[+(i===0),+(i===1),+(i===2)]}));
     if(v.every(x=>x.t===v[0].t))continue; // untouched authored upper closure and inner cuff
     replace.add(ids.join(','));
     const ps=ids.map(i=>pos(p,i)), facecache=new Map();
     function add({t,f}){
       const key=f.map(x=>Math.round(x*1e6)).join(',');
       if(facecache.has(key))return facecache.get(key);
       const v=sum(ps,f).applyMatrix4(source.bindMatrix), k=v.toArray().map(x=>Math.round(x*1e6)).join(':');
       let wid=map.get(k);
       if(wid===undefined){wid=sharedPositions.length;sharedPositions.push(new Vector3());map.set(k,wid)}
       const i=samples.length;facecache.set(key,i);
       samples.push({v,f,ids,t,wid,side:sign,index:sourceIds,center:K});
       uvs.push(f.reduce((a,c,j)=>a+c*uv.getX(ids[j]),0),f.reduce((a,c,j)=>a+c*uv.getY(ids[j]),0));
       return i;
     }
     for(let k=1;k<bins.length;k++){
       const row=clip(clip(v,bins[k-1],1),bins[k],-1);
       const ids2=row.map(add);
       for(let m=2;m<row.length;m++)if(new Set([ids2[0],ids2[m-1],ids2[m]]).size===3)index.push(ids2[0],ids2[m-1],ids2[m]);
     }
   }
   if((index.length-count0)/3!==608)throw Error('Knee patch is not the expected 16-sided body section');
 }
 const replacement=[];
 for(let i=0;i<origIndex.count;i+=3){
    const a=origIndex.getX(i),b=origIndex.getX(i+1),c=origIndex.getX(i+2);
    if(!replace.has([a,b,c].join(',')))replacement.push(a,b,c);
 }
 if(replace.size!==64||origIndex.count-replacement.length!==replace.size*3)throw Error('Incorrect whole primitive selection');
 const masked=new BufferAttribute(new origIndex.array.constructor(replacement),1);
 // Keep original GPU buffers intact. Only the local isolated view draws retopologized triangles.
 const buffer=new BufferGeometry();
 buffer.setAttribute('position',new Float32BufferAttribute(samples.length*3,3));
 buffer.setAttribute('normal',new Float32BufferAttribute(samples.length*3,3));
 buffer.setAttribute('uv',new Float32BufferAttribute(uvs,2));
 buffer.setIndex(index);
 const weld=new BufferGeometry();
 weld.setAttribute('position',new Float32BufferAttribute(sharedPositions.length*3,3));
 weld.setIndex(index.map(i=>samples[i].wid));
 const stitched=new Mesh(buffer,source.material);stitched.name='LocalOwnerG4KneeStudy';
 stitched.castShadow=source.castShadow;stitched.receiveShadow=source.receiveShadow; stitched.visible=false;
 stitched.frustumCulled=false;source.add(stitched);
 const target=new Vector3(),tmp=new Vector3(),qu=new Quaternion();
 let boundaryErrorMm=0;
 function apply(enable) {
   const prior=stitched.visible;
   if(enable!==prior){
    if(enable)g.setIndex(masked);else g.setIndex(origIndex);
    stitched.visible=enable;
   }
   const base=new Map();
   const inverselocal=source.matrixWorld.clone().invert();
   const stages=new Map();
   for(const side of ['Left','Right']){
    const ids=[side+'Leg',side+'UpLeg',side+'Foot'];
    const [leg,thigh,foot]=ids.map(n=>s.bones[bones[n]]);
    const [A,B,C]=[leg,thigh,foot].map(b=>new Vector3().setFromMatrixPosition(b.matrixWorld));
    const degrees=180-180/Math.PI*B.sub(A).angleTo(C.sub(A));
    const strength=smooth(40,92,degrees);
    const rot=ids.slice(0,2).map(n=>{const i=bones[n],m=s.bones[i].matrixWorld.clone().multiply(s.boneInverses[i]);return new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m))});
    stages.set(side==='Left'?1:-1,{angles:degrees,rot,strength,knee:A, maxBefore:-Infinity, maxAfter:-Infinity});
   }
   boundaryErrorMm=0;
   const posB=buffer.attributes.position,normalB=buffer.attributes.normal,weldP=weld.attributes.position;
   for(let i=0;i<samples.length;i++){
    const q=samples[i], stage=stages.get(q.side);
    const values=q.ids.map(id=>{
      if(!base.has(id))base.set(id,source.getVertexPosition(id,new Vector3()));
      return base.get(id);
    });
    const restInterpolate=sum(values,q.f,tmp);
    const belt=q.v.y-q.center.y, weight=smooth(-.034,.031,belt);
    const influence=stage.strength*smooth(.08,.28,q.t)*(1-smooth(.88,.999,q.t));
    qu.copy(stage.rot[0]).slerp(stage.rot[1],weight);
    target.copy(q.v).sub(q.center).applyQuaternion(qu).add(stage.knee).applyMatrix4(inverselocal);
    const dzBefore=restInterpolate.clone().applyMatrix4(source.matrixWorld).z;
    if(q.t===0||q.t===1){boundaryErrorMm=Math.max(boundaryErrorMm,influence*restInterpolate.distanceTo(target)*1000)}
    restInterpolate.lerp(target,influence);
    posB.setXYZ(i,...restInterpolate.toArray());weldP.copyAt(q.wid,posB,i);
    if(q.t>.40&&q.t<.93){
      stage.maxBefore=Math.max(stage.maxBefore,dzBefore);
      stage.maxAfter=Math.max(stage.maxAfter,restInterpolate.clone().applyMatrix4(source.matrixWorld).z);
    }
   }
   if(enable){
     weld.computeVertexNormals();
     for(let i=0;i<samples.length;i++)normalB.copyAt(i,weld.attributes.normal,samples[i].wid);
     posB.needsUpdate=normalB.needsUpdate=true;
   }
   return [...stages.entries()].map(([sign,s])=>({side:sign===1?'left':'right',degrees:s.angles,kneeMm:s.knee.z*1000,frontBeforeMm:s.maxBefore*1000,frontAfterMm:s.maxAfter*1000}));
 }
 const triangleIndex=weld.index.array;
 const usage=new Map(), used=new Set(triangleIndex);
 let uvError=0, outside=0, degenerate=0;
 for(let i=0;i<samples.length;i++){
   const q=samples[i];
   const u=q.f.reduce((a,c,j)=>a+c*uv.getX(q.ids[j]),0),v=q.f.reduce((a,c,j)=>a+c*uv.getY(q.ids[j]),0);
   uvError=Math.max(uvError,Math.abs(u-buffer.attributes.uv.getX(i)),Math.abs(v-buffer.attributes.uv.getY(i)));
   if(!q.f.every(a=>Number.isFinite(a)&&a>=-1e-8&&a<=1+1e-8)||Math.abs(q.f.reduce((a,b)=>a+b,0)-1)>1e-8)outside++;
 }
 for(let i=0;i<triangleIndex.length;i+=3){
   const a=triangleIndex[i],b=triangleIndex[i+1],c=triangleIndex[i+2];
   if(a===b||b===c||a===c)degenerate++;
   for(const [u,v] of [[a,b],[b,c],[c,a]]){
     const id=Math.min(u,v)+':'+Math.max(u,v);usage.set(id,(usage.get(id)??0)+1);
   }
 }
 const topology=Object.freeze({weldedVertices:used.size,weldedBoundaryEdges:[...usage.values()].filter(x=>x===1).length,
   weldNonManifoldEdges:[...usage.values()].filter(x=>x>2).length,repeatedCornerFaces:degenerate,
   uvInterpolationMaxError:uvError,outsideSourceUVSimplex:outside});
 return {apply,topology,get boundaryErrorMm(){return boundaryErrorMm},get geometry(){return weld},
   movedTriangles:index.length/3,replaces:replace.size,dispose(){g.setIndex(origIndex);stitched.removeFromParent();buffer.dispose();weld.dispose();}}
}
