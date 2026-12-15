export type MandarinShape = 'silence'|'aa'|'ee'|'oh'|'ou'|'mbp'|'fv'|'l'|'s';
export const MANDARIN_SHAPES:readonly MandarinShape[];
export interface MandarinKey {
  id?:string;
  time:number;
  ease:'smooth'|'linear'|'hold';
  value:{
    character:string; syllable:string; viseme:MandarinShape;
    intensity:number; faceControls:Record<string,number>;
  };
}
export interface MandarinOptions {
  duration?:number;
  offset?:number;
  intensity?:number;
  /** Supplied word timings in seconds; within-word phoneme timing remains estimated. */
  intervals?:Array<{text:string;start:number;end:number}>;
}
export function visemeControls(shape:MandarinShape):Record<string,number>;
export function phonemesFor(syllable:string):MandarinShape[];
export function generateMandarin(text:string,options?:MandarinOptions):MandarinKey[];
export function editSpeechKey(keys:MandarinKey[],index:number,patch:{time?:number;intensity?:number;viseme?:MandarinShape},duration:number):MandarinKey[];
