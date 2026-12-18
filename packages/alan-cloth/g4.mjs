// Runtime bridge for the approved G4 atlas. The SDK still owns the rig,
// camera and wardrobe. Only the draw's garment triangles are substituted;
// editor state, skin weights, GLB bytes and evaluated bones stay unchanged.
import {
  BufferAttribute,BufferGeometry,DynamicDrawUsage,Float32BufferAttribute,
  Matrix4,Mesh,MeshBasicMaterial,Vector3
} from 'three'
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs'
import {read} from '../alan-character-export/codec.mjs'
import {createCloth,QUALITY} from './solver.js'
import {materialSettings} from './materials.js'
import {garmentLayout,wristDepth,projectContact} from './mesh.mjs'

const names=['shirt','shorts']
const wristRadius=.018
const clamp=t=>Math.max(0,Math.min(1,t))

// A fitted alternate outfit may already be installed when opening a take.
// In that case the stable index's tail is stale. Recover the complete chart
// layout solely from the SDK's previously authenticated in-memory source.
function originalSlots(actor,source){
  const g=source.geometry
  if(g.drawRange.count===Infinity)return partitionAlanWardrobe(g)?.slots
  const {json,bin}=read(actor.getSourceBytes())
  const primitive=json.meshes.flatMap(m=>m.primitives)
    .find(p=>json.materials[p.material]?.name===source.material.name)
  const a=json.accessors[primitive.indices],v=json.bufferViews[a.bufferView]
  const Type=a.componentType===5123?Uint16Array:a.componentType===5125?Uint32Array:null
  if(!Type||a.count!==g.index.count||v.byteStride)return null
  const data=new Type(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),a.count)
  return partitionAlanWardrobe({attributes:g.attributes,index:new BufferAttribute(data,1)})?.slots
}

function maskForDraw(source,replaced){
  const g=source.geometry,index=g.index
  let masked
  if(replaced){
    const keep=[]
    const last=Math.min(index.count,g.drawRange.start+g.drawRange.count)
    for(let i=g.drawRange.start;i<last;i+=3){
      if(!replaced.has(index.getX(i)))keep.push(index.getX(i),index.getX(i+1),index.getX(i+2))
    }
    masked=new BufferAttribute(new index.array.constructor(keep),1)
  }
  const previous=[]
  for(const pass of ['Render','Shadow']){
    const first='onBefore'+pass,last='onAfter'+pass
    const before=source[first],after=source[last]
    let range
    function begin(...args){
      before.apply(this,args)
      range=g.drawRange
      if(masked)g.index=masked
      g.drawRange={start:0,count:masked?.count??0}
    }
    function end(...args){
      if(range){g.index=index;g.drawRange=range;range=null}
      after.apply(this,args)
    }
    source[first]=begin;source[last]=end
    previous.push(()=>{
      if(range){g.index=index;g.drawRange=range}
      if(source[first]===begin)source[first]=before
      if(source[last]===end)source[last]=after
    })
  }
  return ()=>previous.forEach(f=>f())
}

// Conservative inner capsules measured in the standard G4 metre space. They
// do not claim to reconstruct unseen skin, nor resolve hand/body penetration.
function currentColliders(actor,rest=null){
  const cols=[],temp=new Vector3()
  const bone=id=>rest?rest.get(id):temp.setFromMatrixPosition(actor.bones.get(id).matrixWorld).toArray()
  const add=(id,a,b,radius)=>cols.push({id,a,b,radius})
  for(const side of ['Left','Right']){
    const wrist=bone(side+'Hand')
    add(side+'Wrist',wrist,wrist,wristRadius)
    add(side+'Palm',wrist,bone(side+'HandMiddle1'),.014)
    add(side+'Forearm',bone(side+'ForeArm'),wrist,.015)
    add(side+'Thigh',bone(side+'UpLeg'),bone(side+'Leg'),.035)
    add(side+'Sleeve',bone(side+'Arm'),bone(side+'ForeArm'),.022)
  }
  add('Pelvis',bone('LeftUpLeg'),bone('RightUpLeg'),.041)
  add('Trunk',bone('Spine1'),bone('Spine2'),.068)
  add('Waist',bone('Spine'),bone('Spine1'),.05)
  return cols
}

// The authored G4 shirt/shorts are *closed* manifold islands. Their hidden
// cross-sections at the waist cut straight through the spine. A uniform-radius
// capsule would throw a seam through the garment by 66 mm even at rest. Build
// a bind-pose clearance per body proxy; it is immutable throughout playback,
// and never reduced on the wrist, palm, or forearm. Count exclusions explicitly.
function bodyFit(source,rest){
  const rig=new Map(),s=source.skeleton
  for(let i=0;i<s.bones.length;i++){
    const bind=s.boneInverses[i].clone().invert()
    rig.set(s.bones[i].name.replace(/^mixamorig[:_]?/,''),new Vector3().setFromMatrixPosition(bind).toArray())
  }
  const fit=new Map()
  let excludedPairs=0,trimmedPairs=0
  for(const {id,a,b,radius} of currentColliders(null,rig)){
    if(/Wrist|Palm|Forearm/.test(id))continue
    const A=new Vector3().fromArray(a),D=new Vector3().fromArray(b).sub(A),p=new Vector3()
    const radii=new Float32Array(rest.length/3)
    for(let i=0;i<radii.length;i++){
      p.fromArray(rest,i*3).sub(A)
      const t=clamp(p.dot(D)/(D.lengthSq()||1))
      const d=p.addScaledVector(D,-t).length()
      if(d<radius*.58){excludedPairs++;radii[i]=-1;continue}
      radii[i]=Math.min(radius,d-.003)
      if(d-.003<radius)trimmedPairs++
    }
    fit.set(id,radii)
  }
  return {excludedPairs,trimmedPairs,apply:cols=>cols.map(c=>fit.has(c.id)?{...c,radii:fit.get(c.id)}:c)}
}

function garment(source,name,list,quality,overrides){
  const layout=garmentLayout(source.geometry,list,quality==='high')
  const {count,particle,uv,indices,samples,midpoints,triangles}=layout
  const rest=source.geometry.attributes.position,targets=new Float32Array(count*3)
  const fixed=new Uint8Array(count),anchors=[],point=new Vector3()
  for(let i=0;i<samples.length;i++){
    point.fromBufferAttribute(rest,samples[i])
    const {x,y}=point
    // Lock neckline, shoulder yoke and sleeve cuffs; retain a free lower
    // shirt. Waistband vertices follow their skinned attachment exactly.
    fixed[i]=name==='shirt'?(y>.593||Math.abs(x)>.189):(y>.377&&Math.abs(x)>.084)
    point.toArray(targets,3*i)
  }
  function mids(){
    for(let i=0;i<midpoints.length;i+=2){
      const a=3*midpoints[i],b=3*midpoints[i+1],k=3*(samples.length+i/2)
      for(let j=0;j<3;j++)targets[k+j]=.5*(targets[a+j]+targets[b+j])
    }
  }
  mids()
  for(let i=0;i<midpoints.length;i+=2)
    fixed[samples.length+i/2]=fixed[midpoints[i]]&&fixed[midpoints[i+1]]
  fixed.forEach((flag,i)=>{if(flag)anchors.push(i)})
  const fit=bodyFit(source,targets)
  const cloth=createCloth({positions:targets,indices:triangles,anchors,material:name,quality,overrides})
  function sample(){
    // No G4 face channel moves shirt or shorts. Use full measured skin
    // matrices, not a copy of the root transform or a static shell.
    for(let i=0;i<samples.length;i++){
      const id=samples[i]
      source.applyBoneTransform(id,point.fromBufferAttribute(rest,id))
        .applyMatrix4(source.matrixWorld).toArray(targets,3*i)
    }
    mids()
  }
  sample();cloth.reset(targets)
  const chart=new BufferGeometry(),welded=new BufferGeometry()
  const buffer=n=>new Float32BufferAttribute(n*3,3).setUsage(DynamicDrawUsage)
  chart.setAttribute('position',buffer(particle.length))
  chart.setAttribute('normal',buffer(particle.length))
  chart.setAttribute('color',buffer(particle.length))
  chart.setAttribute('uv',new Float32BufferAttribute(uv,2))
  chart.setIndex(indices)
  welded.setIndex(new BufferAttribute(triangles,1));welded.setAttribute('position',buffer(count))
  const debug=new MeshBasicMaterial({side:source.material.side,vertexColors:true,toneMapped:false})
  const mesh=new Mesh(chart,source.material)
  mesh.name='G4Cloth_'+name
  mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow
  mesh.frustumCulled=false
  function paint(inverse,overlay){
    const dest=welded.attributes.position
    dest.array.set(cloth.positions)
    dest.applyMatrix4(inverse)
    // Accumulate area-weighted normals across shared deformation vertices,
    // then scatter to UV charts. No dark tears at material seam boundaries.
    welded.computeVertexNormals()
    const {position,normal,color}=chart.attributes
    mesh.material=overlay==='off'?source.material:debug
    debug.wireframe=overlay==='mesh'
    for(let i=0;i<particle.length;i++){
      const j=particle[i]
      position.copyAt(i,dest,j)
      normal.copyAt(i,welded.attributes.normal,j)
      if(overlay==='off')continue
      const u=overlay==='mesh'?0:overlay==='strain'?clamp(cloth.strain[j]/.3):
        overlay==='depth'?clamp(cloth.penetrationMm[j]/5):+!!cloth.contact[j]
      color.setXYZ(i,.018+.98*u,.09+.75*(1-u),.028+.97*(1-u))
    }
    position.needsUpdate=normal.needsUpdate=true
    if(overlay!=='off')color.needsUpdate=true
  }
  function release(){
    mesh.removeFromParent()
    chart.dispose();welded.dispose();debug.dispose()
  }
  return {mesh,name,targets,fit,fixed,triangles,cloth,sample,paint,release,anchors}
}

// Baselines: untouched skinned garment or one independent particle projection.
// No solver dynamics; both use the same capsules and final diagnostic units.
function baseline(part,cols,project){
  const {targets,fixed,cloth}=part,{positions:p,contact,penetrationMm,graph,strain}=cloth
  cloth.reset(targets)
  for(let pass=project?0:1;pass<2;pass++)for(const {a,b,radius,radii} of cols){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const d2=dx*dx+dy*dy+dz*dz||1
    for(let i=0,j=0;i<p.length;i+=3,j++){
      const r=(radii?radii[j]:radius)+cloth.material.thickness/2
      if(r<=0)continue
      let x=p[i]-a[0],y=p[i+1]-a[1],z=p[i+2]-a[2]
      const t=clamp((x*dx+y*dy+z*dz)/d2)
      x-=t*dx;y-=t*dy;z-=t*dz
      const ds=x*x+y*y+z*z
      if(ds>(r+1e-6)**2)continue
      const d=Math.sqrt(ds)
      if(pass){
        contact[j]=1;penetrationMm[j]=Math.max(penetrationMm[j],(r-d)*1000)
      }else if(!fixed[j]&&d>1e-9){
        const s=(r-d)/d
        p[i]+=x*s;p[i+1]+=y*s;p[i+2]+=z*s
      }
    }
  }
  for(const {a,b,goal} of graph.stretch){
    if(goal<1e-7)continue
    const stretch=Math.abs(Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2])/goal-1)
    strain[a/3]=Math.max(strain[a/3],stretch);strain[b/3]=Math.max(strain[b/3],stretch)
  }
}

function results(part,wrists){
  const {targets,triangles,name,cloth,fixed,anchors}=part
  const {positions:p,contact,penetrationMm,strain}=cloth
  let contacts=0,pinnedContacts=0,maxDisplacementMm=0
  for(let j=0,i=0;i<p.length;j++,i+=3){
    if(contact[j]){contacts++;if(fixed[j])pinnedContacts++}
    maxDisplacementMm=Math.max(maxDisplacementMm,1000*Math.hypot(
      p[i]-targets[i],p[i+1]-targets[i+1],p[i+2]-targets[i+2]))
  }
  const depth=buffer=>Math.max(...wrists.map(c=>wristDepth(buffer,triangles,c.a,c.radius)))
  return {name,excludedBodyPairs:part.fit.excludedPairs,trimmedBodyPairs:part.fit.trimmedPairs,particles:p.length/3,triangles:triangles.length/3,anchors:anchors.length,contacts,pinnedContacts,
    maxStrain:Math.max(...strain),maxPenetrationMm:Math.max(...penetrationMm),maxDisplacementMm,
    maxWristPenetrationMm:depth(p),rawWristPenetrationMm:depth(targets),
    layerContacts:cloth.metrics.layerContacts,selfContacts:cloth.metrics.selfContacts,
    droppedSeconds:cloth.metrics.droppedSeconds}
}

export function createG4Cloth(actor,{quality='medium',mode='xpbd'}={}){
  let root,source,slots,version,parts=[],restore=[],released=false,overlay='off',previous
  const options={shirt:{},shorts:{}},inverse=new Matrix4()
  function detach(){
    for(const fn of restore)fn()
    for(const p of parts)p.release()
    restore=[];parts=[];previous=null;version=-1
  }
  function rebuild(){
    if(released)throw Error('G4 cloth disposed')
    if(root!==actor.model){
      detach()
      root=actor.model
      source=root.getObjectByName('tripo_mesh_af9a3f0f')
      if(!source?.isSkinnedMesh||source.skeleton?.bones.length!==65)throw Error('G4 garment rig not found')
      slots=originalSlots(actor,source)
      if(!slots?.shirt||!slots?.shorts)throw Error('G4 garment partition unavailable')
    }
    if(version===source.geometry.index.version)return
    detach()
    const replaced=new Set()
    try{
      for(const name of names){
        const variant=source.children.find(m=>m.visible&&m.userData?.alanWardrobePart===name)
        const ids=variant?variant.geometry.index.array:slots[name].flat()
        const p=garment(variant||source,name,ids,quality,options[name])
        parts.push(p);actor.root.add(p.mesh)
        if(variant)restore.push(maskForDraw(variant,null))
        else for(const i of ids)replaced.add(i)
      }
      if(replaced.size)restore.push(maskForDraw(source,replaced))
      version=source.geometry.index.version
    }catch(error){detach();throw error}
  }
  function reset(){
    actor.root.updateMatrixWorld(true)
    rebuild();previous=null;inverse.copy(actor.root.matrixWorld).invert()
    for(const part of parts){
      part.sample()
      part.cloth.reset(part.targets)
      part.paint(inverse,overlay)
    }
  }
  function step(dt){
    if(!Number.isFinite(dt)||dt<0)throw RangeError('Invalid frame duration')
    actor.root.updateMatrixWorld(true)
    rebuild()
    const cols=currentColliders(actor),wrists=cols.filter(c=>c.id.endsWith('Wrist'))
    inverse.copy(actor.root.matrixWorld).invert()
    const report={mode,quality,parts:[]}
    for(const part of parts){
      const {cloth,targets,triangles,fixed}=part
      part.sample()
      const colliders=part.fit.apply(cols)
      if(mode==='xpbd'&&dt>0){
        const other=parts.find(p=>p!==part).cloth
        const layers=[{positions:other.positions,thickness:other.material.thickness}]
        const project=(p,s,f)=>{
          for(let k=0;k<(quality==='high'?3:1);k++)for(let i=0;i<wrists.length;i++){
            const {a,radius}=wrists[i]
            const center=previous?a.map((x,j)=>previous[i].a[j]*(1-f)+x*f):a
            projectContact(p,triangles,center,radius+s.material.thickness/2,fixed,s.contact)
          }
        }
        cloth.step(dt,{targets,colliders,layers,project:quality==='low'?undefined:project})
      }else if(mode!=='xpbd')baseline(part,colliders,mode==='simple')
      else if(!previous)cloth.reset(targets)
      part.paint(inverse,overlay)
      report.parts.push(results(part,wrists))
    }
    previous=wrists
    for(const field of ['maxPenetrationMm','maxDisplacementMm','maxStrain','maxWristPenetrationMm','rawWristPenetrationMm','droppedSeconds'])
      report[field]=Math.max(...report.parts.map(m=>m[field]))
    for(const field of ['excludedBodyPairs','trimmedBodyPairs','contacts','particles','triangles','anchors','pinnedContacts','layerContacts','selfContacts'])
      report[field]=report.parts.reduce((n,m)=>n+m[field],0)
    return report
  }
  const api={
    step,reset,
    setMode(value){
      if(!['off','simple','xpbd'].includes(value))throw RangeError('Unknown G4 cloth mode')
      if(value!==mode){mode=value;reset()}
    },
    setQuality(value){
      if(!Object.hasOwn(QUALITY,value))throw RangeError('Unknown G4 cloth quality')
      if(value!==quality){quality=value;detach();reset()}
    },
    setMaterial(name,overrides={}){
      if(!names.includes(name))throw RangeError('Unknown G4 garment')
      materialSettings(name,overrides)
      options[name]={...overrides}
      parts.find(p=>p.name===name)?.cloth.setMaterial(name,overrides)
    },
    setOverlay(value){
      if(!['off','mesh','depth','strain','contacts'].includes(value))throw RangeError('Unknown garment overlay')
      overlay=value
      for(const p of parts)p.paint(inverse,overlay)
    },
    setWireframe(visible){api.setOverlay(visible?'mesh':'off')},
    dispose(){detach();released=true}
  }
  api.setMode(mode);api.setQuality(quality)
  reset()
  return api
}
