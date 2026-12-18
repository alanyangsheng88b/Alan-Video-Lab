import test from 'node:test';
import assert from 'node:assert/strict';
import { mosfetParts } from '../src/sculta-mosfet.mjs';

const defaults = {
  bodyWidth:10, bodyHeight:9, bodyDepth:4, leadLength:13, leadPitch:2.54, holeDiameter:3.2
};
const ids = ['body','tab','die','gate','drain','source'];
const limits = [[8,14],[7,13],[2.5,6],[6,21],[2,3.2],[2,4]];
const near = (v,expected) => assert.ok(Math.abs(v-expected)<1e-6, v+' != '+expected);
const extent = (shape,axis,sign) => shape.center[axis] + sign*shape.size[axis]/2;

test('teaching TO-220: six named bodies, joint envelope and cavity throughout the allowed range', () => {
  for(let mask=0; mask<65; mask++){
    const p = mask===64 ? defaults : Object.fromEntries(Object.keys(defaults).map((k,i)=>[k,limits[i][(mask>>i)&1]]));
    const parts = mosfetParts(Object.freeze(p));
    assert.deepEqual(parts.map(q=>q.id),ids);
    assert.deepEqual(parts,mosfetParts({...p}));
    assert.ok(parts.every(q=>q.visible && q.name && /^#[0-9A-Fa-f]{6}$/.test(q.color)));
    const [[body,slot,pocket],[tab,bore],[die],...pins] = parts.map(q=>q.primitives);
    assert.deepEqual(body.size,[p.bodyWidth,p.bodyHeight,p.bodyDepth]);
    assert.deepEqual([slot.op,pocket.op,bore.op],['cut','cut','cut']);
    assert.equal(bore.shape,'cylinder');
    assert.equal(bore.axis,'z');
    near(bore.diameter,p.holeDiameter);
    assert.ok(bore.height>tab.size[2]);
    assert.ok(bore.center[1]-p.holeDiameter/2>p.bodyHeight/2);
    assert.ok(bore.center[1]+p.holeDiameter/2<extent(tab,1,1));
    near(extent(tab,2,-1),-p.bodyDepth/2);
    near(extent(tab,2,1),extent(die,2,-1));
    near(extent(slot,2,1),extent(tab,2,1));
    near(extent(pocket,2,1),extent(die,2,1));
    assert.ok(extent(die,2,1)<p.bodyDepth/2);
    for (const [i,[lead]] of pins.entries()) {
      near(lead.center[0], (i-1)*p.leadPitch);
      near(extent(lead,1,1), -p.bodyHeight/2);
      near(extent(lead,1,-1), -p.bodyHeight/2-p.leadLength);
      assert.ok(Math.abs(lead.center[0])+lead.size[0]/2<p.bodyWidth/2);
    }
  }
});

test('teaching TO-220: regenerate only dimensionally affected solids and keep IDs', () => {
  const base = mosfetParts(defaults);
  for (const [change,affected] of [
    [{leadLength:19},['gate','drain','source']],
    [{leadPitch:3},['gate','source']],
    [{holeDiameter:3.8},['tab']]
  ]) {
    const updated = mosfetParts({...defaults,...change});
    assert.deepEqual(updated.map(q=>q.id),ids);
    assert.deepEqual(updated.filter((q,i)=>JSON.stringify(q)!==JSON.stringify(base[i])).map(q=>q.id),affected);
  }
});
