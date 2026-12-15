// The shell keeps the actor for drawing and the existing project undo stack.
// This adapter gives legacy edits, hand drags and imported proposals a single
// versioned document. A preview never becomes a saveable project by scrubbing.
import {createCommandEngine,normalizeScene,normalizeLocks} from '../../packages/alan-character-command/index.mjs'

export function openSession(state,metadata={}){
 if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))throw Error('协作记录不可用。')
 const {version=0,scene={},locks={},log=[]}=metadata
 if(!Number.isSafeInteger(version)||version<0||!Array.isArray(log))throw Error('协作版本或操作记录无效。')
 const engine=createCommandEngine(state,{version,scene,locks,log})
 let doc=engine.snapshot(),review=null
 const update=()=>{doc=engine.snapshot();return doc}
 const idle=()=>{if(review)throw Error('请先接受或拒绝当前建议。')}
 return {
  get document(){return doc},
  get review(){return review},
  get scene(){return review?.mode==='after'?review.proposal.scene:doc.scene},
  metadata(){return {version:doc.version,scene:doc.scene,locks:doc.locks,log:doc.log}},
  sync(state,summary='手动编辑'){
   idle()
   engine.sync(state,{scene:doc.scene,source:'human',summary})
   return update()
  },
  restore(state,metadata={},summary='恢复工程'){
   idle()
   const scene=normalizeScene(metadata.scene??{},state.duration)
   const locks=normalizeLocks(metadata.locks??{})
   engine.sync(state,{scene,locks,source:'human',summary})
   return update()
  },
  setLocks(locks){
   idle();engine.setLocks(locks);return update()
  },
  human(commands,summary){
   idle()
   const proposal=engine.preview(commands,{source:'human',summary})
   engine.commit(proposal);return update()
  },
  check(commands,options={}){
   idle()
   return engine.preview(commands,{...options,source:'ai'})
  },
  begin(plan,context,before){
   const proposal=this.check(plan.commands,{scope:context.scope,expectedVersion:context.version,
    expectedHash:context.hash,summary:plan.summary})
   review={proposal,plan,mode:'after',before}
   return review
  },
  settle(accept){
   if(!review)throw Error('当前没有待审阅的建议。')
   const {proposal}=review
   if(accept)engine.commit(proposal)
   else engine.reject(proposal)
   review=null
   return update()
  }
 }
}
