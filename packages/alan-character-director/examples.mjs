// Non-bundled evidence. Contains only generated command data, not GLB bytes,
// credentials, real user projects or network requests. From this directory:
//   node examples.mjs             compare committed fixtures & revalidate
//   node examples.mjs --write     regenerate just the four fixtures
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {authoredProposal,parseProposal} from './index.mjs';
import {createCommandEngine} from '../alan-character-command/index.mjs';
import {createState,sampleState} from '../alan-character-core/index.mjs';
import {createTimeline} from '../alan-character-timeline/index.mjs';

const root=new URL('./examples/',import.meta.url);
const write=process.argv.includes('--write');
if(write)await mkdir(root,{recursive:true});
const fresh=()=>createCommandEngine(createState({timeline:createTimeline()}));

const chain=fresh();
for(const id of ['A','B','C','D']){
  const engine=id==='A'||id==='C'?chain:fresh();
  if(id==='C'){
    const time=113/30;
    const prior=sampleState(engine.snapshot().state,time).targets.RightHand;
    const position=prior.map((n,i)=>n+[.012,-.011,0][i]);
    engine.execute([{op:'motion.seek',time},{op:'pose.target',target:'RightHand',position}],{source:'human'});
    engine.setLocks({bones:['RightHand']});
  }
  const ctx=engine.snapshot();
  const {commands,summary,steps,previewTime}=authoredProposal(id,ctx);
  const file=new URL(id+'.json',root);
  const payload={baseVersion:ctx.version,summary,steps,previewTime,commands};
  const body=JSON.stringify(payload,null,2)+'\n';
  if(write)await writeFile(file,body);
  const actual=await readFile(file,'utf8');
  assert.equal(actual,body,id+': command fixture changed');
  const loaded=parseProposal(actual,ctx);
  const review=engine.preview(loaded.commands,{expectedVersion:ctx.version,expectedHash:ctx.hash,source:'ai'});
  assert.equal(engine.snapshot().hash,ctx.hash);
  const after=engine.commit(review);
  if(id==='C'){
    const before=sampleState(ctx.state,previewTime),frame=sampleState(after.state,previewTime);
    assert.deepEqual(frame.targets.RightHand,before.targets.RightHand);
    assert.notDeepEqual(frame.targets.LeftHand,before.targets.LeftHand);
  }
  console.log(id,ctx.version+' → '+after.version,commands.length+' commands',after.hash);
}
