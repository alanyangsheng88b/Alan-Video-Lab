import test from 'node:test';
import assert from 'node:assert/strict';
import * as timing from '../src/gpu-timer.mjs';

// Deterministic driver-level tests; actual canvas motion and the paused
// quality frame are still mandatory in motion-library and face-pro browser tests.
function testGL(){
 let id=0;
 const gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,WAIT_FAILED:5,
  lost:false,isContextLost(){return this.lost},flushed:0,pending:new Set(),released:[],
  fenceSync(cond,flags){
   assert.equal(cond,1);assert.equal(flags,0);const sync={id:id++,result:4};
   this.pending.add(sync);return sync;
  },
  flush(){this.flushed++},
  clientWaitSync(sync,flags,time){
   assert.equal(flags,0);assert.equal(time,0);return sync.result;
  },
  deleteSync(sync){assert.ok(this.pending.delete(sync));this.released.push(sync.id)}
 };
 return gl;
}

test('audition yields instead of queuing more GL batches behind a slow pose',()=>{
 assert.equal(typeof timing.createPreviewFence,'function');
 const gl=testGL(),f=timing.createPreviewFence(gl);
 assert.equal(f.ready(),true);f.submit();
 assert.equal(gl.flushed,1);
 for(let i=0;i<40;i++)assert.equal(f.ready(),false);
 assert.equal(gl.pending.size,1);
 [...gl.pending][0].result=gl.CONDITION_SATISFIED;
 assert.equal(f.ready(),true);
 f.submit();
 assert.deepEqual(gl.released,[0]);
 f.dispose();f.dispose();
 assert.deepEqual(gl.released,[0,1]);assert.equal(f.ready(),false);
});
test('context reset cannot stall new auditions or delete stale driver handles',()=>{
 assert.equal(typeof timing.createPreviewFence,'function');
 const gl=testGL(),f=timing.createPreviewFence(gl);
 f.submit();gl.lost=true;f.reset();gl.pending.clear();gl.lost=false;
 assert.equal(f.ready(),true);f.submit();[...gl.pending][0].result=gl.WAIT_FAILED;
 assert.equal(f.ready(),true);assert.deepEqual(gl.released,[1]);f.dispose();
});


import * as motion from '../src/motion-library-preview.js';
test('dropped wall-clock cycles still expose each distinct authored thumbnail pose',()=>{
 assert.equal(typeof motion.nextCardPose,'function');
 const wave={id:'wave',cache:[{slot:0},{slot:6}],index:0,start:0};
 assert.equal(motion.nextCardPose(wave,930,12),0);
 assert.equal(motion.nextCardPose(wave,950,12),1);
 // A saturated renderer may present only once per period. Modulo alone
 // would keep returning the original poster.
 for(let i=1;i<=5;i++){
  wave.index=motion.nextCardPose(wave,i*1900,12);
  assert.equal(wave.index,i%2);wave.start=i*1900;
 }
});
test('partially warmed cards play chronologically rather than in render order',()=>{
 assert.equal(typeof motion.nextCardPose,'function');
 for(const [count,slots] of [[9,[0,4,7,2]],[12,[0,6,3,9]]]){
  const card={id:'explain',cache:slots.map(slot=>({slot})),start:0,index:0};
  const order=[...slots].sort((a,b)=>a-b);
  for(let i=1;i<=slots.length;i++){
   const time=2500*order[i%slots.length]/count+(i===slots.length?2500:0);
   card.index=motion.nextCardPose(card,time+.01,count);
   assert.equal(card.cache[card.index].slot,order[i%slots.length]);card.start=time;
  }
 }
});

test('initial warm-up shares two draws, gives every tile a still before seconds and never starves the hero',()=>{
 assert.equal(typeof motion.planAudition,'function');
 const cards=Array.from({length:8},(_,id)=>({id,cache:[]}));
 const order=[],batches=[];
 let shared=false;
 for(let i=0;i<12;i++){
  const result=motion.planAudition(cards,{count:12,heroDue:true,shared,preferred:cards[3]});
  const {hero,tiles}=result;
  assert.ok(Number(hero)+tiles.length<=2);
  shared=hero&&tiles.length>0;
  batches.push(hero);
  for(const card of tiles){card.cache.push({});order.push(card.id)}
 }
 assert.equal(order[0],3);
 assert.equal(new Set(order.slice(0,8)).size,8);
 assert.equal(new Set(order.slice(8,16)).size,8);
 assert.equal(batches.some((h,i)=>i&&!h&&!batches[i-1]),false);
 assert.equal(batches.at(-1),true);
 const cold=cards.map(card=>({...card,cache:[]}));
 assert.equal(motion.planAudition(cold,{count:12,heroDue:true,shared:true,dirty:true}).hero,true);
 assert.equal(motion.planAudition(cold,{count:12,heroDue:false,shared:false}).tiles.length,2);
 assert.deepEqual(motion.planAudition(cards,{count:2,heroDue:false,shared:false}).tiles,[]);
});

test('an overloaded audition yields a paint after updating cached cards without blocking urgent hero work',()=>{
 const a={id:'wave',cache:[{slot:0},{slot:6}]};
 const next={count:12,heroDue:true,shared:false,cardDue:true};
 assert.deepEqual(motion.planAudition([a],{...next,yieldAfterCard:true}),{hero:false,tiles:[]});
 assert.deepEqual(motion.planAudition([a],{...next,yieldAfterCard:true,dirty:true}),{hero:true,tiles:[a]});
 assert.deepEqual(motion.planAudition([a],next),{hero:true,tiles:[a]});
});

test('paused seek reserves the current batch for one refined hero before any card work',()=>{
 const cards=Array.from({length:8},(_,id)=>({id,cache:[{slot:0},{slot:6}]}));
 const options={count:12,heroDue:true,shared:true,dirty:true,yieldAfterCard:true,pausedSeek:true};
 assert.deepEqual(motion.planAudition(cards,options),{hero:true,tiles:[],paintCards:false,still:true});
 assert.deepEqual(motion.planAudition(cards,{...options,heroDue:false}),{hero:false,tiles:[],paintCards:false,still:true});
});
