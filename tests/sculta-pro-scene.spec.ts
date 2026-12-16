import {createHash} from 'node:crypto';
import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {compileScultaRequest} from '../src/sculta-model.mjs';
import {exampleRecipe} from '../src/sculta-recipe.mjs';

async function setup(page:Page){
 await page.goto('/');
 await expect.poll(()=>page.evaluate(()=>typeof (window as any).alanEditor?.cadScene?.target)).toBe('function');
}
const scene=async(page:Page)=>JSON.parse(await page.locator('#irEditor').inputValue());
async function project(page:Page){
 const download=page.waitForEvent('download');
 await page.locator('#jsonOut').click();
 return JSON.parse(await readFile((await (await download).path())!,'utf8'));
}

test('CAD Pro: reviewed linked-lead remesh preserves camera, actor, marks, authored opacity and timing through native history',async({page})=>{
 test.setTimeout(100000);
 await setup(page);
 await page.locator('#addSubtitle').click();
 await page.locator('#naturalMotionDemo').click();
 const inserted=await page.evaluate(async()=>(window as any).alanEditor.cadScene.insert(
  await (await fetch('/sculta-examples/mosfet.json')).json()));
 await expect(page.locator('#screen')).toHaveAttribute('data-scene-clip',inserted.clipId,{timeout:30000});
 const clip=page.locator('[data-track="1"] .clip.type-scene');
 await page.locator('#objectSelect').selectOption('gate');
 const opacity=page.locator('[data-object-prop="opacity"]');
 await opacity.fill('0.6');await opacity.press('Tab');
 await page.locator('#reviewOpen').click();
 const surface=page.locator('#reviewSurface');
 await expect(surface).toHaveAttribute('data-ready','true',{timeout:15000});
 const b=(await surface.boundingBox())!;
 await page.mouse.move(b.x+.4*b.width,b.y+.55*b.height);
 await page.mouse.down();
 await page.mouse.move(b.x+.6*b.width,b.y+.84*b.height,{steps:3});
 await page.mouse.up();
 await page.locator('#markClip').selectOption(inserted.clipId);
 await page.locator('#markObject').selectOption('');
 await page.locator('#markWhole').click();
 await page.locator('#markRequest').fill('把三根引脚都改为 18 毫米');
 await page.locator('#markSave').click();
 await expect(page.locator('#markStatus')).toContainText('已记录');
 await page.locator('#markClose').click();
 const original=await project(page),before=await scene(page);
 expect(original.annotations[0]).toMatchObject({clipId:inserted.clipId,track:1,objectId:null});
 expect(original.clips.some((c:any)=>c.track===7&&c.ir.presenter)).toBe(true);
 const plan=await page.evaluate(async noteId=>{
  const api=(window as any).alanEditor.cadScene,target=api.target();
  const long=await (await fetch('/sculta-examples/mosfet-long.json')).json();
  const tryPropose=async(opts:any)=>{try{await api.propose(long,{...target,...opts});return 'accepted'}catch(e){return (e as Error).message}};
  const linked=await tryPropose({objectId:'gate'}),other=await tryPropose({noteId,objectId:'gate'});
  const rejected=await api.propose(long,{...target,noteId});api.reject(rejected.id);
  let consumed=false;try{api.accept(rejected.id)}catch{consumed=true}
  const pending=await api.propose(long,{...target,noteId});
  return {linked,other,consumed,pending};
 },original.annotations[0].id);
 expect(plan.linked).toContain('联动');
 expect(plan.other).toContain('批注');
 expect(plan.consumed).toBe(true);
 expect(plan.pending.objectIds).toEqual(['gate','drain','source']);
 expect(plan.pending.diff).toEqual(['引脚长度 13 → 18 mm']);
 expect(await scene(page)).toEqual(before);
 await page.evaluate(id=>(window as any).alanEditor.cadScene.accept(id),plan.pending.id);
 const updated=await project(page),after=await scene(page);
 const others=(p:any)=>p.clips.filter((c:any)=>c.id!==inserted.clipId);
 expect(others(updated)).toEqual(others(original));
 expect(updated.annotations).toEqual(original.annotations);
 expect(after.camera).toEqual(before.camera);expect(after.cinema).toEqual(before.cinema);
 expect(after.cad.mmPerUnit).toEqual(before.cad.mmPerUnit);
 expect(after.cad.sculta.parameters.leadLength).toBe(18);
 const unrelated=(x:any)=>x.objects.filter((o:any)=>!plan.pending.objectIds.includes(o.id));
 expect(unrelated(after)).toEqual(unrelated(before));
 const gate=(ir:any)=>ir.objects.find((o:any)=>o.id==='gate');
 expect(gate(after).opacity).toBe(.6);
 const y=gate(after).geometry.positions.filter((_:number,i:number)=>i%3===1);
 expect((Math.max(...y)-Math.min(...y))*after.cad.mmPerUnit).toBeCloseTo(18,3);
 for(const tr of before.tracks){
  const applied=after.tracks.find((t:any)=>t.object===tr.object);
  if(!plan.pending.objectIds.includes(tr.object)){expect(applied).toEqual(tr);continue}
  for(const [i,key] of tr.keys.entries()){
   const next=applied.keys[i];expect(next.time).toBe(key.time);
   expect((next.value[1]-key.value[1])*after.cad.mmPerUnit).toBeCloseTo(-2.5,3);
  }
 }
 await expect(clip).toHaveCount(1);
 await page.locator('#undo').click();expect(await project(page)).toEqual(original);
 await page.locator('#redo').click();expect(await project(page)).toEqual(updated);
 await clip.click();
 const id=await page.evaluate(async()=>{
  const api=(window as any).alanEditor.cadScene;
  return (await api.propose(await (await fetch('/sculta-examples/mosfet.json')).json(),api.target())).id;
 });
 await page.locator('[data-track="1"]').getByRole('button',{name:'锁定',exact:true}).click();
 // Exported projects now include lock/mute state. Compare the whole document
 // on both sides of the rejected edit, isolating the user's explicit lock.
 expect(updated.locked).toEqual([]);
 const locked=await project(page);
 expect(locked).toEqual({...updated,locked:[1]});
 const stale=await page.evaluate(id=>{
  const api=(window as any).alanEditor.cadScene;
  try{api.accept(id);return false}catch{return api.target()===null}
 },id);
 expect(stale).toBe(true);
 expect(await project(page)).toEqual(locked);
 await page.locator('[data-track="1"]').getByRole('button',{name:'✓锁定',exact:true}).click();
 expect(await project(page)).toEqual(updated);
 // A rejected proposal must stay consumed after unlocking the original target.
 const retry=await page.evaluate(id=>{
  const api=(window as any).alanEditor.cadScene;
  try{api.accept(id);return false}catch{return api.target()?.clipId}
 },id);
 expect(retry).toBe(inserted.clipId);
 expect(await project(page)).toEqual(updated);
});

test('CAD Pro: genuine recipe, product library, orbit preview isolation and changed profile with the same overall bounds',async({page},testInfo)=>{
 test.setTimeout(100000);
 await setup(page);
 const parameters=exampleRecipe();
 parameters.solids[1].features[0].sketch.points[1][0]+=1;
 const result=await page.evaluate(async bad=>{
  const api=(window as any).alanEditor.cadScene;
  const read=async(name:string)=>(await fetch('/sculta-examples/'+name+'.json')).json();
  const bundle=await read('recipe'),views=[];
  for(const flags of [{},{yaw:.6},{pitch:.4},{zoom:1.3},{}]){
   const canvas=await api.preview(bundle,{time:4,...flags});
   views.push(canvas.toDataURL());
  }
  const fail=async(b:any)=>{try{await api.insert(b);return 'accepted'}catch(e){return (e as Error).message}};
  const changed=await fail({...bundle,...bad});
  const before=(window as any).alanEditor.describe();
  const first=await api.insert(bundle),again=await api.insert(bundle);
  return {count:new Set(views).size,reset:views[0]===views.at(-1),changed,before,first,again};
 },compileScultaRequest({template:'recipe',parameters}));
 expect(result.count).toBe(4);expect(result.reset).toBe(true);
 expect(result.changed).toContain('表面');
 expect(result.before.clips).toEqual([]);
 expect(result.again.clipId).not.toBe(result.first.clipId);
 expect(result.first.objectIds).toEqual(['plate','bushing']);
 expect(result.again.objectIds).toEqual(result.first.objectIds);
 const ir=await scene(page);
 expect(ir.cad.dimensionsMm.map(Math.round)).toEqual([36,10,20]);
 expect(ir.cinema.section.object).toBe('plate');
 expect(ir.tracks.map((t:any)=>t.object)).toEqual(['plate','bushing','@camera']);
 const monitor=page.locator('#screen');
 const stats=async()=>JSON.parse(await monitor.getAttribute('data-render-stats')??'{}');
 await page.evaluate(()=>(window as any).alanEditor.seek(16*30));
 await expect.poll(async()=>(await stats()).sectionDiagnostic,{timeout:20000}).toBe('mesh cap');
 await monitor.screenshot({path:testInfo.outputPath('recipe-cut.png')});
 await page.evaluate(()=>(window as any).alanEditor.seek(21*30));
 await expect.poll(async()=>(await stats()).sectionValue,{timeout:20000}).toBe(0);
 await monitor.screenshot({path:testInfo.outputPath('recipe-exploded.png')});
 const library=await page.evaluate(async()=>{
  const api=(window as any).alanEditor.cadScene,sizes=[];
  for(const key of ['gan','igbt','diode','resistor','capacitor','inductor','ic','pcb','connector']){
   const b=await (await fetch('/sculta-examples/'+key+'.json')).json();
   const canvas=await api.preview(b,{mode:'exploded',time:5});
   sizes.push(canvas.toDataURL());
  }
  return new Set(sizes).size;
 });
 expect(library).toBe(9);
 await expect(page.locator('[data-track="1"] .clip.type-scene')).toHaveCount(2);
});

// Re-centering can hide a wrong absolute origin. Move all nodes by the same
// amount and regenerate the GLB hash; size, shape, relative offsets still match.
test('CAD Pro: metric world-space translation is checked before SceneIR recenters a model',async({page})=>{
 await setup(page);
 const input=JSON.parse(await readFile('public/sculta-examples/pcb.json','utf8'));
 const raw=Buffer.from(input.files.glb.base64,'base64'),end=20+raw.readUInt32LE(12);
 const gltf=JSON.parse(raw.subarray(20,end).toString());
 for(const n of gltf.nodes){
  const [x,y,z]=n.translation??[0,0,0];
  n.translation=[x+.1,y,z];
 }
 const json=Buffer.from(JSON.stringify(gltf)),size=Math.ceil(json.length/4)*4;
 const bytes=Buffer.concat([raw.subarray(0,20),json,Buffer.alloc(size-json.length,32),raw.subarray(end)]);
 bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(size,12);
 input.files.glb={...input.files.glb,bytes:bytes.length,base64:bytes.toString('base64'),
  sha256:createHash('sha256').update(bytes).digest('hex')};
 const error=await page.evaluate(async modified=>{
  try{await (window as any).alanEditor.cadScene.insert(modified);return null}
  catch(e){return (e as Error).message}
 },input);
 expect(error).toContain('位置');
 await expect(page.locator('#lanes .clip')).toHaveCount(0);
});
