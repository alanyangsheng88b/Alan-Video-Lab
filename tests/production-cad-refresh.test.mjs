import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectCatalogRefresh} from '../src/cad-catalog-refresh.mjs';

test('restores catalog before first open and does not rely on a deferred native toggle',async()=>{
 const details=new EventTarget(),summary=new EventTarget(),events=new EventTarget(),state=[];
 details.open=false;
 const close=connectCatalogRefresh({details,summary,events,render:()=>state.push('read')});
 await Promise.resolve();
 assert.equal(state.length,1);
 summary.dispatchEvent(new Event('click'));
 summary.dispatchEvent(new Event('click'));
 await Promise.resolve();
 assert.equal(state.length,2);
 details.open=true;details.dispatchEvent(new Event('toggle'));
 events.dispatchEvent(new Event('cad-catalog-changed'));
 await Promise.resolve();
 assert.equal(state.length,3);
 close();events.dispatchEvent(new Event('cad-catalog-changed'));
 await Promise.resolve();
 assert.equal(state.length,3);
});
