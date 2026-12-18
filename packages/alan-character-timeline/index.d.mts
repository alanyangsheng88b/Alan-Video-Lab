import type {CharacterState, SampledFrame, Wardrobe, Vec2, Vec3, IKTarget} from '../alan-character-core/index.mjs';

export type Lane='body'|'hands'|'face'|'speech'|'gaze'|'wardrobe';
export type Easing='linear'|'smooth'|'in'|'out'|'hold'|[number,number,number,number];
export const LANES:readonly Lane[];
export const EASINGS:readonly Exclude<Easing,number[]>[];
export interface JointValue {
  bones?:Record<string,Vec3>;
  targets?:Partial<Record<IKTarget,Vec3>>;
}
export interface BodyValue extends JointValue {
  pose?:string; motion?:string|null; stride?:number; position?:Vec3; rotation?:Vec3;
}
export interface FaceValue {
  expression?:string; intensity?:number; faceControls?:Record<string,number>;
  expressionBlend?:{id:string;intensity:number};
}
export interface SpeechValue {
  viseme?:string; syllable?:string; character?:string;
  faceControls?:Record<string,number>; intensity?:number;
}
export interface LaneValues {
  body:BodyValue;
  hands:JointValue;
  face:FaceValue;
  speech:SpeechValue;
  gaze:JointValue & {gaze?:Vec2};
  wardrobe:{wardrobe?:Partial<Wardrobe>;material?:{roughness:number}};
}
export type KeyInput<L extends Lane=Lane> = {id?:string; time:number; value:LaneValues[L]; ease?:Easing};
export type Key<L extends Lane=Lane> = Required<KeyInput<L>>;
export interface MotionClip {
  id:string; motion:string; start:number; duration:number; sourceDuration:number;
  offset:number; speed:number; loop:boolean; fadeIn:number; fadeOut:number; ease:Easing;
}
export type ClipInput = Pick<MotionClip,'motion'|'start'|'duration'> & Partial<MotionClip>;
export interface MotionLayer {
  pose:string; motion:string|null; time:number; duration:number; loop:boolean;
  stride:number; weight:number; clipId?:string;
}
export type Tracks = {[L in Lane]:Key<L>[]};
export interface CharacterTimeline {
  version:1; fps:number; duration:number;
  tracks:Tracks; clips:MotionClip[];
  audio?:{name:string;offset:number;duration:number;sha256?:string};
  speechText?:string; speechTiming?:'text-estimate'|'audio-duration-estimate'|'manual';
}
export type TimelineClipboard=Pick<CharacterTimeline,'version'|'tracks'|'clips'> & {origin:number};
export interface TimelineHistory {
  readonly canUndo:boolean; readonly canRedo:boolean;
  snapshot():CharacterTimeline;
  commit(timeline:CharacterTimeline):CharacterTimeline;
  undo():CharacterTimeline;
  redo():CharacterTimeline;
}

export function createTimeline(options?:Partial<CharacterTimeline>):CharacterTimeline;
export function normalizeTimeline(input:unknown,expectedDuration?:number):CharacterTimeline;
export function boneLane(name:string):'body'|'hands'|'gaze';
export function keyValue<L extends Lane>(lane:L,state:CharacterState):LaneValues[L];
export function easeAt(ease:Easing,progress:number):number;
export function snap(timeline:CharacterTimeline,time:number):number;
export function sampleTimeline(timeline:CharacterTimeline,state:CharacterState,time?:number):SampledFrame;
export function insertKey<L extends Lane>(timeline:CharacterTimeline,lane:L,time:number,value:LaneValues[L],ease?:Easing):CharacterTimeline;
export function replaceLane<L extends Lane>(timeline:CharacterTimeline,lane:L,keys:readonly KeyInput<L>[]):CharacterTimeline;
export function selectRange(timeline:CharacterTimeline,lanes:readonly Lane[],from:number,to:number):string[];
export function moveItems(timeline:CharacterTimeline,ids:Iterable<string>,deltaSeconds:number):CharacterTimeline;
export function deleteItems(timeline:CharacterTimeline,ids:Iterable<string>):CharacterTimeline;
export function setEase(timeline:CharacterTimeline,ids:Iterable<string>,ease:Easing):CharacterTimeline;
export function copyItems(timeline:CharacterTimeline,ids:Iterable<string>):TimelineClipboard;
export function pasteItems(timeline:CharacterTimeline,clipboard:TimelineClipboard,atTime:number):CharacterTimeline;
export function addClip(timeline:CharacterTimeline,spec:ClipInput):CharacterTimeline;
export function updateClip(timeline:CharacterTimeline,id:string,patch:Partial<Omit<MotionClip,'id'>>):CharacterTimeline;
export function trimClip(timeline:CharacterTimeline,id:string,start:number,end:number):CharacterTimeline;
export function resizeTimeline(timeline:CharacterTimeline,duration:number):CharacterTimeline;
export function createHistory(initial:CharacterTimeline,limit?:number):TimelineHistory;
