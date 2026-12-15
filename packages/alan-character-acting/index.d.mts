import type {Vec2} from '../alan-character-core/index.mjs';
import type {LaneValues} from '../alan-character-timeline/index.mjs';
export type ActingRegion='all'|'brows'|'eyes'|'cheeks'|'mouth';
export type ActingKey={ [K in 'face'|'gaze']:{op:'motion.key';lane:K;time:number;value:LaneValues[K];ease:'smooth'} }['face'|'gaze'];
/** Seconds and actor-local eye offsets. No playback, model mutation or authority. */
export function revelationKeys(options?:{
  start?:number;end?:number;intensity?:number;from?:Vec2;to?:Vec2;
  holdSeconds?:number;region?:ActingRegion;includeGaze?:boolean
}):ActingKey[];
