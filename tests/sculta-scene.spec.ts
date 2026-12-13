import {compileScultaRequest} from '../src/sculta-model.mjs';
import {test,expect,type Page} from '@playwright/test';

const setup=async(page:Page)=>{
 await page.goto('/');
 await expect(page.locator('#screen')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>typeof (window as any).alanScultaScene?.insert)).toBe('function');
};
const scene=async(page:Page)=>JSON.parse(await page.locator('#irEditor').inputValue());
const seek=async(page:Page,time:number)=>{
 await page.locator('#seek').fill(String(time));await page.locator('#seek').dispatchEvent('input');
};
const stats=async(page:Page)=>JSON.parse((await page.locator('#screen').getAttribute('data-render-stats'))??'{}');

test('Sculta GLB preview, teaching cut, independent material and split survive history and reload',async({page},testInfo)=>{
 test.setTimeout(100000);
 await setup(page);
 await page.locator('#addSubtitle').click();
 const original=await page.evaluate(()=>(window as any).alanEditor.describe());
 const shots=await page.evaluate(async()=>{
  const api=(window as any).alanScultaScene;
  const bundle=await (await fetch('/sculta-examples/mosfet.json')).json();
  const rendered=[];
  for(const options of [{time:0},{time:4},{time:9},{time:9,hidden:['body'],highlight:'die'}]){
   const canvas=await api.preview(bundle,{mode:'demo',...options});
   if(canvas.isConnected)throw Error('preview replaced the monitor');
   rendered.push(canvas.toDataURL());
  }
  return new Set(rendered).size;
 });
 expect(shots).toBe(4);
 expect(await page.evaluate(()=>(window as any).alanEditor.describe())).toEqual(original);
 const inserted=await page.evaluate(async()=>(window as any).alanScultaScene.insert(
  await (await fetch('/sculta-examples/mosfet.json')).json(),{mode:'demo'}));
 expect(inserted.objectIds).toEqual(['body','tab','die','gate','drain','source']);
 expect(inserted.duration).toBe(12);expect(inserted.start).toBe(original.duration);
 const screen=page.locator('#screen');
 await expect(screen).toHaveAttribute('data-scene-clip',inserted.clipId,{timeout:30000});
 const ir=await scene(page);
 expect(ir.cad.dimensionsMm.map(Math.round)).toEqual([10,28,4]);
 expect(ir.cad.sculta).toMatchObject({template:'mosfet',mode:'demo',engine:'sculta-3d@0.4.6'});
 expect(ir.cad.sculta.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
 expect(ir.cad.sculta.assetSha256).toMatch(/^[a-f0-9]{64}$/);
 expect(ir.objects.every((o:any)=>o.geometry.indices.length>0&&o.shape==='mesh')).toBe(true);
 expect(ir.cad.assembly.flatMap((n:any)=>n.parts)).toEqual(inserted.objectIds);
 const part=(id:string)=>ir.objects.find((o:any)=>o.id===id);
 expect((part('source').position[0]-part('gate').position[0])*ir.cad.mmPerUnit).toBeCloseTo(5.08,3);
 expect(ir.tracks.filter((t:any)=>t.property==='position'&&t.object!=='@camera')).toHaveLength(6);
 await page.locator('#undo').click();
 expect((await page.evaluate(()=>(window as any).alanEditor.describe())).clips).toEqual(original.clips);
 await page.locator('#redo').click();
 const shot=page.locator('#lanes .clip.type-scene');await shot.click();
 await seek(page,inserted.start+4);
 await expect.poll(async()=>(await stats(page)).sectionDiagnostic,{timeout:30000}).toBe('mesh cap');
 await expect.poll(async()=>(await stats(page)).sectionValue).toBeCloseTo(.54,3);
 await screen.screenshot({path:testInfo.outputPath('native-section.png')});
 await seek(page,inserted.start+9);
 await expect.poll(async()=>(await stats(page)).sectionValue).toBe(0);
 await screen.screenshot({path:testInfo.outputPath('native-explosion.png')});
 await page.locator('#objectSelect').selectOption('die');
 await page.locator('[data-object-prop="opacity"]').fill('0.65');
 await page.locator('[data-object-prop="opacity"]').press('Tab');
 const edited=await scene(page);
 expect(edited.objects.find((o:any)=>o.id==='die').opacity).toBe(.65);
 expect(edited.objects.filter((o:any)=>o.id!=='die')).toEqual(ir.objects.filter((o:any)=>o.id!=='die'));
 await seek(page,inserted.start+3);await page.locator('#split').click();
 await expect(shot).toHaveCount(2);
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('工程已保存到本机');
 await page.reload();await expect(shot).toHaveCount(2);
 await shot.last().click();expect((await scene(page)).cad.sculta).toEqual(ir.cad.sculta);
 await seek(page,inserted.start+4);
 await expect.poll(async()=>(await stats(page)).sectionValue,{timeout:30000}).toBeCloseTo(.54,3);
});

test('Sculta malformed, mismatched, cancelled, stale and locked insertions do not replace active work',async({page})=>{
 test.setTimeout(60000);
 await setup(page);
 const result=await page.evaluate(async otherHole=>{
  const api=(window as any).alanScultaScene,editor=(window as any).alanEditor;
  const example=async(name:string)=>(await fetch('/sculta-examples/'+name+'.json')).json();
  const b=await example('mosfet'),long=await example('mosfet-long'),before=editor.describe();
  const invoke=async(data:any,opts:any={})=>{
   try{await api.insert(data,opts);return 'accepted'}catch(e){return (e as Error).message}
  };
  const tampered=structuredClone(b);tampered.files.glb.sha256='0'.repeat(64);
  const mismatched={...b,files:long.files};
  const controller=new AbortController();controller.abort();
  const hash=await invoke(tampered),dimensions=await invoke(mismatched);
  const model=await invoke({...b,source:b.source+'\n'}),cancelled=await invoke(b,{signal:controller.signal});
  const hole=await invoke({...b,...otherHole});
  const unmodified=editor.describe();
  const pending=invoke(b);document.getElementById('addText')!.click();
  const stale=await pending;
  return {before,hash,model,dimensions,cancelled,unmodified,stale,hole};
 },compileScultaRequest({template:'mosfet',parameters:{holeDiameter:3.8}}));
 expect(result.hole).toContain('孔径');
 expect(result.hash).toContain('校验失败');expect(result.dimensions).toContain('尺寸');
 expect(result.model).toContain('来源');expect(result.cancelled).not.toBe('accepted');
 expect(result.unmodified).toEqual(result.before);expect(result.stale).toContain('工程已变化');
 await page.locator('[data-track="1"]').getByRole('button',{name:'锁定',exact:true}).click();
 const locked=await page.evaluate(async()=>{
  try{await (window as any).alanScultaScene.insert(await (await fetch('/sculta-examples/mosfet.json')).json());return 'accepted'}
  catch(e){return (e as Error).message}
 });
 expect(locked).toContain('解锁');
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
 await expect(page.locator('#lanes .clip.type-scene')).toHaveCount(0);
});

test('Sculta single-piece flange uses Y-up millimetre conversion and a native cutting plane',async({page})=>{
 test.setTimeout(60000);
 await setup(page);
 const result=await page.evaluate(async()=>{
  const api=(window as any).alanScultaScene,b=await (await fetch('/sculta-examples/flange.json')).json();
  try{await api.insert(b,{mode:'exploded'});return null}catch(e){if(!(e as Error).message.includes('单件'))throw e}
  return api.insert(b,{mode:'section'});
 });
 expect(result).toMatchObject({start:0,duration:8,objectIds:['plate']});
 const ir=await scene(page);expect(ir.cad.dimensionsMm.map(Math.round)).toEqual([40,4,20]);
 expect(ir.cad.sculta.parameters).toMatchObject({width:40,height:20,thickness:4});
 await seek(page,4);await expect.poll(async()=>(await stats(page)).sectionDiagnostic,{timeout:30000}).toBe('mesh cap');
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
});
