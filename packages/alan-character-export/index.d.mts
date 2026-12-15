import type {Character, CharacterState} from '../alan-character-sdk/index.mjs';

export type ExportOptions = {fps?:12|24|30|60};
export interface ReleaseReceipt {
  kind:'character'|'animation';
  state:CharacterState;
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
