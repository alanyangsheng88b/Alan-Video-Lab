import type {Object3D,Group} from 'three';
import type {Character,Vec3} from '../alan-character-sdk/index.mjs';
export type PropId='pcb'|'chip'|'probe';
export type ContactSide='right'|'left';
export interface SceneObject {
  id:PropId;position?:Vec3;rotation?:Vec3;scale?:number;space?:'world'|'actor';
}
export type SceneEvent=
  |{op:'scene.grasp';id:PropId;time:number;side:ContactSide|'both';point?:ContactSide;pointStart?:number;pointEnd?:number}
  |{op:'scene.release';id:PropId;time:number;side?:ContactSide|'both';position?:Vec3};
export interface InteractionScene {objects?:Partial<Record<PropId,SceneObject>>;events?:SceneEvent[]}
export interface Contact {
  side:ContactSide;id:PropId;role:'grip'|'point';reachable:boolean;skinSamples:number;contact:boolean;
  gapMm:number|null;penetrationMm:number|null;thumbGapMm:number|null;fingerGapMm:number|null;
  indexGapMm:number|null;palmGapMm:number|null;tipToChipMm:number|null;
}
export interface ContactReport {
  contacts:Contact[];warnings:string[];positions:Partial<Record<PropId,Vec3>>;
}
export interface Interaction {
  readonly root:Group;readonly report:ContactReport;
  update(data?:InteractionScene,time?:number):ContactReport;
  dispose():void;
}
export interface StagePins {
  center:Vec3;chip:Vec3;left:Vec3;right:Vec3;leftGrip:Vec3;rightGrip:Vec3;leftPoint:Vec3;rightPoint:Vec3;
}
export const STAGES:Record<'table'|'hold'|'lens',StagePins>;
export const DEFAULT_POSITIONS:Record<PropId,Vec3>;
export function stagesFor(prop?:Partial<SceneObject>):typeof STAGES;
export function createInteraction(parent:Object3D|null,actor:Character):Interaction;
export function gripPose(side:ContactSide|Capitalize<ContactSide>,amount:number,digit?:string):Record<string,Vec3>;
export function handPose(side:ContactSide|Capitalize<ContactSide>,style:'open'|'point'|'grip',amount?:number):Record<string,Vec3>;
export function writeProps(g:object|null,writer:object|null,channel:((index:number,path:string,components:number,get:()=>number[])=>void)|null,actor:Character,data:InteractionScene):{
  sample(t:number):ContactReport;dispose():void;
};
