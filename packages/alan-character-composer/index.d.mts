import type {Character} from '../alan-character-sdk/index.mjs';
import type {CharacterSeed} from '../alan-character-core/index.mjs';
import type {Command,SceneSeed} from '../alan-character-command/index.mjs';
export interface Beat {start:number;end:number;label:string}
export interface PerformanceReport {
  warnings:string[];
  issues:{key:string;time:number;message:string}[];
  metrics:{
    samples:number;maxIkErrorMm:number;maxFootSlipMm:number;maxFootIntrusionMm:number;
    maxSpeedMps:number;maxAccelerationMps2:number;loopGapMm:number;gripSamples:number;
    pointSamples:number;maxGripGapMm:number;maxPointGapMm:number;maxHandIntrusionMm:number;
    eyeSamples:number;maxLidIntrusionMm:number;
  };
}
/** Generates a reviewable, untrusted six-track draft, never mutates the current project. */
export function composeDemonstration(options?:{
  state?:CharacterSeed;fps?:number;duration?:number;scene?:SceneSeed;beats?:Beat[];
}):{commands:Command[];steps:Beat[];previewTime:number;warnings:string[]};
/** Sample an isolated instance of the authorized rig in seconds. Not a visual sign-off. */
export function validatePerformanceAsync(actor:Character,options?:{
  scene?:SceneSeed;fps?:number;signal?:AbortSignal;
}):Promise<PerformanceReport>;
