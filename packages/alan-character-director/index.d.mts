import type {CharacterSeed,Vec3} from '../alan-character-core/index.mjs';
import type {Command,SceneSeed,Scope,Locks,Selection} from '../alan-character-command/index.mjs';

export type ExampleId='A'|'B'|'C'|'D';
export const PROMPTS:Readonly<Record<ExampleId,string>>;
export type PlannerSource='local-rules'|'authored'|'imported-json'|'loopback-model';
export interface DirectorContext {
  state?:CharacterSeed; scene?:SceneSeed; version?:number; locks?:Locks; scope?:Scope;
  selection?:Selection & Locks;
  rig?:{joints:ReadonlyArray<{name:string;position:Vec3}>};
}
export interface Step {start:number;end:number;label:string}
export interface Proposal<S extends PlannerSource=PlannerSource>{
  source:S;version:number;commands:Command[];summary:string;steps:Step[];warnings:string[];previewTime:number;
}
export interface ModelInput {
  messages:[{role:'system';content:string},{role:'user';content:string}];
  response_format:{type:'json_object'};
}
export interface LocalModelOptions {
  endpoint:string;model:string;
  /** User authorization for this one invocation. Not persisted. */
  approved:true;signal?:AbortSignal;
}
/** Local deterministic grammar. Not a live model. No network, commit or rendering. */
export function planPerformance(text:string,ctx?:DirectorContext):Proposal<'local-rules'>;
/** Development-time AI-authored score, compiled against this project's current constraints. */
export function authoredProposal(id:ExampleId,ctx?:DirectorContext):Proposal<'authored'>&{
  provenance:{kind:'offline-score';model:'gpt-6.3-astra';effort:'persistent'}
};
export function parseProposal(jsonText:string,ctx?:DirectorContext):Proposal<'imported-json'>;
export function createModelInput(text:string,ctx?:DirectorContext):ModelInput;
/** Explicit loopback chat-completions POST, no API key, cookies or platform dependency. */
export function requestProposal(text:string,ctx:DirectorContext,options:LocalModelOptions):Promise<Proposal<'loopback-model'>>;
