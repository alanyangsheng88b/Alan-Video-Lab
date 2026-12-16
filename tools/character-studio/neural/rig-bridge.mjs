// V2.5 CPU control schema, not an identity source. Nothing visible is exported.
import * as T from 'three';
import {JOINTS} from '../../../packages/alan-character-core/catalog.mjs';
import {buildIdentityAvatar} from '../../../apps/alan-character-studio/identity-rig.mjs';
const base=buildIdentityAvatar(T,{style:'real',palette:{},profile:{
  face:{},hair:{},clothing:{},body:{}
}},{quality:'low'});
const {bones,actions}=base;
const joints=JOINTS.map(name=>{
  const bone=bones.get(name);
  return {name,parent:bone.parent.isBone ? bone.parent.name : null,xyz:bone.getWorldPosition(new T.Vector3()).toArray()};
});
const clips=actions.filter(a=>a.name==='explain'||a.name==='wave').map(a=>{const {name,tracks,duration}=a.toJSON();return {name,tracks,duration};});
process.stdout.write(JSON.stringify({format:"alan-control-source/1",joints,clips}));
