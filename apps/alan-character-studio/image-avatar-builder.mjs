// A constrained, image-conditioned G4 re-fit, not a monocular photogrammetry model.
// This module owns a freshly parsed, owner-verified template; never pass a shared SDK cache entry.
import { createAlanWardrobe, partitionAlanWardrobe } from '../../src/alan-wardrobe.mjs';
import { FACE_CONTROLS, JOINTS } from '../../packages/alan-character-core/catalog.mjs';
const CHANNELS=FACE_CONTROLS.map(row=>row.id);

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const number=(v,d,min,max)=>clamp(Number.isFinite(v) ? v : d, min,max);
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const defaults={
  real:     [.149,.113,.237,.194,.505,.317,.380],
  cartoon:  [.239,.191,.252,.217,.456,.287,.358],
  chibi:    [.345,.283,.246,.243,.353,.245,.341]
};
const slotNames={shirt:'shirt',shorts:'pants',cap:'hat',hair:'hair',leftShoe:'leftShoe',rightShoe:'rightShoe'};
const defaultPalette={skin:'#f2bf98',hair:'#3c2822',shirt:'#2876b6',pants:'#354662',shoes:'#253042',eyes:'#6e4534',hat:'#292d38'};
const hex=s=>typeof s==='string' && /^#[0-9a-f]{6}$/i.test(s);

/** Ratios are normalized to template height, not claims of a measured metric height. */
export function deriveImageRig(analysis) {
  if (!analysis || typeof analysis!=='object' || Array.isArray(analysis)) throw TypeError('需要图片分析结果');
  const style=Object.hasOwn(defaults,analysis.style)?analysis.style:'cartoon';
  const [h,w,s,b,l,a,e]=defaults[style], p=analysis.proportions??{}, f=analysis.features??{};
  // Project the soft estimates onto a safe set. The residual is assigned to the spine, never the feet.
  const headHeight=number(p.headHeight,h,.133,.424);
  const headWidth=number(p.headWidth,headHeight*w/h,headHeight*.64,headHeight*.94);
  const shoulderWidth=number(p.shoulderWidth,s,.175,.337);
  const hipWidth=number(p.hipWidth,b,.149,.319);
  const observedLeg=number(p.legLength,l,.28,.565);
  const torsoEstimate=Number.isFinite(p.torsoLength) ? 1-headHeight-p.torsoLength : observedLeg;
  const legLength=clamp(mix(observedLeg,torsoEstimate,.22),Math.max(.26,1-headHeight-.433),Math.min(.565,1-headHeight-.202));
  const armLength=number(p.armLength,a,.172,.39);
  const eyeSpacing=number(p.eyeSpacing,e,.267,.427);
  const hairLength=number(f.hairLength,.22,0,1);
  const palette=Object.fromEntries(Object.entries(defaultPalette).map(([k,d])=>[k,hex(analysis.palette?.[k]) ? analysis.palette[k] : d]));
  return {
    style, headHeight,headWidth,shoulderWidth,hipWidth,legLength,torsoLength:1-headHeight-legLength,armLength,
    eyeSpacing,hairLength,hasHat:f.hasHat===true,
    // These optional values are fractions of face width, not source pixel coordinates.
    noseWidth:number(f.noseWidth,.19,.12,.28),mouthWidth:number(f.mouthWidth,.334,.236,.45),
    jawWidth:number(f.jawWidth,.78,.63,.98),palette
  };
}

// Analytic cage in Alan G4's canonical +Y-up, +Z-front bind space. Apply exactly the
// same continuous map to the skin, facial attachments, shape endpoints and joint origins.
// The sole, knee, clavicle and jaw are anatomical stations, not per-object rescalings.
function createWarp(r) {
  const H=.618, hip=.3416, neck=1-r.headHeight;
  const headX=r.headWidth/.28, headY=r.headHeight/(1-H), headZ=Math.sqrt(headX*headY);
  const trunkY=(neck-r.legLength)/(H-hip), chestX=r.shoulderWidth/.244, pelvisX=r.hipWidth/.256;
  const bootY=clamp((1.16-r.legLength*.6)*Math.sqrt(pelvisX),.63,1.08);
  const legY=(r.legLength-.08*bootY)/(hip-.08);
  const armX=r.armLength/.232, handScale=clamp(.53*headX+.49*chestX,.62,1.16);
  const wrist=.326, armY=clamp((chestX+handScale)*.48,.68,1.24), armOrigin=.094;
  const armBaseY=neck-(H-.5759)*trunkY;
  const spacing=.095*(r.eyeSpacing-.333);
  const lowerFace=r.jawWidth/.78-1;
  const muzzle=r.mouthWidth/.334-1, nose=r.noseWidth/.19-1;
  return (x,y,z,out,lock=false)=>{
    const ax=Math.abs(x),sgn=Math.sign(x),front=z+.045;
    const h=smooth(.599,.646,y), chest=smooth(.359,.549,y);
    const arm=smooth(.105,.203,ax)*smooth(.416,.522,y)*(1-smooth(.622,.655,y));
    const sx=mix(pelvisX,chestX,chest);
    const bodyY=y<.08?y*bootY:y<hip?.08*bootY+(y-.08)*legY:
      y<H?r.legLength+(y-hip)*trunkY:neck+(y-H)*headY;
    let ox=x*sx, oy=bodyY, oz=front*mix(sx,Math.sqrt(sx),.27)-.045;
    if (h>0) {
      const face=smooth(-.018,.062,z);
      const eyeRegion=smooth(.708,.747,y)*(1-smooth(.786,.836,y));
      // Move all co-located eye, lid and socket surfaces together, including blink endpoints.
      const ocular=spacing*sgn*smooth(.002,.029,ax)*(1-smooth(.067,.113,ax))*eyeRegion;
      const jaw=lowerFace*.48*smooth(.61,.657,y)*(1-smooth(.675,.739,y));
      const lip=muzzle*.5*smooth(.655,.673,y)*(1-smooth(.7,.723,y))*(1-smooth(.034,.086,ax));
      const bridge=nose*.43*smooth(.688,.713,y)*(1-smooth(.729,.761,y))*(1-smooth(.018,.053,ax));
      const hx=(x*(1+jaw+face*(lip+bridge))+ocular*face)*headX;
      const hz=(front+face*(bridge*.025+lip*.004))*headZ-.045;
      ox=mix(ox,hx,h); oz=mix(oz,hz,h);
      if(lock) {
        const drape=smooth(.81,.68,y)*smooth(.014,-.089,z);
        oy-=drape*(r.hairLength-.2)*.048*headY;
        oz-=drape*r.hairLength*.008*headZ;
      }
    }
    if (arm>0) {
      const armEnd=armOrigin*chestX+(Math.min(wrist,ax)-armOrigin)*armX+Math.max(0,ax-wrist)*handScale;
      ox=mix(ox,sgn*armEnd,arm);
      oy=mix(oy,armBaseY+(y-.5759)*armY,arm);
      oz=mix(oz,front*armY-.045,arm);
    }
    out.set(ox,oy,oz);return out;
  };
}

// Extract entire connected islands; no face gets cut on a material or UV boundary.
// Compact the position, UV, skin and morph streams together so hidden triangles are
// absent from both the GLB index and its attribute buffers.
function cut(T,source,islands,allowMorphs) {
  const order=[], ids=new Map(), index=[];
  for(const stream of islands) for(const original of stream){
    if(!ids.has(original)){ids.set(original,ids.size);order.push(original)}
    index.push(ids.get(original));
  }
  const attr=a=>{
    if(a.isInterleavedBufferAttribute) throw TypeError('G4 仅支持独立属性缓冲区');
    const data=new a.array.constructor(order.length*a.itemSize);
    for(let i=0;i<order.length;i++)for(let j=0;j<a.itemSize;j++) data[i*a.itemSize+j]=a.array[order[i]*a.itemSize+j];
    const out=new T.BufferAttribute(data,a.itemSize,a.normalized);
    out.name=a.name;return out;
  };
  const g=new T.BufferGeometry();
  for(const [name,a] of Object.entries(source.attributes))g.setAttribute(name,attr(a));
  if(allowMorphs)for(const [name,list] of Object.entries(source.morphAttributes))g.morphAttributes[name]=list.map(attr);
  else for(const a of source.morphAttributes.position??[]) for(const i of order) {
    if(Math.abs(a.getX(i))+Math.abs(a.getY(i))+Math.abs(a.getZ(i))>1e-7)
      throw Error('服装网格含表情位移，停止拆分');
  }
  g.morphTargetsRelative=source.morphTargetsRelative;
  g.setIndex(index);return g;
}

function fitGeometry(T,mesh,warp,active) {
  const g=mesh.geometry, a=g.attributes, p=a.position, n=a.normal;
  const targets=g.morphAttributes.position??[], normals=g.morphAttributes.normal??[];
  if(targets.length&&!g.morphTargetsRelative)throw Error('仅支持 G4 相对形变');
  const ids=Object.fromEntries(Object.entries(mesh.morphTargetDictionary??{}).map(([name,id])=>[id,name]));
  const lock=mesh.name==='Alan_V113_SweptLocks';
  // The inverse-transpose of the cage Jacobian transports authored normals
  // across UV seams. Finite differences are in metres (20 micrometres).
  const origin=new T.Vector3(), end=new T.Vector3(), dx=new T.Vector3(),dy=new T.Vector3(),dz=new T.Vector3();
  const mat=new T.Matrix3(),normal=new T.Vector3(),tmp=new T.Vector3(),eps=2e-5;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    warp(x,y,z,origin,lock);
    if(n) {
      warp(x+eps,y,z,dx,lock).sub(origin);
      warp(x,y+eps,z,dy,lock).sub(origin);
      warp(x,y,z+eps,dz,lock).sub(origin);
      mat.set(dx.x,dy.x,dz.x,dx.y,dy.y,dz.y,dx.z,dy.z,dz.z).multiplyScalar(1/eps);
      normal.fromBufferAttribute(n,i);
      if(a.tangent) {
        tmp.fromBufferAttribute(a.tangent,i).applyMatrix3(mat).normalize();
        a.tangent.setXYZ(i,tmp.x,tmp.y,tmp.z);
      }
      mat.invert().transpose();
      tmp.copy(normal).applyMatrix3(mat).normalize();
      for(const d of normals){
        const nx=d.getX(i),ny=d.getY(i),nz=d.getZ(i);
        if(!(nx||ny||nz))continue;
        end.set(normal.x+nx,normal.y+ny,normal.z+nz).applyMatrix3(mat).normalize().sub(tmp);
        d.setXYZ(i,end.x,end.y,end.z);
      }
      n.setXYZ(i,tmp.x,tmp.y,tmp.z);
    }
    for(let j=0;j<targets.length;j++){
      const d=targets[j], u=d.getX(i),v=d.getY(i),w=d.getZ(i);
      if(!(u||v||w))continue;
      // F(p+Δ)-F(p), not a single scale factor for 52 different deformations.
      warp(x+u,y+v,z+w,end,lock).sub(origin);
      d.setXYZ(i,end.x,end.y,end.z);
      if(end.lengthSq()>1e-14)active.add(ids[j]);
    }
    p.setXYZ(i,origin.x,origin.y,origin.z);
  }
  for(const attr of [...Object.values(a),...targets,...normals])attr.needsUpdate=true;
  g.computeBoundingSphere();g.computeBoundingBox();
  if(mesh.isSkinnedMesh){mesh.normalizeSkinWeights();mesh.frustumCulled=false;mesh.boundingBox=null;mesh.boundingSphere=null}
}


// Luminance of approved UV atlas becomes a vertex modulation on the independently
// dyed garments. No uploaded image, data URL or API key is written into the mesh.
function atlasReader(map) {
  const image=map?.image;
  if(!image?.width||!image?.height)return null;
  const w=Math.min(1024,image.width),h=Math.min(1024,image.height);
  let data;
  if(image.data && image.width===w && image.height===h && image.data.length===4*w*h)data=image.data;
  else if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
    ctx.drawImage(image,0,0,w,h);data=ctx.getImageData(0,0,w,h).data;
    canvas.width=canvas.height=1;
  }
  if(!data)return null;
  return (u,v)=>{
    const q=4*(clamp(Math.floor(u*w),0,w-1)+w*clamp(Math.floor(v*h),0,h-1));
    return (.2126*data[q]+.7152*data[q+1]+.0722*data[q+2])/255;
  };
}

function shade(T,g,reader) {
  const uv=g.attributes.uv;
  const size=g.attributes.position.count, value=new Float32Array(size), colors=new Float32Array(size*3);
  const original=g.attributes.color;
  let sum=0;
  for(let i=0;i<size;i++){
    const v=reader&&uv?reader(uv.getX(i),uv.getY(i)):
      original?Math.sqrt(Math.max(0,original.getX(i)*.2126+original.getY(i)*.7152+original.getZ(i)*.0722)):.5;
    value[i]=v;sum+=v;
  }
  const avg=sum/size;
  for(let i=0;i<size;i++)colors.fill(clamp(.82+1.68*(value[i]-avg),.31,1),3*i,3*i+3);
  g.setAttribute('color',new T.BufferAttribute(colors,3));
}

// In G4 each calf side is a single strip from ankle to upper thigh, with no
// vertices at the knee. Add deformation rings at anatomical stations, not an
// isotropic subdivision. Interpolating each long UV edge separately preserves
// the original atlas seams and the winding of both mirrored legs.
function articulateKnees(T,mesh) {
  const g=mesh.geometry, {position:p,normal:n,uv}=g.attributes;
  const levels=[.12,.15,.177,.19,.202,.211,.217,.224,.233,.245,.256];
  const bone=id=>mesh.skeleton.bones.findIndex(b=>b.name.replace(/^mixamorig[:_]?/,'')===id);
  const joints=['Right','Left'].map(side=>['UpLeg','Leg','Foot'].map(k=>bone(side+k)));
  if(joints.flat().includes(-1))throw Error('缺少膝关节绑定');
  const positions=[],normals=[],tex=[],indices=[],weights=[],faces=[],cache=new Map();
  function vertex(i,j=i,y=p.getY(i)){
    if(i>j)[i,j]=[j,i];
    const id=i+':'+j+':'+y;
    if(cache.has(id))return cache.get(id);
    const v=cache.size;cache.set(id,v);
    const t=i===j?0:(y-p.getY(i))/(p.getY(j)-p.getY(i));
    const x=mix(p.getX(i),p.getX(j),t), z=mix(p.getZ(i),p.getZ(j),t);
    const knee=Math.exp(-(((y-.217)/.029)**2)), calf=Math.exp(-(((y-.16)/.027)**2));
    const side=x>0?1:-1;
    // Match the hinge centre, the patella and the posterior calf muscle.
    const radius=1+.11*knee+.12*calf;
    positions.push(side*.068+(x-side*.068)*radius,y,-.065+(z+.065)*radius+.014*knee-.002*calf);
    normals.push(mix(n.getX(i),n.getX(j),t),mix(n.getY(i),n.getY(j),t),mix(n.getZ(i),n.getZ(j),t));
    tex.push(mix(uv.getX(i),uv.getX(j),t),mix(uv.getY(i),uv.getY(j),t));
    const thigh=smooth(.188,.245,y), ankle=.21*(1-smooth(.096,.128,y));
    indices.push(...joints[+(x>0)],0);weights.push(thigh,1-thigh-ankle,ankle,0);
    return v;
  }
  for(let i=0;i<g.index.count;i+=3){
    const tri=[0,1,2].map(j=>g.index.getX(i+j));
    const high=tri.map(k=>p.getY(k)>.18);
    const k=high.findIndex((a,j)=>a!==high[(j+1)%3]&&a!==high[(j+2)%3]);
    if(k<0){faces.push(...tri.map(i=>vertex(i)));continue}
    const u=tri[k],v=tri[(k+1)%3],w=tri[(k+2)%3];
    let l=vertex(u),r=l;
    for(let j=0;j<=levels.length;j++){
      const y=levels[high[k]?levels.length-1-j:j];
      const a=y===undefined?vertex(v):vertex(u,v,y);
      const b=y===undefined?vertex(w):vertex(u,w,y);
      faces.push(l,a,b);
      if(l!==r)faces.push(l,b,r);
      l=a;r=b;
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  g.setIndex(faces);
}

function separate(T,root,source,partition,parts) {
  const original=source.geometry, atlas=atlasReader(source.material.map);
  // Retain the v1 fitted base layers for explicit removal. Never expose amputated limbs
  // or present inferred hidden anatomy as measured skin.
  const wardrobe=createAlanWardrobe(root), base={};
  wardrobe.apply({shirt:'off',shorts:'off',leftShoe:'off',rightShoe:'off'});
  for(const child of source.children) {
    const key=slotNames[child.userData.alanWardrobePart];
    if(!key || !child.name.endsWith('_off'))continue;
    const mesh=child.clone(false);
    mesh.geometry=child.geometry.clone();mesh.material=child.material.clone();
    mesh.name='FittedBase_'+key;mesh.visible=false;
    mesh.userData={fittedBase:key};base[key]=mesh;
  }
  wardrobe.dispose();
  const body=partition.body.filter(a=>!partition.slots.hair.includes(a));
  const p=original.attributes.position;
  const calves=body.filter(a=>a.length===144 && a.every(i=>{
    const x=Math.abs(p.getX(i)), y=p.getY(i);
    return x>.028&&x<.11&&y>.085&&y<.285;
  }));
  if(calves.length===2){
    const legs=new T.SkinnedMesh(cut(T,original,calves,false),source.material.clone());
    legs.material.map=null;
    legs.material.color.setRGB(.846,.565,.347);
    legs.name='ImageAvatar_Calves';legs.bind(source.skeleton,source.bindMatrix);
    articulateKnees(T,legs);
    parts.skin.push(legs);source.parent.add(legs);
  }
  source.geometry=cut(T,original,calves.length===2?body.filter(a=>!calves.includes(a)):body,true);

  // G4's cut side of the armpit was almost rigid to Arm, while the
  // adjacent shoulder seam blended to Shoulder. Match the proximal cuff
  // to that seam without removing arm vertices or moving the wrist.
  const {position:skin,skinIndex:joint,skinWeight:weight}=source.geometry.attributes;
  for(const side of ['Left','Right']){
    const bone=id=>source.skeleton.bones.findIndex(b=>b.name.endsWith(side+id));
    const shoulder=bone('Shoulder'),arm=bone('Arm');
    if(shoulder<0||arm<0)continue;
    for(let i=0;i<skin.count;i++){
      if(joint.getX(i)!==arm||Math.abs(skin.getX(i))>.152)continue;
      const t=.51*(1-smooth(.102,.152,Math.abs(skin.getX(i))));
      joint.setXYZW(i,arm,shoulder,0,0);
      weight.setXYZW(i,1-t,t,0,0);
    }
  }
  source.name='ImageAvatar_Body';
  parts.skin.push(source);
  for(const [slot,part] of Object.entries(slotNames)){
    const geometry=cut(T,original,partition.slots[slot],false);
    shade(T,geometry,atlas);
    const material=new T.MeshStandardMaterial({roughness:slot==='hair'?.51:.79,side:T.DoubleSide,vertexColors:true});
    material.name='ImageAvatar_'+part;
    const piece=new T.SkinnedMesh(geometry,material);
    piece.name=material.name;
    piece.userData.alanWardrobePart=slot;
    piece.bind(source.skeleton,source.bindMatrix);
    source.parent.add(piece);parts[part].push(piece);
    if(base[part])source.parent.add(base[part]);
  }
  parts.shoes.push(...parts.leftShoe,...parts.rightShoe);
  original.dispose();
  return base;
}

function fitJoints(T,root,bones,warp) {
  const old=new Map(),rigids=[];
  for(const bone of bones.values())old.set(bone,bone.getWorldPosition(new T.Vector3()));
  // The ocular meshes are rigid children, authored in world coordinates behind an inverse
  // head transform. Rebase that attachment once, or every lid and iris translates twice.
  bones.get('Head').traverse(node=>{
    if(node.parent?.isBone&&!node.isBone)rigids.push([node,node.matrixWorld.clone()]);
  });
  const target=new T.Vector3();
  root.traverse(node=>{
    if(!node.isBone)return;
    const p=old.get(node);
    warp(p.x,p.y,p.z,target);
    node.position.copy(node.parent.worldToLocal(target));
    node.updateWorldMatrix(false,false);
  });
  for(const [node,saved] of rigids){
    new T.Matrix4().copy(node.parent.matrixWorld).invert().multiply(saved).decompose(node.position,node.quaternion,node.scale);
    node.updateMatrix();
  }
  root.updateMatrixWorld(true);
  const skeletons=new Set();
  root.traverse(node=>{if(node.isSkinnedMesh)skeletons.add(node.skeleton)});
  for(const skel of skeletons){skel.calculateInverses();skel.update()}
  root.updateMatrixWorld(true);
}

export function makeActions(T,root,bones) {
  const bind=new Map(),p=new T.Vector3();
  for(const [id,b] of bones)bind.set(id,{
    local:b.quaternion.clone(),parent:b.parent.getWorldQuaternion(new T.Quaternion()),
    center:b.getWorldPosition(new T.Vector3())
  });
  const base=bones.get('Hips').position.clone(), armBend=new Map();
  const point=n=>bind.get(n).center.clone();
  for(const [s,side] of [[1,'Left'],[-1,'Right']]){
    const wrist=side+'Hand';
    const forward=point(wrist+'Middle1').sub(point(wrist));
    const thumbward=point(wrist+'Index1').sub(point(wrist+'Pinky1'));
    const palm=forward.cross(thumbward).normalize().multiplyScalar(s);
    for(const digit of ['Thumb','Index','Middle','Ring','Pinky'])for(let j=1;j<4;j++) {
      const name=wrist+digit+j, next=wrist+digit+(j+1);
      if(!bind.has(name))continue;
      const direction=bind.has(next)?point(next).sub(point(name)):point(name).sub(point(wrist+digit+(j-1)));
      const axis=direction.normalize().cross(palm);
      if(axis.lengthSq()>1e-8)armBend.set(name,axis.normalize());
    }
  }
  const v=new T.Vector3(),qx=new T.Quaternion(),q=new T.Quaternion(),euler=new T.Euler();
  function turn(name,x,y=0,z=0) {
    const r=bind.get(name);
    if(!r)return;
    if(x?.isVector3)qx.setFromAxisAngle(x,y);
    else qx.setFromEuler(euler.set(x,y,z,'YXZ'));
    q.copy(r.parent).invert().multiply(qx).multiply(r.parent).multiply(r.local);
    bones.get(name).quaternion.copy(q).normalize();
  }
  const sole=['Left','Right'].map(side=>{
    const foot=bones.get(side+'Foot');
    const markers=[-.115,.049].map(z=>foot.worldToLocal(v.set(point(side+'Foot').x,0,z)).clone());
    return {foot,markers};
  });
  function pose(name,t) {
    const u=t*2*Math.PI, wave=name==='wave',walk=name==='walk',explain=name==='explain',squat=name==='squat',grasp=name==='grasp';
    const press=squat?(.5-.5*Math.cos(u)):0, breath=Math.sin(u);
    const reach=grasp?(.5-.5*Math.cos(u)):0;
    const hips=bones.get('Hips');hips.position.copy(base);
    turn('Hips',0,walk?.095*breath:0,walk?.028*Math.cos(u):0);
    turn('Spine',.17*press+.026*breath,0,0);
    turn('Spine2',.13*press,.052*breath-(walk?.16*breath:0),wave?.043*breath:0);
    turn('Head',-.235*press+.036*Math.sin(2*u),.099*Math.sin(u+.24),-.033*Math.cos(u));
    for(const [s,side] of [[1,'Left'],[-1,'Right']]){
      const leg=s*breath,kick=walk ? .39*Math.max(0,s*Math.cos(u))**2 : 0;
      const thigh=-.73*press+(walk?-.34*leg:0),knee=1.35*press+kick;
      turn(side+'UpLeg',thigh,0,s*.077*press);
      turn(side+'Leg',knee);
      turn(side+'Foot',-thigh-knee,0,-s*.077*press);
      let lift=-.078,spread=1.34,bend=.23,twist=.05,flick=0,curl=.19;
      if(walk){lift+=.29*leg;bend+=.09*(1-leg);spread=1.42}
      if(squat){lift-=1.035*press;bend+=.14*press}
      if(wave&&s===1){spread=.32+.057*breath;lift=-.21;bend=.11;twist=1.61+.20*Math.sin(2*u);flick=.31*Math.sin(2*u+.28);curl=.046}
      if(explain){spread=1.17-.135*s*breath;lift=-.30+.12*s*breath;bend=.92+.15*s*breath;twist=.087;curl=.21+.115*s*breath}
      if(grasp){lift-=.60*reach;spread=1.20+.073*reach;bend=.84-.18*reach;curl=.16+.81*reach}
      turn(side+'Arm',lift,0,-s*spread);
      turn(side+'ForeArm',0,-s*bend,s*twist);
      turn(side+'Hand',0,s*(explain?.18:.04),s*flick);
      for(const [id,axis] of armBend)if(id.startsWith(side)){
        const joint=Number(id.at(-1));
        turn(id,axis,curl*(id.includes('Thumb')?.46:[0,.79,1,.63][joint]));
      }
    }
    root.updateMatrixWorld(true);
    let floor=Infinity;
    for(const {foot,markers} of sole)for(const mark of markers)floor=Math.min(floor,p.copy(mark).applyMatrix4(foot.matrixWorld).y);
    hips.position.y-=floor;
    if(squat)hips.position.z-=.048*press;
    root.updateMatrixWorld(true);
  }
  const clips=[];
  for(const [name,seconds] of [['wave',2.4],['walk',1.2],['explain',3.2],['squat',2.8],['grasp',2.4]]) {
    const frames=Math.round(seconds*20),times=[],positions=[], rotations=new Map();
    for(let i=0;i<=frames;i++){
      times.push(i*seconds/frames);pose(name,i/frames);
      positions.push(...bones.get('Hips').position.toArray());
      for(const [id,b] of bones){
        if(!rotations.has(id))rotations.set(id,[]);
        rotations.get(id).push(...b.quaternion.toArray());
      }
    }
    const tracks=[new T.VectorKeyframeTrack(bones.get('Hips').name+'.position',times,positions)];
    for(const [id,values] of rotations){
      if(!values.some((v,i)=>Math.abs(v-values[i%4])>1e-7)&&
         !values.slice(0,4).some((v,i)=>Math.abs(v-bind.get(id).local.toArray()[i])>1e-7))continue;
      tracks.push(new T.QuaternionKeyframeTrack(bones.get(id).name+'.quaternion',times,values));
    }
    clips.push(new T.AnimationClip(name,seconds,tracks));
  }
  for(const [key,b]of bones)b.quaternion.copy(bind.get(key).local);
  bones.get('Hips').position.copy(base);
  root.updateMatrixWorld(true);
  return clips;
}

/**
 * Fit and bind a verified, unposed V11.3 rig. Geometry, visual materials and
 * playable clips are ordinary Three.js data, with no renderer, fetch or other side effects.
 * The caller owns this fresh template and is responsible for disposing the result.
 */
export function buildImageAvatar(T,analysis,{template,quality='medium'}={}) {
  const root=template?.scene??template;
  if(!root?.isObject3D||root.parent||root.userData.imageAvatar)
    throw TypeError('需要一份尚未拟合的独立 G4 母版');
  const rig=deriveImageRig(analysis), warp=createWarp(rig);
  const bones=new Map(), active=new Set(), controls=[], parts=Object.fromEntries(
    ['hair','shirt','pants','hat','leftShoe','rightShoe','shoes','skin','eyes'].map(key=>[key,[]]));
  let body,partition,locks;
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    if(o.isBone)bones.set(o.name.replace(/^mixamorig[:_]?/,''),o);
    if(!o.isMesh)return;
    if(o.isSkinnedMesh&&o.material?.name==='tripo_mat_af9a3f0f'){
      partition=partitionAlanWardrobe(o.geometry);body=o;
    }
    if(o.name==='Alan_V113_SweptLocks'){locks=o;parts.hair.push(o)}
    if(o.userData.alanCapDetail===113)parts.hat.push(o);
    if(o.material?.name==='Alan_V7_SoftLid')parts.skin.push(o);
    if(o.material?.name==='Alan_V7_IrisChestnut')parts.eyes.push(o);
  });
  if(!partition||!body||!locks||bones.size!==65||!JOINTS.every(id=>bones.has(id)))
    throw Error('母版不兼容：需要 G4 原始拓扑、骨骼和服装。');
  const bases=separate(T,root,body,partition,parts);
  const baseSkin=new Map(),alias={shoes:['leftShoe','rightShoe']};
  let triangles=0,vertices=0;
  root.traverse(o=>{
    if(!o.isMesh)return;
    // GLTFLoader may share buffer attributes between glTF primitives.
    // Own mutable streams before changing a single coordinate, morph or normal.
    o.geometry=o.geometry.clone();
    o.material=o.material.clone();
    if(o.material.name==='Alan_V7_Pupil')o.material.roughness=.54;
    if(o.material.name==='Alan_V7_IrisChestnut')o.material.roughness=.44;
    fitGeometry(T,o,warp,active);
    if(o.morphTargetInfluences)controls.push(o);
    if(parts.skin.includes(o))baseSkin.set(o,o.material.color.clone());
    if(o===locks||parts.eyes.includes(o)){shade(T,o.geometry);o.material.vertexColors=true}
    vertices+=o.geometry.attributes.position.count;
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
  });
  const channels=CHANNELS.filter(id=>active.has(id));
  if(channels.length!==52)throw Error('母版形变数量异常：'+channels.length);
  fitJoints(T,root,bones,warp);
  const actions=makeActions(T,root,bones);
  root.name='AlanImageAvatar';
  root.userData.imageAvatar={schema:1,provider:'cpu-parametric',template:'V11.3-G4',
    identity:'template-derived',quality,style:rig.style,scope:'owner-only'};
  const stats={bones:bones.size,morphs:channels.length,triangles,vertices,actions:actions.length};
  const state={hat:rig.hasHat,hair:true,shirt:true,pants:true,leftShoe:true,rightShoe:true};
  const recount=()=>{
    stats.triangles=0;
    root.traverseVisible(o=>{if(o.isMesh)stats.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});
  };
  function setPartVisible(name,value) {
    if(name==='shoes'){for(const key of alias.shoes)setPartVisible(key,value);return}
    if(!Object.hasOwn(state,name))throw RangeError('未知或不可隐藏的部件');
    state[name]=!!value;
    for(const mesh of parts[name])mesh.visible=state[name];
    if(bases[name])bases[name].visible=!state[name];
    locks.visible=state.hair;
    const compression=locks.morphTargetDictionary?.wardrobeCapCompression;
    if(compression!==undefined)locks.morphTargetInfluences[compression]=state.hat ? 1 : 0;
    recount();
  }
  function setPartColor(name,color) {
    if(!Object.hasOwn(parts,name)||!hex(color))throw TypeError('无效部件或颜色');
    const tint=new T.Color(color);
    for(const o of parts[name]){
      if(o.userData.alanCapDetail===113)continue; // keep distinct thread and metal
      if(name==='skin'){
        // A gain relative to the native atlas preserves lips, brows and pore detail.
        // The same gain on lid vertex colors prevents a pale ring around darker eyes.
        const original=baseSkin.get(o);
        // Median unlit G4 atlas sample on hands: sRGB 237, 198, 159.
        // A single gamut limiter avoids clipping green and blue independently.
        const red=tint.r/.846,green=tint.g/.565,blue=tint.b/.347;
        const gain=1/Math.max(1.08,red,green,blue);
        o.material.color.setRGB(original.r*red*gain,original.g*green*gain,original.b*blue*gain);
      } else o.material.color.copy(tint);
    }
  }
  function setExpression(weights={}) {
    if(!weights||typeof weights!=='object')throw TypeError('表情应为具名权重');
    for(const mesh of controls){
      for(const [key,i] of Object.entries(mesh.morphTargetDictionary)){
        if(key==='wardrobeCapCompression')continue;
        mesh.morphTargetInfluences[i]=number(weights[key],0,0,1);
      }
    }
  }
  for(const [key,color] of Object.entries(rig.palette))setPartColor(key,color);
  for(const [key,value] of Object.entries(state))setPartVisible(key,value);
  setExpression();
  return {root,actions,bones,channels,rig,stats,parts,setPartVisible,setPartColor,setExpression};
}
