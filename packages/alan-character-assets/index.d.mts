export type Quality = 'low' | 'medium' | 'closeup' | 'v112';
export type Binary = ArrayBuffer | ArrayBufferView;
export type Joint = {name:string; parent:string|null};
export type CatalogItem = {id:string; label:string; group?:string};
export interface ModelStats {
  bytes:number;
  triangles:number;
  bones:number;
  morphs:number;
  materials:number;
  textures:number;
  animations:number;
}
export interface Inspection extends ModelStats {
  joints:Joint[];
  targetNames:string[];
  channels:string[];
}
export interface Model extends ModelStats {
  version:'11.3.0'|'11.2.0';
  purpose:'light'|'editing'|'closeup-candidate'|'previous-medium';
  url:string;
  sha256:string;
  geometry:string;
  skinnedTriangles:number;
  attachedTriangles:number;
  images:{id:number; mimeType:string; view:number; dimensions:[number,number]}[];
  textureImages:number[];
  surfaces:{name:string; baseColorTexture:number|null; normalTexture:number|null}[];
  morphBindings:{mesh:number; name:string; targets:string[]}[];
  extensions:string[];
}
export interface Manifest {
  spec:typeof SPEC;
  id:'alan';
  version:'11.3.0';
  revision:'g4';
  defaultQuality:'medium';
  source:{owner:string; title:string; baseline:string; previous:string; scope:'owner-only'; redistribution:false};
  compatibility:{sdk:'1.x'; three:'0.170.0'; gltf:'2.0'; transport:'self-contained-glb'};
  space:{unit:'meter'; handedness:'right'; up:'+Y'; front:'+Z'; subjectLeft:'+X';
    nominalBindHeight:number; origin:'ground'; rotation:'radians'; time:'seconds'};
  rig:{sha256:string; root:string; bindPose:string; joints:Joint[]};
  channels:string[];
  expressions:CatalogItem[];
  wardrobe:{slots:string[]; variants:string[]};
  motion:{source:string; defaultDuration:number; poses:CatalogItem[]; actions:CatalogItem[]};
  models:Record<Quality,Model>;
}
export const SPEC:'alan-character-asset/1';
export const RIG:string;
export const MANIFEST_SHA256:string;
export const RELEASE:Readonly<Record<Quality,string>>;
export function sha256(data:Binary):Promise<string>;
export function inspectGLB(data:Binary):Inspection;
export function validateManifest(manifest:unknown):Manifest;
export function verifyGLB(data:Binary, model:Model):Promise<Inspection>;
export function loadManifest(url?:string|URL, options?:{signal?:AbortSignal}):Promise<Manifest>;
export function loadModelBytes(manifest:Manifest, quality?:Quality, options?:{signal?:AbortSignal}):Promise<ArrayBuffer>;
/** Local, pinned catalog. Never falls through to network for missing LODs. */
export function openLocalCatalog(catalog:Binary,quality:Quality,model:Binary):Promise<Manifest>;
export function closeLocalCatalog(manifest:Manifest):void;
