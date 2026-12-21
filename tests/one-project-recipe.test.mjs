import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectExport,prepareEditableProject,PROJECT_SCHEMA} from '../src/project-document.mjs';
import {variantDeclaration} from '../src/electronics-variants.mjs';

const api=import('../src/project-recipe.mjs');
const hex=(c,n=64)=>c.repeat(n);
function source(){
 return {projectSchema:PROJECT_SCHEMA,ratio:'16:9',fps:30,muted:[],locked:[],
  clips:[
   {id:'sh',kind:'scene',scene:'generated',track:1,start:0,duration:2,offset:0,name:'原场景',
    ir:{version:2,title:'原场景',duration:2,background:'#081326',camera:{position:[1,2,3],target:[0,0,0],fov:45},
     objects:[{id:'part',name:'器件',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#aabbcc',opacity:1,metalness:.1,roughness:.3}],
     tracks:[{object:'part',property:'position',keys:[{time:0,value:[0,0,0]},{time:.25,value:[1,0,0]},{time:.26,value:[0,0,0]}]}],captions:[],signals:[],review:['仅用于验证时间轴与关键帧的合成场景，不表示真实器件。'],labels:[]}},
   {id:'cap',kind:'text',track:4,text:'原字幕',name:'字幕名不改',start:0,duration:2,offset:0},
   {id:'vox',kind:'audio',track:5,name:'合成旁白',asset:'wav',gain:.4,start:0,duration:1,offset:0},
   {id:'repeat',kind:'audio',track:6,name:'再用相同媒体',asset:'wav',gain:.2,start:1,duration:1,offset:0}],
  mediaRefs:[{key:'wav',type:'audio/wav',name:'synthetic.wav',bytes:44,sha256:hex('a')}]};
}
const settings={appCommit:hex('b',40),mode:'local',format:'mp4',width:1280,height:720,fps:30,firstFrame:0,frameCount:60,audio:true};
const row=(kind,id,version,sha256,bytes,deps=[])=>({kind,id,version,sha256,bytes,deps});
const caption={op:'subtitle.text',clipId:'cap',before:'原字幕',value:'换成新字幕'};
const gain={op:'audio.gain',clipId:'vox',before:.4,value:.45};
const observation={scope:'historical-frame',evidenceSha256:hex('c'),artifactSha256:hex('d'),projectSha256:hex('e'),appCommit:null,width:1280,height:720,fps:30,firstFrame:15,frameCount:1,bytes:5202};

test('one recipe JSON round-trips the real portable v2 schema, references repeat without having binary bytes',async()=>{
 const {createProjectRecipe,readProjectRecipe}=await api;
 const raw=source(),portable=await createProjectExport(raw,[],raw.mediaRefs);
 const recipe=createProjectRecipe({checkpoint:portable,render:settings,receipts:[observation]});
 const round=readProjectRecipe(JSON.parse(JSON.stringify(recipe)));
 assert.deepEqual(round.project,prepareEditableProject(portable,{}));
 assert.deepEqual(round.assetLocks,[row('media','media:wav','sha256-'+hex('a'),hex('a'),44)]);
 assert.deepEqual(round.receipts,[observation]);assert.deepEqual(round.render,settings);
 assert.equal(recipe.assets.length,0,'portable media pins must not be duplicated physically');
 assert.equal(recipe.commands.length,0);
 assert.deepEqual(recipe.checkpoint,portable);
 assert.equal(raw.clips[0].ir.tracks[0].keys.length,3);
});

test('only closed, valid whole-clip commands are replayed; no shot/keyframe coalescing',async()=>{
 const {createProjectRecipe,readProjectRecipe}=await api;
 const input=source(),recipe=createProjectRecipe({checkpoint:input,render:settings,commands:[caption,gain]});
 const out=readProjectRecipe(JSON.parse(JSON.stringify(recipe))).project;
 const exported=await createProjectExport(out,[],out.mediaRefs);
 assert.deepEqual(prepareEditableProject(exported,{}),out);
 assert.deepEqual(out.clips[0],prepareEditableProject(input,{}).clips[0]);
 assert.deepEqual(out.clips[3],input.clips[3]);
 assert.equal(out.clips[1].text,caption.value);assert.equal(out.clips[1].name,'字幕名不改');
 assert.equal(out.clips[2].gain,.45);assert.equal(input.clips[2].gain,.4);
 assert.deepEqual(recipe.commands,[caption,gain]);assert.equal(out.clips.length,4);
});

test('reject stale/locked/retyped/oversized history rather than executing it',async()=>{
 const {createProjectRecipe}=await api;
 const pack=(p,c)=>createProjectRecipe({checkpoint:p,render:settings,commands:c});
 assert.throws(()=>pack(source(),[{...gain,before:.2}]),/stale/);
 assert.throws(()=>pack({...source(),locked:[5]},[gain]),/blocked/);
 assert.throws(()=>pack({...source(),muted:[5]},[gain]),/blocked/);
 assert.throws(()=>pack(source(),[{...gain,op:'clip.add'}]),/command/);
 assert.throws(()=>pack(source(),[{...caption,value:'<script>'}]),/纯文本/);
 assert.throws(()=>pack(source(),[{...gain,frame:12}]),/command/);
 assert.throws(()=>pack(source(),Array(51).fill(gain)),/history/);
});

test('lock exact variant bytes and an explicit acyclic dependency, reject absence or substitute',async()=>{
 const {createProjectRecipe,readProjectRecipe}=await api;
 const raw=source(),id='electronics.resistor.thick-film.0603.rk73-example',version='0.1.0-review',variant='exterior';
 const model=variantDeclaration(id,version,variant).model;
 raw.clips[0].ir.objects[0].id='productAsset';
 raw.clips[0].ir.tracks[0].object='productAsset';
 raw.clips[0].ir.electronics={id,version,variant,sha256:model.sha256,anchor:'productAsset',motion:'still'};
 const catalog=row('catalog','cad-catalog','6',hex('c'),50);
 const asset=row('electronics',id+':'+variant,version,model.sha256,model.bytes,['cad-catalog@6']);
 const make=assets=>createProjectRecipe({checkpoint:raw,render:settings,assets});
 assert.throws(()=>make([catalog]),/missing locked/i);
 assert.throws(()=>make([asset]),/dependency/);
 assert.throws(()=>make([catalog,{...asset,bytes:999}]),/pin mismatch/);
 assert.throws(()=>make([catalog,{...asset,sha256:hex('d')}]),/pin mismatch/);
 assert.throws(()=>make([{...catalog,deps:[asset.id+'@'+version]},asset]),/cycle/);
 assert.throws(()=>make([{...catalog,url:'https://example.invalid/catalog'},asset]),/asset lock/);
 assert.equal(readProjectRecipe(make([catalog,asset])).assetLocks.length,3);
});

test('a portable project can remain editable when recipe locks or render inputs are insufficient',async()=>{
 const {createProjectRecipe,readProjectRecipe}=await api;
 const raw=source();raw.mediaRefs[0].sha256=null;
 assert.equal(prepareEditableProject(raw,{}).clips.length,4);
 assert.throws(()=>createProjectRecipe({checkpoint:raw,render:settings}),/unpinned media/);
 assert.throws(()=>createProjectRecipe({checkpoint:{...source(),assets:[]},render:settings}),/portable checkpoint/);
 assert.throws(()=>createProjectRecipe({checkpoint:source(),render:{...settings,frameCount:61}}),/render/);
 assert.throws(()=>createProjectRecipe({checkpoint:source(),render:settings,receipts:[{...observation,passed:true}]}),/receipt/);
 const recipe=createProjectRecipe({checkpoint:source(),render:settings});
 assert.throws(()=>readProjectRecipe({...recipe,schema:'unrecognized/1'}),/schema/);
});

async function environmentFixture(){
 const a=await api,p=source();
 const pins={projectSha256:hex('f'),runtime:{id:'synthetic-runtime',version:'1.2.3',sha256:hex('1')},
  engine:{id:'synthetic-cpu-engine',version:'4.5.6',sha256:hex('2')},
  fonts:[{role:'caption.zh',asset:'sans-zh@1'}],
  encoding:{id:'synthetic-h264-aac',version:'7.8.9',sha256:hex('3'),settingsSha256:hex('4')},
  randomness:{mode:'fixed',seed:37},
  ai:{mode:'frozen',outputs:['materialized-ai@9'],snapshotSha256:null,seed:null}};
 const assets=[row('font','sans-zh','1',hex('5'),500),row('other','materialized-ai','9',hex('6'),200)];
 const decoded=prepareEditableProject(p,{});
 const {createHash}=await import('node:crypto');
 pins.projectSha256=createHash('sha256').update(a.canonicalRecipeProject(decoded)).digest('hex');
 return {a,p,pins,assets};
}

test('legacy and partial render manifests remain readable but cannot claim R2 readiness',async()=>{
 const {a,p}=await environmentFixture();
 const old=a.createProjectRecipe({checkpoint:p,render:settings});
 const oldRead=a.readProjectRecipe(JSON.parse(JSON.stringify(old)));
 assert.deepEqual(oldRead.render,settings);
 assert.deepEqual(oldRead.reproduction.unverified,['projectSha256','runtime','engine','fonts','encoding','randomness','ai']);
 assert.equal(oldRead.reproduction.ready,false);
 const partial={projectSha256:null,runtime:null,engine:{id:'chromium',version:'158.0.8127.0',sha256:null},
  fonts:null,encoding:null,randomness:null,ai:null};
 const draft=a.createProjectRecipe({checkpoint:p,render:{...settings,environment:partial}});
 assert.equal(a.readProjectRecipe(draft).render.environment.engine.version,'158.0.8127.0');
 assert.equal((await a.checkProjectRecipeRenderInputs(draft)).status,'unverified');
 assert.deepEqual(a.readProjectRecipe(draft).project,oldRead.project);
});

test('declared complete environment is not readiness until exact input observations match',async()=>{
 const {a,p,pins,assets}=await environmentFixture();
 const recipe=a.createProjectRecipe({checkpoint:p,assets,render:{...settings,environment:pins}});
 const r=a.readProjectRecipe(recipe), sha=pins.projectSha256;
 assert.deepEqual(r.reproduction,{status:'declared',ready:false,unverified:[]});
 const witness={projectSha256:sha,render:r.render,assetLocks:r.assetLocks.map(({id,version,sha256,bytes})=>({id,version,sha256,bytes}))};
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe,{observed:witness})).status,'inputs-matched');
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe,{observed:witness})).ready,true);
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe)).ready,false);
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe,{observed:{...witness,projectSha256:hex('0')}})).ready,false);
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe,{observed:{...witness,assetLocks:witness.assetLocks.slice(1)}})).ready,false);
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe,{observed:{...witness,assetLocks:witness.assetLocks.map((x,i)=>i===0?{...x,bytes:x.bytes+1}:x)}})).ready,false);
 const changedRender=structuredClone(r.render);changedRender.environment.encoding.settingsSha256=hex('0');
 assert.equal((await a.checkProjectRecipeRenderInputs(recipe,{observed:{...witness,render:changedRender}})).ready,false);
 const stale=structuredClone(recipe);stale.checkpoint.clips[1].text='源内容被修改';
 assert.equal((await a.checkProjectRecipeRenderInputs(stale,{observed:witness})).status,'pin-mismatch');
});

test('invalid or unresolved font/AI/seed locks fail closed instead of using defaults',async()=>{
 const {a,p,pins,assets}=await environmentFixture();
 const make=(e,deps=assets)=>a.createProjectRecipe({checkpoint:p,assets:deps,render:{...settings,environment:e}});
 assert.throws(()=>make({...pins,fonts:[{role:'caption.zh',asset:'missing@1'}]}),/font lock/);
 assert.throws(()=>make({...pins,fonts:[{role:'caption.zh',asset:'materialized-ai@9'}]}),/font lock/);
 assert.throws(()=>make({...pins,fonts:[]}),/visible text/);
 assert.throws(()=>make({...pins,ai:{...pins.ai,outputs:['not-pinned@1']}}),/AI output lock/);
 assert.throws(()=>make({...pins,ai:{...pins.ai,outputs:[]}}),/frozen AI/);
 assert.throws(()=>make({...pins,ai:{...pins.ai,mode:'regenerate',seed:37}}),/AI scope/);
 assert.throws(()=>make({...pins,randomness:{mode:'fixed',seed:null}}),/randomness/);
 assert.throws(()=>make({...pins,runtime:{...pins.runtime,sha256:'not-sha'}}),/runtime/);
 const partial=make({...pins,encoding:{...pins.encoding,settingsSha256:null}});
 assert.deepEqual(a.readProjectRecipe(partial).reproduction.unverified,['encoding']);
});

test('AI seed remains optional for frozen outputs and is never used to regenerate; canonical snapshot ignores key order',async()=>{
 const {a,p,pins,assets}=await environmentFixture();
 const reorder=JSON.parse(a.canonicalRecipeProject(p));
 assert.equal(a.canonicalRecipeProject(reorder),a.canonicalRecipeProject(p));
 const frozen={mode:'frozen',outputs:[],snapshotSha256:pins.projectSha256,seed:null};
 const r=a.createProjectRecipe({checkpoint:p,assets:assets.slice(0,1),render:{...settings,environment:{...pins,ai:frozen}}});
 assert.equal(a.readProjectRecipe(r).render.environment.ai.seed,null);
 const inconsistent=structuredClone(r);inconsistent.render.environment.ai.snapshotSha256=hex('0');
 const obs=a.readProjectRecipe(inconsistent);
 const witness={projectSha256:pins.projectSha256,render:obs.render,assetLocks:obs.assetLocks.map(({id,version,sha256,bytes})=>({id,version,sha256,bytes}))};
 assert.equal((await a.checkProjectRecipeRenderInputs(inconsistent,{observed:witness})).status,'pin-mismatch');
});
