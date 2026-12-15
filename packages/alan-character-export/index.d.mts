import type {Character, CharacterState} from '../alan-character-sdk/index.mjs';

import type {InteractionScene} from '../alan-character-interaction/index.mjs';
export type ExportOptions = {fps?:12|24|30|60;version?:string;sceneData?:InteractionScene};
export interface ReleaseReceipt {
  kind:'character'|'animation';
  state:CharacterState;
  sceneData?:InteractionScene;
  sha256:string;
  sourceSha256:string;
  bytes:number;
  /** Skin joints. A mesh-free motion GLB has zero skinned bones. */
  bones:number;
  morphs:number;
  triangles:number;
  clips:number;
  animatedJoints:number;
  frames:number;
  fps:number;
}
/** Pause the host transport and avoid edits until export settles. */
export function exportCharacterGLB(actor:Character,options?:ExportOptions):Promise<ArrayBuffer>;
export function exportAnimationGLB(actor:Character,options?:ExportOptions):Promise<ArrayBuffer>;
/** Owner-local unencrypted ZIP containing both GLBs, a manifest and instructions. */
export function exportReleaseZIP(actor:Character,options?:ExportOptions):Promise<ArrayBuffer>;
/** Corruption and compatibility checks. A checksum is not a signature. */
export function inspectRelease(buffer:ArrayBuffer):Promise<ReleaseReceipt>;
/** Reconstruct an authorised character recipe without executing untrusted imported geometry. */
export function restoreRelease(actor:Character,buffer:ArrayBuffer):Promise<ReleaseReceipt>;

export interface Publication {
  format:'alan-character-publication/1'|'alan-character-publication/2';
  characterId:'alan';
  version:string;
  sourceSha256:string;
  assetVersion:string;
  scope:'owner-only';
  redistribution:false;
  state:CharacterState;
  sceneData?:InteractionScene;
  files:{name:string;bytes:number;sha256:string;kind?:'character'|'animation'}[];
  rig:{sha256:string;joints:{name:string;parent:string|null}[]};
  channels:string[];
  triangles:number;
  materials:string[];
  textures:{image:number;mimeType:string}[];
  models?:Record<string,{version:string;purpose:string;sha256:string;bytes:number;triangles:number;included:boolean}>;
  clip:{name:string;seconds:number;frames:number;fps:number};
}
export interface PackageOptions {expectedSha256?:string;signal?:AbortSignal}
export interface PublicationReceipt {manifest:Publication;sha256:string}
export interface CharacterPackage extends PublicationReceipt {
  root:Character['root'];
  actor:Character;
  play():void;
  pause():void;
  seek(seconds:number):void;
  update(deltaSeconds:number):void;
  dispose():void;
}
export function inspectReleaseZIP(buffer:ArrayBuffer,options?:PackageOptions):Promise<PublicationReceipt & {
  character:ArrayBuffer;motion:ArrayBuffer;
}>;
export function restoreReleaseZIP(actor:Character,buffer:ArrayBuffer,options?:PackageOptions):Promise<PublicationReceipt>;
/** Authored SDK actor using only the ZIP's selected, verified LOD. Starts paused. */
export function loadCharacterPackage(buffer:ArrayBuffer,options?:PackageOptions & {
  scene?:import('three').Object3D
}):Promise<CharacterPackage>;
