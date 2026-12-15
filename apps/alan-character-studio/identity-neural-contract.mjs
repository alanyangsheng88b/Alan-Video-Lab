import {sha256,inspectGLB} from '../../packages/alan-character-assets/index.mjs';

const digest=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const named=v=>typeof v==='string'&&/^[a-zA-Z0-9][.a-zA-Z0-9_/-]{0,95}$/.test(v)&&!v.includes('..');
export const NEURAL_RESULT_SPEC='alan-offline-neural-mesh/1';

export function makeOfflineNeuralJob({imageSha256,sideImageSha256,backend,weightsSha256}){
 if(!digest(imageSha256)||sideImageSha256!==undefined&&!digest(sideImageSha256)||
  !named(backend)||!digest(weightsSha256))throw new TypeError('Offline neural job metadata is invalid.');
 // No filename, pixels, token, URL or executable is accepted from the job itself.
 return Object.freeze({spec:NEURAL_RESULT_SPEC,input:{imageSha256,sideImageSha256},
  backend,weightsSha256,expected:'static-unrigged-mesh',mayUpload:false});
}

export async function verifyOfflineNeuralMesh(bytes,receipt,job){
 if(!job||!receipt||receipt.spec!==NEURAL_RESULT_SPEC||
    receipt.backend!==job.backend||receipt.weightsSha256!==job.weightsSha256||
    receipt.imageSha256!==job.input.imageSha256||receipt.sideImageSha256!==job.input.sideImageSha256||
    !digest(receipt.glbSha256)||!named(receipt.license))throw Error('Offline mesh receipt does not match the authorized input.');
 if(await sha256(bytes)!==receipt.glbSha256)throw Error('Offline mesh bytes differ from the receipt.');
 // The asset reader requires v2 JSON+BIN, no image/buffer URLs and bounded accessors.
 // This admission check does not promise semantic or renderer-level validity.
 const shape=inspectGLB(bytes);
 if(shape.triangles<4||shape.bones||shape.animations||shape.morphs||shape.targetNames.length)throw Error('Expected a static mesh, not a rig or animation.');
 return Object.freeze({spec:NEURAL_RESULT_SPEC,backend:receipt.backend,status:'verified-static-mesh-bytes',
  triangles:shape.triangles,bytes:shape.bytes,rigged:false,photoIdentityVerified:false});
}
