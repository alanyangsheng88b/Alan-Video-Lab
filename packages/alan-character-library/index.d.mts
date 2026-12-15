export type MotionAssetType='pose'|'expression'|'motion'|'performance'|'grasp'|'interaction';
export interface MotionLibraryRecord {
 schema:'alan-character-library/1';id:string;name:string;type:MotionAssetType;version:string;tags:string[];bones:string[];constraints:string[];
 seconds:number;thumbnailTime:number;actor:'alan';asset:'11.3.0-g4';status:'draft'|'verified'|'published';proof?:string;commands:unknown[];
}
export const MOTION_ASSET_TYPES:readonly MotionAssetType[];
export const MOTION_LIBRARY_SCHEMA:'alan-character-library/1';
export function createLibraryDraft(data:Partial<MotionLibraryRecord> & Pick<MotionLibraryRecord,'name'|'commands'>):MotionLibraryRecord;
export function importLibraryRecord(input:unknown):MotionLibraryRecord;
export function verifyLibraryDraft(input:unknown,verify:(commands:unknown[])=>{ok:boolean;proof:string}):MotionLibraryRecord;
export function publishLibraryRecord(input:MotionLibraryRecord,options?:{approved?:boolean}):MotionLibraryRecord;
