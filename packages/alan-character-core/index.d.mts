import type {CharacterTimeline, SpeechValue, MotionLayer} from '../alan-character-timeline/index.mjs';
export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Quality = 'low' | 'medium' | 'closeup' | 'v112';
export type WardrobeSlot = 'cap' | 'shirt' | 'shorts' | 'leftShoe' | 'rightShoe';
/** true = fitted original, false = removed, studio = V11 alternate style. */
export type WardrobeStyle = boolean | 'studio';
export type Wardrobe = Record<WardrobeSlot, WardrobeStyle>;
export type IKTarget = 'Head' | 'LeftHand' | 'RightHand' | 'LeftFoot' | 'RightFoot' | 'Hips'
  | 'LeftArmPole' | 'RightArmPole' | 'LeftLegPole' | 'RightLegPole';
export type PresetKind = 'expression' | 'pose' | 'motion' | 'wardrobe' | 'character';
export interface CatalogueItem { readonly id:string; readonly label:string }
export interface PerformanceItem extends CatalogueItem { readonly group:string }
export const EXPRESSIONS: readonly CatalogueItem[];
export const POSES: readonly PerformanceItem[];
export const MOTIONS: readonly PerformanceItem[];
export const FACE_CONTROLS: readonly CatalogueItem[];
export const SLOTS: readonly (CatalogueItem & {readonly id:WardrobeSlot})[];
export const JOINTS: readonly string[];
export const CHANNELS: readonly string[];
export const TARGETS: readonly IKTarget[];
export const QUALITIES: readonly Quality[];
export const RELEASE: Readonly<{
  schemaVersion:1; characterId:'alan'; assetVersion:'11.3.0'; assetRevision:'g4';
}>;

export interface CharacterKeyframe {
  /** Absolute seconds. */
  time:number;
  expression:string;
  intensity:number;
  faceControls:Record<string,number>;
  gaze:Vec2;
  /** Local incremental Euler angles in radians. */
  bones:Record<string,Vec3>;
  /** Local IK targets in the canonical one-metre space. */
  targets:Partial<Record<IKTarget,Vec3>>;
}
export interface CharacterState extends CharacterKeyframe {
  schemaVersion:1;
  characterId:'alan';
  assetVersion:'11.3.0';
  assetRevision:'g4';
  quality:Quality;
  pose:string;
  motion:string|null;
  playing:boolean;
  loop:boolean;
  duration:number;
  speed:number;
  stride:number;
  position:Vec3;
  rotation:Vec3;
  material:{roughness:number};
  wardrobe:Wardrobe;
  expressionBlend?:{id:string;intensity:number};
  keyframes:CharacterKeyframe[];
  /** Optional V1.1 lanes. Legacy V1.0 snapshots remain valid without them. */
  timeline?:CharacterTimeline;
}
export type CharacterSeed = Omit<Partial<CharacterState>,'wardrobe'|'keyframes'|'expressionBlend'> & {
  wardrobe?:Partial<Wardrobe>;
  keyframes?:Array<Partial<CharacterKeyframe> & {time:number}>;
  expressionBlend?:CharacterState['expressionBlend']|null;
};
export interface CharacterPreset {
  schemaVersion:1;
  kind:PresetKind;
  name:string;
  state:CharacterState;
}
export function normalizeState(input?:CharacterSeed):CharacterState;
export const createState:typeof normalizeState;
export function makeKeyframe(state:CharacterState,time?:number):CharacterKeyframe;
export interface SampledFrame extends CharacterState {
  /** Sample-only, intensity-weighted surfaces: aa, ee, oh, ou, mbp, fv. */
  speech?:SpeechValue & {visemeWeights:[number,number,number,number,number,number]};
  expressionControls?:Record<string,number>;
  expressionLayers?:Array<{id:string;intensity:number}>;
  motionLayers?:MotionLayer[];
}
export function applyFramePatch(input:CharacterSeed, patch:CharacterSeed|((frame:SampledFrame)=>CharacterSeed)):CharacterState;
/** Sample from a normalized snapshot. Treat non-keyed fields as read-only during evaluation. */
export function sampleState(state:CharacterState,time?:number):SampledFrame;
export function createPreset(kind:PresetKind,name:string,state:CharacterState):CharacterPreset;
export function applyPreset(state:CharacterState,preset:CharacterPreset):CharacterState;
