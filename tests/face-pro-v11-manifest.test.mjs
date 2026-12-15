import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleReviewAssets,verifyManifest} from '../src/private-sample.mjs';
const digest=n=>n.toString(16).repeat(64);
const rec=n=>({sha256:digest(n),bytes:2048});
const manifest={version:1,actor:'V11',files:{actor:rec(2),project:rec(5),voice:rec(6),music:rec(7)},review:{comparison:rec(4),reference:rec(8)},geometryTiers:{version:1,default:'high',rig:digest(9),tiers:['low','high','ultra'].map((id,i)=>({id,...rec(i+1),triangles:(i+1)*12000,geometry:digest(i+10)}))}};
test('V11 package manifest requires real candidate references and identical default actor bytes',()=>{
 assert.equal(verifyManifest(manifest),manifest);
 assert.equal(sampleReviewAssets(manifest).comparisonVersion,'V10');
 for(const unusable of [
  {...manifest,review:undefined},{...manifest,geometryTiers:undefined},
  {...manifest,files:{...manifest.files,actor:rec(3)}},
  {...manifest,actor:'V10'}
 ])assert.throws(()=>verifyManifest(unusable));
});
