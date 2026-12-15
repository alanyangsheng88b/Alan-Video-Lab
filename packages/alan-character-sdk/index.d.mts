import type {Bone, Group, Object3D, Vector3} from 'three';
import type {
  CharacterState, CharacterSeed, Quality, Vec2, Vec3, Wardrobe, IKTarget
} from '../alan-character-core/index.mjs';
export * from '../alan-character-core/index.mjs';

export const SDK_VERSION: '1.0.0';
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
