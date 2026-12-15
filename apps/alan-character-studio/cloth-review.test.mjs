import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,readReview,writeReview,rangeOf} from './cloth-review.mjs'
import {normalizeState} from '../../packages/alan-character-core/index.mjs'
import {RELEASE} from '../../packages/alan-character-assets/index.mjs'

test('review settings round-trip preserves keyed source and binds the exact private model',()=>{
 const source=normalizeState({quality:'low',time:1.2,duration:2,position:[1,0,0],expression:'wink'})
 const p=settings('?model=medium&frame=95&take=draft&mode=b&physics=high')
 p.fabric.shorts.friction=.51
 const doc=writeReview(p,source), loaded=readReview(JSON.parse(JSON.stringify(doc)))
 assert.equal(loaded.settings.mode,'b')
 assert.equal(loaded.settings.fabric.shorts.friction,.51)
 assert.equal(loaded.settings.frame,48)
 assert.deepEqual(loaded.source,source)
 assert.equal(doc.modelSha256,RELEASE.medium)
 assert.equal(doc.sourceSha256,RELEASE.low)
 for(const change of [{modelSha256:RELEASE.low},{format:'wrong'},{sourceSha256:'bad'},{source:null},
    {settings:{...p,fabric:{shirt:{url:'oops'},shorts:{}}}},{settings:{...p,mode:'x'}},{settings:{...p,physics:'x'}},
    {settings:{...p,frame:-1}},{settings:{...p,fabric:{shirt:{density:Infinity},shorts:{}}}}]){
  assert.throws(()=>readReview({...doc,...change}))
 }
})

test('sample and query switches have safe versioned defaults; frame windows stay within samples',()=>{
 const p=settings('?mode=off&frame=Infinity&model=__proto__&view=%22&take=unknown')
 assert.equal(p.mode,'c')
 assert.equal(p.take,'press')
 assert.equal(p.model,'medium')
 assert.deepEqual(rangeOf(p),[0,95])
 const doc=writeReview(p,null)
 assert.deepEqual(readReview(doc).settings,p)
 assert.throws(()=>readReview({...doc,settings:{...p,rate:0}}))
 assert.throws(()=>readReview({...doc,settings:{...p,range:[43,42]}}))
})
