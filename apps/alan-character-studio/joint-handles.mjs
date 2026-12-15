import {Vector3,Quaternion} from 'three'
import {sampleState} from '../../packages/alan-character-core/index.mjs'

const effectors=['LeftHand','RightHand','LeftFoot','RightFoot']
const poles={LeftForeArm:'LeftHand',RightForeArm:'RightHand',LeftLeg:'LeftFoot',RightLeg:'RightFoot'}
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
const button=(text,label,key,value)=>{
 const el=document.createElement('button')
 el.textContent=text;el.dataset[key]=value;el.title=label;el.setAttribute('aria-label',label)
 return el
}
// The handle belongs to the viewport, never to the exported GLB. XYZ are
// actor offsets in the selected bone's bind-local rotation frame. IK dragging
// unprojects in the camera-facing plane and translates the actual effector.
export function jointHandles({canvas,camera,actor,schedule,begin,end,notice,problem}){
 const root=document.createElement('div'),anchor=document.createElement('div')
 root.id='joint-handle';root.hidden=true;anchor.className='handle-origin'
 const move=button('✥','在视图平面拖动 IK 目标','move','ik')
 const pole=button('P','移动肘部或膝盖方向','move','pole')
 const axes=['X','Y','Z'].map(a=>button(a,'拖动以旋转局部 '+a+' 轴','axis',a))
 const readout=document.createElement('output')
 root.append(anchor,move,...axes,pole,readout);canvas.parentElement.append(root)
 const world=new Vector3(),ndc=new Vector3()
 let joint,drag
 function update(enabled,name){
  const bone=enabled&&actor.bones.get(name)
  if(!bone){root.hidden=true;return}
  bone.getWorldPosition(world);ndc.copy(world).project(camera)
  root.hidden=/(_End|4)$/.test(name)||Math.abs(ndc.x)>1||Math.abs(ndc.y)>1||Math.abs(ndc.z)>1
  if(root.hidden)return
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(joint!==name){
   joint=name
   root.dataset.jointName=name
   move.hidden=!effectors.includes(name)&&!poles[name]&&!['Head','Hips'].includes(name)
   move.title=poles[name]?'拖动肘部或膝盖方向':name==='Head'?'拖动头部注视点':'在视图平面拖动 IK 目标'
   move.setAttribute('aria-label',move.title)
   pole.hidden=!effectors.includes(name)
  }
  const px=(ndc.x+1)*w/2,py=(1-ndc.y)*h/2
  const left=clamp(px-root.offsetWidth/2,4,w-root.offsetWidth-4)
  const top=py>93?py-root.offsetHeight-17:py+17
  root.style.transform='translate('+Math.round(left)+'px,'+Math.round(top)+'px)'
  anchor.style.left=(px-left)+'px';anchor.style.top=(py-top)+'px'
 }
 root.onpointerdown=e=>{
  const el=e.target.closest('button')
  if(!el||drag||!e.isPrimary||e.button!==0)return
  e.preventDefault()
  try{
   const point=actor.bones.get(joint).getWorldPosition(new Vector3())
   const state=sampleState(actor.getState()),rig=actor.getRig()
   const idx=['X','Y','Z'].indexOf(el.dataset.axis)
   const target=el===pole?joint:poles[joint]
   const local=actor.root.worldToLocal(point.clone())
   if(target)local.fromArray(rig.constraints[target].pole)
   else if(state.targets[joint])local.fromArray(state.targets[joint])
   else if(joint==='Head')local.z+=.8
   drag={el,pointer:e.pointerId,x:e.clientX,y:e.clientY,local,
    z:actor.root.localToWorld(local.clone()).project(camera).z,
    limits:rig.joints.find(j=>j.name===joint).limits,idx,target,
    rotation:[...(state.bones[joint]||[0,0,0])],changed:false}
   el.setPointerCapture(e.pointerId)
   actor.pause();begin();readout.value=joint
  }catch(err){problem(err);drag=null}
 }
 root.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y
  if(Math.abs(dx)+Math.abs(dy)<2&&!d.changed)return
  d.changed=true
  try{
   if(d.idx>=0){
    const rot=d.rotation.slice(),[min,max]=d.limits[d.idx]
    const desired=rot[d.idx]+(dx-dy)*Math.PI/(e.shiftKey?1000:300)
    rot[d.idx]=clamp(desired,min,max)
    actor.setBone(joint,rot)
    d.commands=[{op:'pose.rotate',bone:joint,rotation:rot}]
    readout.value=d.el.dataset.axis+' '+Math.round(rot[d.idx]*180/Math.PI)+'°'+(desired===rot[d.idx]?'':' · 限位')
   }else{
    const delta=new Vector3(2*dx/canvas.clientWidth,-2*dy/canvas.clientHeight,d.z).unproject(camera)
     .sub(new Vector3(0,0,d.z).unproject(camera))
    const r=actor.root.getWorldQuaternion(new Quaternion()).invert()
    delta.applyQuaternion(r).divide(actor.root.getWorldScale(new Vector3()))
    const target=d.local.clone().add(delta).toArray()
    if(d.target)actor.setPole(d.target,target)
    else{
     actor.setTarget(joint,target)
     d.commands=[{op:'pose.target',target:joint,position:target}]
    }
    const c=actor.getRig().constraints[d.target||joint]
    readout.value=c&&(!c.reachable||c.limited||c.poleLimited)?'已达关节限位':target.map(x=>x.toFixed(2)).join(' ')+' m'
   }
   schedule()
  }catch(err){problem(err);finish(e)}
 }
 function finish(e){
  if(!drag||drag.pointer!==e.pointerId)return
  const d=drag;drag=null
  if(d.el.hasPointerCapture(d.pointer))d.el.releasePointerCapture(d.pointer)
  if(readout.value.includes('限位'))notice('目标超出关节可达范围，已限制在安全范围内。')
  readout.value=''
  end(d.changed,d.commands)
 }
 root.onpointerup=finish;root.onpointercancel=finish;root.onlostpointercapture=finish
 root.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  const el=e.target,axis=['X','Y','Z'].indexOf(el.dataset.axis),dir=['ArrowRight','ArrowUp'].includes(e.key)?1:-1
  begin()
  try{
   actor.pause()
   if(axis>=0){
    const rot=[...(sampleState(actor.getState()).bones[joint]||[0,0,0])]
    const [a,b]=actor.getRig().joints.find(j=>j.name===joint).limits[axis]
    rot[axis]=clamp(rot[axis]+dir*Math.PI/180,a,b)
    actor.setBone(joint,rot)
   }else{
    const delta=[0,0,0]
    delta[e.key==='ArrowRight'||e.key==='ArrowLeft'?0:e.shiftKey?2:1]=dir*.005
    if(el===pole)actor.setPole(joint,actor.getRig().constraints[joint].pole.map((n,i)=>n+delta[i]))
    else actor.translateJoint(joint,delta)
   }
  }catch(err){problem(err)}
  end(true)
 }
 return {update,dispose:()=>root.remove()}
}
