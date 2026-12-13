import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {connectFaceReview} from '../src/face-pro-review.js';

// Unit fixtures exercise the controller's validation/lifecycle only. Real model
// rendering, image decoding and frame synchrony need the owner browser suite.
const sample=magic=>{const b=Buffer.alloc(32);b.writeUInt32BE(magic);return b};
const glb=sample(0x676c5446),png=sample(0x89504e47);
const path=(bytes,name)=>'/sample/'+createHash('sha256').update(bytes).digest('hex')+'/'+name;
const paths={comparisonUrl:path(glb,'comparison.glb'),referenceUrl:path(png,'reference.png')};
function harness(t,request,assets=paths){
 const previous=Object.getOwnPropertyDescriptor(globalThis,'location');
 Object.defineProperty(globalThis,'location',{value:{origin:'https://studio.example'},configurable:true});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'location',previous);else delete globalThis.location});
 const calls=[],states={},actions=[],errors=[],refs=[];
 const baseline={dataset:{},width:220,height:220};
 const image={removeAttribute(name){delete this[name]},async decode(){refs.push(this.src)}};
 const ui={
  el:{querySelector:selector=>({'#faceProBaseline':baseline,'#faceProReference':image})[selector]},
  setReviewAvailability:value=>{states.availability=value},
  setReview:(kind,value)=>{states[kind]=value},
  status:error=>errors.push(error)
 };
 const renderer={async setSideBySide(payload){actions.push(payload);return true}};
 t.mock.method(globalThis,'fetch',async (url,init)=>{calls.push({url,init});return request(url,init)});
 const controller=connectFaceReview(ui,renderer,assets);
 t.after(()=>controller.dispose());
 return {controller,states,calls,actions,errors,baseline,image,refs};
}

test('no request before opt-in, no external, unpinned, redirected or substituted review path',async t=>{
 const good=paths.referenceUrl;
 for(const malformed of ['',null,{},'//host.example'+good,'https://host.example'+good,good+'?x',good+'#x',
  good+'/..',good+'\n',good.replace('reference.png','actor.glb'),good.replace('/sample/','/sample/../sample/')]){
  const calls=[];
  const ui={el:{querySelector:()=>null},setReviewAvailability:v=>calls.push(v)};
  const r=connectFaceReview(ui,null,{comparisonUrl:malformed,referenceUrl:malformed});
  await r.toggle('reference');await r.toggle('split');r.dispose();
  assert.deepEqual(calls,[{split:false,reference:false}]);
 }
 const {controller,states,calls}=harness(t,()=>new Response(png));
 assert.equal(calls.length,0);
 assert.deepEqual(states.availability,{split:true,reference:true});
 await controller.toggle('reference');
 assert.equal(calls.length,1);
 const [{url,init}]=calls;
 assert.equal(url.href,'https://studio.example'+good);
 assert.equal(init.redirect,'error');assert.equal(init.mode,'same-origin');
 assert.equal(init.credentials,'same-origin');assert.equal(init.referrerPolicy,'no-referrer');
});

test('modified bytes and oversized responses never reach the renderer or image decoder',async t=>{
 const damaged=Buffer.from(glb);damaged[24]^=1;
 const {controller,actions,refs,errors,states}=harness(t,url=>url.pathname.endsWith('.glb')?
  new Response(damaged):new Response(png,{headers:{'content-length':String((4<<20)+1)}}));
 await controller.toggle('split');await controller.toggle('reference');
 assert.deepEqual(refs,[]);assert.ok(actions.every(a=>!a.enabled));
 assert.equal(states.split,'off');assert.equal(states.reference,'off');
 assert.equal(errors.length,2);assert.match(errors[0],/校验/);
});

test('toggling off a late fetch and disposing during a second one never re-open the viewer',async t=>{
 const pending=[];
 const {controller,states,actions,calls,errors}=harness(t,()=>new Promise(resolve=>pending.push(resolve)));
 const late=controller.toggle('split');
 assert.equal(states.split,'loading');
 await controller.toggle('split');
 assert.equal(calls[0].init.signal.aborted,true);
 const current=controller.toggle('split');
 pending[0](new Response(glb));await late;
 assert.equal(states.split,'loading');
 controller.dispose();
 assert.equal(calls[1].init.signal.aborted,true);
 pending[1](new Response(glb));await current;
 assert.ok(actions.every(a=>!a.enabled));assert.deepEqual(errors,[]);
 assert.equal(states.split,'off');
});

test('closing a dual inspection releases the baseline, canvas pixels and temporary image URL exactly once',async t=>{
 const revoked=[];
 const original=URL.revokeObjectURL;
 t.mock.method(URL,'revokeObjectURL',url=>{revoked.push(url);original.call(URL,url)});
 const {controller,actions,states,image,refs,baseline,errors}=harness(t,url=>new Response(url.pathname.endsWith('.glb')?glb:png));
 await controller.toggle('split');await controller.toggle('reference');
 assert.equal(actions[0].enabled,true);assert.equal(actions[0].canvas,baseline);
 assert.equal(actions[0].modelFile.type,'model/gltf-binary');
 assert.equal(states.split,'on');assert.equal(states.reference,'on');
 assert.match(image.src,/^blob:/);assert.deepEqual(refs,[image.src]);
 controller.dispose();controller.dispose();
 assert.deepEqual(errors,[]);assert.deepEqual(revoked,refs);
 assert.equal(image.src,undefined);assert.equal(baseline.width*baseline.height,1);
 assert.deepEqual(actions.map(a=>a.enabled),[true,false]);
});
