import test from 'node:test';
import assert from 'node:assert/strict';
import {scultaExampleCards,filterScultaExampleCards,firstFreeSceneStart} from '../src/sculta-example-shelf.mjs';
import {catalog} from '../src/sculta-model.mjs';
test('native shelf discovers exactly existing registered examples, supports case-folded tokens and categories',()=>{
 const cards=scultaExampleCards();
 assert.deepEqual(cards.map(x=>x.id),Object.keys(catalog));
 assert.equal(filterScultaExampleCards(cards,'SMD resistor','无源器件').map(c=>c.id).join(','),'resistor');
 assert.deepEqual(filterScultaExampleCards(cards,'电阻','功率器件'),[]);
 assert.deepEqual(filterScultaExampleCards(cards,'does-not-exist'),[]);
 assert.equal(cards.find(x=>x.id==='mosfet').path,'/sculta-examples/mosfet.json');
});
test('first frame-aligned free interval at or after playhead protects every existing scene span',()=>{
 const c=(start,duration,track=1)=>({start,duration,track});
 const clips=[c(0,10),c(12,7),c(20,6),c(0,300,5)];
 assert.equal(firstFreeSceneStart(clips,3,2,30),10);
 assert.equal(firstFreeSceneStart(clips,3,3,30),26);
 assert.equal(firstFreeSceneStart(clips,10.02,1,30),301/30);
 assert.equal(firstFreeSceneStart(clips,27,12,30),27);
 assert.throws(()=>firstFreeSceneStart([c(0,3595)],1,10,30),/上限/);
});
