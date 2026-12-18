import type {CharacterState, CharacterSeed, SampledFrame, Vec2, Vec3, Wardrobe, WardrobeSlot, IKTarget,
  CatalogueItem, PerformanceItem} from '../alan-character-core/index.mjs';
import type {Lane, LaneValues, Easing, MotionClip} from '../alan-character-timeline/index.mjs';
import type {Effector, RotationLimits} from '../alan-character-rig/index.mjs';

export const COMMAND_SCHEMA_VERSION:1;
export const COMMAND_OPS:readonly Command['op'][];
export const MAX_COMMANDS:256;
export type CommandErrorCode='INVALID'|'RANGE'|'LIMIT'|'JOINT_LIMIT'|'LOCKED'|'SCOPE'|'CONFLICT'|'OP'|
  'NOT_FOUND'|'VERSION'|'TIME'|'PRECONDITION'|'FORBIDDEN'|'EMPTY_HISTORY';
export class CommandError extends Error {
  readonly code:CommandErrorCode;
  readonly index:number;
  constructor(code:CommandErrorCode,message:string,index?:number);
}
export type Side='left'|'right';
export type Digit='Thumb'|'Index'|'Middle'|'Ring'|'Pinky';
export type PropId='pcb'|'chip'|'probe';
export type TimeRange=[number,number];
export type Source='ai'|'human';
export interface Locks {bones?:string[];tracks?:Lane[];channels?:string[];objects?:PropId[]}
export interface Scope extends Locks {range?:TimeRange}
export interface Selection {
  bone?:string|null; part?:WardrobeSlot|null; object?:PropId|null; lane?:Lane|null; range?:TimeRange|null;
}
export interface Transform {position:Vec3;rotation:Vec3;scale:number;space:'actor'|'world'}
export type Prop=Transform & {id:PropId};
export type SceneEvent=
  | {op:'scene.grasp';id:PropId;side:Side|'both';time:number;point?:Side;pointStart?:number;pointEnd?:number}
  | {op:'scene.release';id:PropId;time:number;side?:Side|'both';position?:Vec3};
export interface Scene {objects:Partial<Record<PropId,Prop>>;events:SceneEvent[]}
export type SceneSeed={objects?:Partial<Record<PropId,Partial<Transform>&{id:PropId}>>;events?:SceneEvent[]};
export interface Blend {id:string;intensity:number}
export type KeyCommand={
  [K in Lane]: {op:'motion.key';lane:K;time:number;value:LaneValues[K];ease?:Easing;replace?:boolean}
}[Lane];
export type Command=
  | ({op:'character.select'} & Selection)
  | {op:'pose.reset'}
  | {op:'pose.preset';id:string}
  | {op:'pose.save'|'pose.restore';name:string}
  | {op:'pose.rotate';bone:string;rotation:Vec3|null}
  | {op:'pose.target';target:IKTarget;position:Vec3|null}
  | {op:'pose.pole';limb:Effector;position:Vec3|null}
  | {op:'pose.grip';side:Side;value:number;digit?:Digit}
  | {op:'face.expression';id:string;intensity?:number;blend?:Blend}
  | {op:'face.controls';controls:Record<string,number|null>}
  | {op:'face.gaze';gaze:Vec2}
  | {op:'wardrobe.set';wardrobe:Partial<Wardrobe>}
  | {op:'motion.track'|'motion.clear';lane:Lane}
  | {op:'motion.configure';duration?:number;fps?:number;speed?:number;loop?:boolean;playing?:boolean;
     speechText?:string;speechTiming?:'text-estimate'|'audio-duration-estimate'|'manual'}
  | {op:'motion.seek';time:number}
  | KeyCommand
  | {op:'motion.delete';id:string}
  | {op:'motion.move';id:string;time:number}
  | {op:'motion.ease';id:string;ease:Easing}
  | ({op:'motion.clip'} & Pick<MotionClip,'motion'|'start'|'duration'> & Partial<Omit<MotionClip,'id'>>)
  | {op:'motion.updateClip';id:string;patch:Partial<Omit<MotionClip,'id'>>}
  | ({op:'scene.add'|'scene.transform';id:PropId} & Partial<Transform>)
  | {op:'scene.clear';id:PropId}
  | SceneEvent;
export type SavedPose=Pick<CharacterState,'pose'|'bones'|'targets'>;
export type PoseBank=Record<string,SavedPose>;
export interface ProjectData {
  state:CharacterState;scene:Scene;selection:Selection;poses:PoseBank;locks:Required<Locks>;
}
export interface ProjectMeta {
  version?:number;scene?:SceneSeed;locks?:Locks;selection?:Selection;poses?:PoseBank;
}
export interface ProposalOptions {
  source?:Source;scope?:Scope;expectedVersion?:number;expectedHash?:string;summary?:string;schemaVersion?:1;
}
export interface CommandOptions extends ProjectMeta,ProposalOptions {}
export interface Affected extends Required<Locks> {range:TimeRange|null}
export interface Difference {path:string;before:unknown;after:unknown}
export interface Validation {ok:true;checks:string[];rigMeasured:false}
export interface Receipt {
  source:Source;version:number;baseHash:string;hash:string;summary:string;
  commands:Command[];diff:Difference[];affected:Affected;validation:Validation;
}
export interface Preview extends Receipt,ProjectData {
  schemaVersion:1;scope:Scope;
  results:{index:number;op:Command['op'];ok:true;affected:Affected}[];
}
export interface LogEntry extends Receipt {
  kind:'commit'|'reject'|'sync'|'undo'|'redo'|'locks';compact?:boolean;totalChanges?:number;commandsHash?:string;
}
export interface Snapshot extends ProjectData {version:number;hash:string;log:LogEntry[]}
export interface Metadata extends ProjectMeta {log?:LogEntry[]}
export interface SyncOptions extends Omit<ProjectMeta,'version'> {
  source?:'human';expectedVersion?:number;expectedHash?:string;summary?:string;
}
export interface RigAnalysis {joints:{name:string;parent:string|null;limits:RotationLimits}[]}
export interface CharacterInfo {
  characterId:'alan';assetVersion:'11.3.0';assetRevision:'g4';schemaVersion:1;commandSchemaVersion:1;
  coordinates:string;channels:readonly string[];slots:readonly CatalogueItem[];tracks:readonly Lane[];
  poses:readonly PerformanceItem[];motions:readonly PerformanceItem[];expressions:readonly CatalogueItem[];
}
export interface QueryResults {
  'character.info':CharacterInfo; 'character.rig':RigAnalysis; 'character.state':CharacterState;
  'character.selection':Selection; 'character.time':number; 'motion.sample':SampledFrame;
  'scene.state':Scene; 'project.snapshot':Pick<Snapshot,'state'|'scene'|'selection'|'version'> & {locks:Locks};
  'project.validate':{ok:true;version:number;checks:string[]};
}
export type Query={op:Exclude<keyof QueryResults,'motion.sample'>}|{op:'motion.sample';time:number};
export function queryCharacter<Q extends Query>(input:CharacterSeed,query:Q,options?:ProjectMeta): QueryResults[Q['op']];
export interface Engine {
  snapshot():Snapshot;
  preview(commands:readonly Command[],options?:ProposalOptions):Preview;
  commit(proposal:Preview):Snapshot;
  reject(proposal:Preview):Snapshot;
  rollback(proposal:Preview):Snapshot;
  execute(commands:readonly Command[],options?:ProposalOptions):Snapshot;
  query<Q extends Query>(input:Q): QueryResults[Q['op']];
  sync(input:CharacterSeed,options?:SyncOptions):Snapshot;
  setLocks(locks:Locks):Snapshot;
  readonly canUndo:boolean;
  readonly canRedo:boolean;
  undo():Snapshot;
  redo():Snapshot;
}
export function createCommandEngine(input?:CharacterSeed,options?:Metadata):Engine;
export function validateCommands(data:unknown):Command[];
export function previewCommands(input:CharacterSeed,commands:readonly Command[],options?:CommandOptions):Preview;
export const replayCommands:typeof previewCommands;
export function fingerprint(data:unknown):string;
export function diffProjects(before:unknown,after:unknown):Difference[];
export function normalizeScene(input?:unknown,duration?:number):Scene;
export function normalizeLocks(input?:unknown):Required<Locks>;
export function normalizeScope(input?:unknown):Scope;
export function normalizeSelection(input?:unknown):Selection;
export interface RigPositions {joints:{name:string;position:Vec3}[]}
export interface PinReport {
  ok:boolean;tolerance:number;pins:{name:string;from:Vec3;to:Vec3;distance:number;ok:boolean}[];
}
export function compareRigPins(before:RigPositions,after:RigPositions,locks:Locks,tolerance?:number):PinReport;
