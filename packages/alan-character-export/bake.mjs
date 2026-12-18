// Bake only the authorised avatar and optional validated procedural props. No camera, light, UI, playback
// clock or other application nodes leak into the interoperable GLB.
import {Matrix4,Quaternion,Vector3} from 'three';
import {appendData, check} from './codec.mjs';
import {portableSkin} from './portable.mjs';
import {costume} from './costume.mjs';

const key=name=>name.replace(/^mixamorig[:_]?/,'');
function skeleton(g,armature,joints){
  // Standard glTF animation targeting the same node names. A motion-only
  // asset has no mesh or skin, so morph weights cannot target it. The
  // complete facial recipe travels in extras for matching SDK hosts.
  const ids=[armature,...joints], map=new Map(ids.map((id,i)=>[id,i]));
  const nodes=ids.map(id=>{
    const {name,rotation,translation,scale,children}=g.nodes[id];
    const childIds=children?.filter(i=>map.has(i)).map(i=>map.get(i));
    return {name,rotation,translation,scale,...(childIds?.length?{children:childIds}:{})};
  });
  return {asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes,
    buffers:[{}],bufferViews:[],accessors:[]};
}

// Fold the SDK placement, unit conversion and animated pelvis carrier
// onto the glTF Armature. Exclude any ancestor supplied by a host app.
function rootSample(actor){
  const chain=[];
  let node=actor.model.getObjectByName('Armature');
  for(;node;node=node.parent){
    chain.unshift(node);
    if(node===actor.root)break;
  }
  check(chain[0]===actor.root,'角色根坐标缺失');
  const matrix=new Matrix4(), result={position:new Vector3(),quaternion:new Quaternion(),scale:new Vector3()};
  return ()=>{
    matrix.identity();
    for(const o of chain){
      if(o.matrixAutoUpdate)o.updateMatrix();
      matrix.multiply(o.matrix);
    }
    matrix.decompose(result.position,result.quaternion,result.scale);
    result.quaternion.normalize();
    return result;
  };
}

function morphNode(model,node,count){
  const root=model.getObjectByName(node.name);
  const mesh=root?.morphTargetInfluences?root:root?.children.find(c=>c.morphTargetInfluences?.length===count);
  check(mesh?.morphTargetInfluences?.length===count,'形变绑定缺失：'+node.name);
  return mesh;
}

export function bake(source,actor,meta,writeProps,plan){
  const {json:raw,bin}=source, full=meta.kind==='character';
  const joints=raw.skins[0].joints, arm=raw.scenes[raw.scene].nodes[0];
  check(joints.length===65 && raw.nodes[arm].name==='Armature' && !raw.animations?.length);
  const g=full?raw:skeleton(raw,arm,joints);
  const writer=appendData(g,full?bin:new Uint8Array());
  const root=full?arm:0;
  if(full)costume(g,writer,actor.model,g.nodes[root]);
  g.asset.generator=meta.sceneData?'Alan Character Studio 1.2.0':'Alan Character Studio 1.1.0';
  (g.asset.extras??={}).alanRelease=meta;
  const times=Float32Array.from({length:meta.frames},(_,i)=>meta.duration*i/(meta.frames-1));
  const tracks=[];
  function channel(id,path,size,get){
    const values=get();
    check(values.length===size && values.every(Number.isFinite),'角色姿势无效');
    // Open generic viewers on the authored frame, even without autoplay.
    g.nodes[id][path]=values.slice();
    tracks.push({id,path,size,get,data:new Float32Array(size*times.length)});
  }
  // Sample the exact same constrained rig for motion-only and complete GLBs.
  // Only full releases include authored fixture geometry or prop channels.
  const props=plan?writeProps(full?g:null,full?writer:null,full?channel:null,actor,plan):null;
  try{
    const getRoot=rootSample(actor);
    channel(root,'translation',3,()=>getRoot().position.toArray());
    channel(root,'rotation',4,()=>getRoot().quaternion.toArray());
    channel(root,'scale',3,()=>getRoot().scale.toArray());

    for(const [index,id] of joints.entries()){
      const bone=actor.bones.get(key(raw.nodes[id].name));
      check(bone?.isBone,'未找到骨骼：'+raw.nodes[id].name);
      const target=full?id:index+1;
      channel(target,'rotation',4,()=>bone.quaternion.clone().normalize().toArray());
      channel(target,'translation',3,()=>bone.position.toArray());
    }
    if(full)for(const [i,n] of g.nodes.entries()){
      const count=g.meshes[n.mesh]?.extras?.targetNames?.length;
      if(!count)continue;
      const mesh=morphNode(actor.model,n,count);
      if(!mesh.visible)continue;
      // The glTF cut and cap are fixed at the authored frame. If we animate
      // the cap-only groom morph without its matching visibility key the hair
      // collapses to the scalp while no hat is present. Freeze that one weight,
      // leaving every facial morph live and timed wardrobe intact in the SDK.
      const cap=mesh.morphTargetDictionary?.wardrobeCapCompression;
      const compression=mesh.morphTargetInfluences[cap];
      channel(i,'weights',count,()=>cap==null ? mesh.morphTargetInfluences :
        mesh.morphTargetInfluences.map((value,index)=>index===cap?compression:value));
    }

    for(const [i,t] of times.entries()){
      const seconds=i===times.length-1 ? meta.state.duration : t*meta.state.speed;
      actor.seek(seconds);
      props?.sample(seconds);
      for(const {data,size,path,get} of tracks){
        const values=get(), offset=i*size;
        if(path==='rotation' && i>0){
          // q and -q are equivalent. Keep signs continuous for other players.
          const dot=values.reduce((sum,x,j)=>sum+x*data[offset-size+j],0);
          if(dot<0)for(let k=0;k<4;k++)values[k]=-values[k];
        }
        data.set(values,offset);
      }
    }
  }finally{props?.dispose();actor.seek(meta.state.time)}

  const input=writer.add(times,'SCALAR',undefined,true);
  const animation={name:'Alan_'+(meta.state.motion || meta.state.pose),channels:[],samplers:[]};
  for(const {id,path,data} of tracks){
    const type=path==='weights'?'SCALAR':path==='rotation'?'VEC4':'VEC3';
    const output=writer.add(data,type);
    const sampler=animation.samplers.push({input,output,interpolation:'LINEAR'})-1;
    animation.channels.push({sampler,target:{node:id,path}});
  }
  g.animations=[animation];
  const out=writer.finish();
  if(full)portableSkin(g,out);
  return {g,bin:out};
}
