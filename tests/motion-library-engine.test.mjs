import test from 'node:test';
import assert from 'node:assert/strict';
import { drawMotion, motionTemplate, motionLayer, sampleMotionLayer, motionAudio, validateMotion, rcPoint } from '../src/alan-motion.mjs';

test('8 Toolkit compositions are independent editable SceneIR data, not video assets', () => {
  for (const kind of ['type','ui','science','cinema']) {
    for (const orientation of ['portrait','landscape']) {
      const m=motionTemplate(kind,orientation);
      assert.equal(m.orientation,orientation);
      assert.deepEqual(validateMotion(JSON.parse(JSON.stringify(m)),6),m);
      assert.equal(m.layers[0].kind,kind);
      assert.doesNotMatch(JSON.stringify(m),/https?:|\.mp4/i);
      m.layers[0].title='重开';
      m.layers[0].audioCues[0]=0;
      const original=motionTemplate(kind,orientation);
      assert.notEqual(original.layers[0].title,'重开');
      assert.ok(original.layers[0].audioCues[0]>0);
    }
  }
});
test('closed data grammar rejects invalid rendering and resource requests', () => {
  for (const patch of [{url:'https://example.com'},{time:NaN},{intensity:1e6},{scale:0},{opacity:NaN},{font:'url(font)'},{end:7},{hidden:'false'},{parent:'missing'},{color:'red'},{kind:'constructor'},{path:[[0,0],[0,9]]},{keys:[{time:2,x:.1},{time:1,x:.5}]},{keys:[{time:0,y:1,ease:'bezier',bezier:[1,0,.1,0]}]},{resistance:0}]) {
    const m=motionTemplate('science'); Object.assign(m.layers[0],patch);
    assert.throws(()=>validateMotion(m,6));
  }
  const m=motionTemplate('blank'); m.layers.push(motionLayer('group','a'),motionLayer('group','b'));
  m.layers[0].parent='b'; m.layers[1].parent='a'; assert.throws(()=>validateMotion(m,6));
});
test('absolute-time curves preserve sparse properties, rectangular hold and editable paths', () => {
  const l=motionLayer('text','title');
  l.keys=[{time:1,x:0,opacity:1,ease:'hold'}, {time:2,x:1,ease:'bezier',bezier:[0,0,1,1]}, {time:4,x:0,opacity:0}];
  assert.equal(sampleMotionLayer(l,1.5).x,0);
  assert.equal(sampleMotionLayer(l,2).x,1);
  assert.equal(sampleMotionLayer(l,3).opacity,1);
  assert.ok(Math.abs(sampleMotionLayer(l,3).x-.5)<.00001);
  l.keys=[]; l.path=[[0,0],[.1,.3],[.55,-.3]];
  assert.equal(sampleMotionLayer(l,3).y,.3);
  assert.equal(sampleMotionLayer(l,6).x,.55);
});
test('RC step uses measured units and one time constant corresponds to 63.2 %', () => {
  const l=motionLayer('science','rc');
  assert.equal(rcPoint(l,0).volts,0);
  assert.equal(rcPoint(l,1).tauMs,1);
  assert.ok(Math.abs(rcPoint(l,1).volts/5-.632121)<.00001);
  l.resistance=2000; assert.ok(rcPoint(l,1).volts<2);
});
test('silent custom layers; soundtrack determinism, start and parent visibility', () => {
  const m=motionTemplate('blank'); m.layers.push(motionLayer('text','title'));
  assert(!motionAudio(m,6).some(Boolean));
  const f=motionTemplate('ui'); f.layers[0].start=1;
  const a=motionAudio(f,6);
  assert.equal(a.length,288000);
  assert.ok(a.every((s,i)=>Number.isFinite(s) && Math.abs(s)<=1 && (i>=48000 || !s)));
  assert.ok(a.some(Boolean)); assert.deepEqual(a,motionAudio(f,6));
  f.layers.push({...motionLayer('group','g'),hidden:true});
  f.layers[0].parent='g';
  assert(!motionAudio(f,6).some(Boolean));
});
test('compositing is non-destructive and end times are exclusive', () => {
  const m=motionTemplate('blank'), layer=motionLayer('text','demo',4);
  m.layers.push(layer);
  const calls=[];
  const ctx=new Proxy({canvas:{width:640,height:360},globalAlpha:1}, {
    get:(t,k)=> t[k]??((...args)=>{calls.push([k,...args]); if(k==='measureText')return {width:10}; if(k==='createLinearGradient')return {addColorStop(){}}})
  });
  drawMotion(ctx,m,2);
  assert.ok(calls.some(([k])=>k==='fillText'));
  assert.ok(!calls.some(([k])=>k==='clearRect'));
  calls.length=0; drawMotion(ctx,m,4);
  assert.ok(!calls.some(([k])=>k==='fillText'));
});

test('kinetic text scrim is an explicit, validated opt-in with bounded paint order', () => {
  const plain=motionTemplate('text');
  assert.deepEqual(validateMotion(structuredClone(plain),6),plain);
  assert.equal('backdrop' in plain.layers[0],false);
  const scrim=structuredClone(plain);
  Object.assign(scrim.layers[0],{backdrop:'scrim',x:.26,y:-.39,scale:.39});
  assert.deepEqual(validateMotion(structuredClone(scrim),6),scrim);
  for(const wrong of ['solid','#fff',true,{},null]) {
    const other=structuredClone(plain); other.layers[0].backdrop=wrong;
    assert.throws(()=>validateMotion(other,6),/Scene IR motion/);
  }
  const other=motionTemplate('subtitle');
  other.layers[0].backdrop='scrim';
  assert.throws(()=>validateMotion(other,6),/Scene IR motion/);

  const paint=(m,t)=>{
    const calls=[];
    const ctx=new Proxy({canvas:{width:1600,height:900},globalAlpha:1}, {
      get:(o,k)=>o[k]??((...args)=>{
        calls.push([k,...args]);
        if(k==='measureText')return {width:String(args[0]).length*90};
        if(k==='createLinearGradient')return {addColorStop:(...stop)=>calls.push(['stop',...stop])};
      })
    });
    drawMotion(ctx,m,t);
    return calls;
  };
  assert.ok(!paint(plain,2).some(([k])=>k==='createLinearGradient'));
  const records=paint(scrim,2);
  const i=records.findIndex(([k])=>k==='createLinearGradient');
  assert.ok(i>=0&&i<records.findIndex(([k])=>k==='fillText'));
  assert.deepEqual(records.find(([k])=>k==='rect'),['rect',96,54,1408,792]);
  assert.ok(records.some(([k,p,color])=>k==='stop'&&p>0&&p<1&&color.endsWith('e5')));
  assert.ok(!paint(scrim,6).some(([k])=>k==='createLinearGradient'));
});
