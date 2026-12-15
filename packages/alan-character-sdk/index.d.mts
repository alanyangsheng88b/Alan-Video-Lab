import type {Bone, Group, Object3D, Vector3} from 'three';
import type {
  CharacterState, CharacterSeed, SampledFrame, Quality, Vec2, Vec3, Wardrobe, IKTarget
} from '../alan-character-core/index.mjs';
export * from '../alan-character-core/index.mjs';

export const SDK_VERSION: '1.2.0';
import type {CharacterTimeline} from '../alan-character-timeline/index.mjs';
export * as timeline from '../alan-character-timeline/index.mjs';
export * as viseme from '../alan-character-viseme/index.mjs';
export {loadCharacterPackage,inspectReleaseZIP,restoreReleaseZIP,exportReleaseZIP} from '../alan-character-export/index.mjs';
export interface RigConstraint {
 target:Vec3|null;actual:Vec3;pole:Vec3;error:number;limited:boolean;reachable:boolean;grounded:boolean;floor:number;poleLimited:boolean;
}
export interface RigJoint {name:string;parent:string|null;depth:number;position:Vec3;limits:[[number,number],[number,number],[number,number]]}
export interface RigSnapshot {joints:RigJoint[];constraints:Record<'LeftHand'|'RightHand'|'LeftFoot'|'RightFoot',RigConstraint>}

import type {Manifest as CharacterManifest} from '../alan-character-assets/index.mjs';
export type {Manifest as CharacterManifest, Model as CharacterModel, ModelStats as CharacterModelInfo,
  Joint, Inspection as GLBInfo} from '../alan-character-assets/index.mjs';
export {loadManifest,validateManifest,loadModelBytes,inspectGLB,verifyGLB} from '../alan-character-assets/index.mjs';
export interface CharacterOptions {
  /** If omitted, the caller attaches the returned root. */
  scene?:Object3D;
  manifest?:CharacterManifest;
  manifestUrl?:string|URL;
  quality?:Quality;
  state?:CharacterSeed;
  signal?:AbortSignal;
}
export interface MotionOptions {
  /** Seconds of live transition into the next action. Use 0 for immediate playback. */
  fade?:number; duration?:number; speed?:number; stride?:number; loop?:boolean;
}
export interface Character {
  readonly root:Group;
  /** Changes on quality switch. Re-read rather than retaining old rig references. */
  readonly model:Object3D;
  readonly rigRoot:Group;
  readonly bones:ReadonlyMap<string, Bone>;
  readonly manifest:CharacterManifest;
  readonly duration:number;
  getSourceBytes():ArrayBuffer;
  getState():CharacterState;
  /** Read evaluated lane values at the current playhead. */
  getFrame():SampledFrame;
  setTimeline(timeline:CharacterTimeline|null):void;
  getRig():RigSnapshot;
  setPole(limb:'LeftHand'|'RightHand'|'LeftFoot'|'RightFoot',pole:Vec3|null):void;
  translateJoint(name:string,delta:Vec3,space?:'actor'|'local'):void;
  mirrorPose():void;
  resetPose(pose:'default'|'T'|'A'):void;
  getGrip(side:'Left'|'Right',digit?:'Thumb'|'Index'|'Middle'|'Ring'|'Pinky'):number;
  setGrip(side:'Left'|'Right',strength:number,digit?:'Thumb'|'Index'|'Middle'|'Ring'|'Pinky'):void;
  restoreState(state:CharacterSeed):Promise<void>;
  setQuality(quality:Quality):Promise<void>;
  setExpression(id:string, intensity?:number):void;
  setExpressionBlend(id:string|null, intensity?:number):void;
  /** Partial updates. {} resets all, null removes an individual authored channel. */
  setFaceControls(changes:Record<string, number|null>):void;
  setWardrobe(changes:Partial<Wardrobe>):void;
  setMaterial(changes:Partial<CharacterState['material']>):void;
  setPose(id:string):void;
  setBone(name:string, offset:Vec3|null):void;
  setBones(changes:Record<string, Vec3|null>):void;
  /** IK target relative to the character origin, in metres. */
  setTarget(name:IKTarget, target:Vec3|null):void;
  setGaze(...xy:[Vec2]|Vec2):void;
  /** A point in world space, converted to the current local target. */
  lookAt(...target:[Vec3|Vector3|null]|Vec3):void;
  setPosition(...xyz:[Vec3|Vector3]|Vec3):void;
  setRotation(...xyz:[Vec3|Vector3]|Vec3):void;
  playMotion(id:string, options?:MotionOptions):void;
  stopMotion():void;
  pause():void;
  resume():void;
  seek(seconds:number):void;
  update(deltaSeconds:number):void;
  dispose():void;
}
export function loadCharacter(options?:CharacterOptions):Promise<Character>;

export * as command from '../alan-character-command/index.mjs';
export * as director from '../alan-character-director/index.mjs';
export * as interaction from '../alan-character-interaction/index.mjs';
export * as composer from '../alan-character-composer/index.mjs';
export * as acting from '../alan-character-acting/index.mjs';
export * as motionLibrary from '../alan-character-library/index.mjs';
export {CHARACTER_TOOLS,createCharacterToolSession} from '../alan-character-tools/index.mjs';
