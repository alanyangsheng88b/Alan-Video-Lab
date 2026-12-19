// Device-local, opt-in binding to the existing canonical V11.3 asset release.
// The bytes never enter the project, export envelope, network or Git.
import {RELEASE, sha256, inspectGLB} from '../packages/alan-character-assets/index.mjs';
import {facePresets} from './face-expressions.mjs';
import {capabilitiesForFace} from './face-pro-commands.mjs';

export const REVIEWED_ACTOR_KEY = 'alan:local-reviewed-actor:v113:1';
const tiers = {low:'低', medium:'中', closeup:'特写候选'};
const predefinedSizes = {8181992:'low',12003932:'medium',16524084:'closeup'};
export async function verifyReviewedActor(bytes) {
  const id = bytes instanceof ArrayBuffer && predefinedSizes[bytes.byteLength];
  if (!id || RELEASE[id] !== await sha256(bytes))
    throw Error('不是已核验的 Alan V11.3 原始 GLB。请使用原始低、中或特写候选模型。');
  const model = inspectGLB(bytes);
  if (model.bones !== 65 || model.morphs !== 52) throw Error('模型缺少原始骨骼或表情绑定');
  return {id, label:'Alan V11.3 · 本机 · '+tiers[id]};
}
export const reviewActorSize = size => Object.hasOwn(predefinedSizes,size);
export function isReviewedActorCapable(caps) {
  if (!caps?.reconstructedV113 || caps.arkitCount!==52 || caps.visemeCount!==6 || !caps.blink) return false;
  const support=capabilitiesForFace(caps,null);
  return facePresets.every(({id})=>support[id]?.enabled);
}
