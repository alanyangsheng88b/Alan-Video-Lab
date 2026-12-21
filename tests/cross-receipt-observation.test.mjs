import test from 'node:test';
import assert from 'node:assert/strict';
import {routeCompute} from '../src/compute-routing.mjs';
import {computeReceiptView} from '../src/compute-receipt-view.mjs';
const now=1_800_000_000_000;
const observation=(provider,operations)=>({schema:'alan.compute.capabilities.v1',provider,
 cost:provider==='local'?'local':'zero',capturedAt:now,platform:'linux',arch:'x64',
 operations,tools:{ffmpeg:'7.1',ffprobe:'7.1',blender:null}});
const settings=(provider,raw,task)=>({mode:provider,task,[provider]:raw,now,allowCloud:true,allowPrivateUpload:true});
for(const provider of ['local','cloud']){
 test(provider+' partial receipt omission is unreported, not proven unimplemented',()=>{
  const task='scene-render';
  const raw=observation(provider,[{task:'media-smoke',available:true,reason:'ready'}]);
  const view=computeReceiptView(raw,provider,{now}).rows.find(r=>r.task===task);
  const route=routeCompute(settings(provider,raw,task));
  assert.equal(view.reason,'unreported');
  assert.equal(route.status,'unavailable');
  assert.equal(route.reason,view.reason);
 });
 test(provider+' empty receipt omission and explicit negative remain distinct',()=>{
  const task='voice-render';
  const omitted=observation(provider,[]);
  const explicit=observation(provider,[{task,available:false,reason:'unimplemented'}]);
  assert.equal(routeCompute(settings(provider,explicit,task)).reason,'unimplemented');
  assert.equal(routeCompute(settings(provider,omitted,task)).reason,'unreported');
 });
}
test('unknown receipt never upgrades readiness and cloud still requires both permissions',()=>{
 const raw=observation('cloud',[]);
 assert.equal(routeCompute({mode:'cloud',task:'cad-export',cloud:raw,now}).reason,'cloud_consent_required');
 assert.equal(routeCompute({mode:'cloud',task:'cad-export',cloud:raw,now,allowCloud:true}).reason,'upload_consent_required');
 const expired={...raw,capturedAt:now-300001};
 assert.equal(routeCompute(settings('cloud',expired,'cad-export')).reason,'missing_receipt');
 assert.equal(routeCompute(settings('local',raw,'cad-export')).reason,'missing_receipt');
});
