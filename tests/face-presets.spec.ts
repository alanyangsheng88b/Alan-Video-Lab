import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {alanMouthDeltas} from '../src/facial-rig.mjs';

// The real bundled skinned mesh, extended in memory. Use the calibrated local
// mouth displacements, partition a smile by side, and deliberately include a
// zero-delta eyelid. This is a binding test, not a new production face asset.
function localShapeFixture(){
 const b=readFileSync(new URL('../public/models/Alan_preview_1024.glb',import.meta.url));
 const n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n).toString());
 const mesh=g.meshes.find((m:any)=>m.primitives.some((p:any)=>g.accessors[p.attributes.POSITION].count===9796));
 const primitive=mesh.primitives[0],a=g.accessors[primitive.attributes.POSITION],v=g.bufferViews[a.bufferView];
 const xyz=new Float32Array(a.count*3),start=28+n+(v.byteOffset??0)+(a.byteOffset??0);
 for(let i=0;i<a.count;i++)for(let j=0;j<3;j++)xyz[i*3+j]=b.readFloatLE(start+i*(v.byteStride??12)+j*4);
 const {names,deltas}=alanMouthDeltas(xyz)!;
 const delta=(name:string)=>deltas[names.indexOf(name)] as Float32Array;
 const side=(sign:number)=>delta('mouthSmile').map((d,i)=>xyz[i-i%3]*sign>0?d:0);
 const shapes={jawOpen:delta('viseme_aa'),mouthSmileLeft:side(1),mouthSmileRight:side(-1),
  mouthPucker:delta('viseme_ou'),eyeBlinkLeft:new Float32Array(xyz.length)};
 const parts=[b.subarray(28+n)];
 let offset=parts[0].length;
 mesh.extras={...mesh.extras,targetNames:Object.keys(shapes)};
 mesh.weights=Object.values(shapes).map(()=>0);
 primitive.targets=Object.entries(shapes).map(([name,data])=>{
  expect(data.some(x=>x!==0)).toBe(name!=='eyeBlinkLeft');
  const bufferView=g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.byteLength})-1;
  const min=[0,0,0],max=[0,0,0];
  data.forEach((x,i)=>{min[i%3]=Math.min(min[i%3],x);max[i%3]=Math.max(max[i%3],x)});
  parts.push(Buffer.from(data.buffer));offset+=data.byteLength;
  return {POSITION:g.accessors.push({bufferView,componentType:5126,count:a.count,type:'VEC3',min,max})-1};
 });
 g.buffers[0].byteLength=offset;
 const json=Buffer.from(JSON.stringify(g)),length=Math.ceil(json.length/4)*4;
 const header=Buffer.alloc(28+length,32);b.copy(header,0,0,20);json.copy(header,20);
 header.writeUInt32LE(header.length+offset,8);header.writeUInt32LE(length,12);
 header.writeUInt32LE(offset,20+length);header.writeUInt32LE(0x004e4942,24+length);
 return Buffer.concat([header,...parts]);
}

const face=async(page:Page)=>JSON.parse(await page.locator('#irEditor').inputValue()).presenter.face;
async function enter(page:Page){
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30_000});
 await page.locator('#faceStudioJump').click();
 await page.locator('#faceSelectActor').click();
 await expect(page.locator('#faceSmile')).toBeEnabled({timeout:12000});
 await expect(page.locator('#faceLiveThumb')).toHaveAttribute('data-actor','visible');
}

test('face palette keys real smile strength with live crop, undo and unsupported wink',async({page},testInfo)=>{
 test.setTimeout(60_000);
 await page.setViewportSize({width:390,height:844});await enter(page);
 const group=page.getByRole('group',{name:'表情预设',exact:true});
 const wink=group.getByRole('button',{name:'眨眼',exact:true});
 await expect(wink).toBeDisabled();await expect(wink).toContainText('缺');
 await expect(page.locator('#faceBlinkLeft')).toBeDisabled();
 await expect(page.locator('#faceBlinkRight')).toBeDisabled();
 await expect(page.locator('#facePresetStrength')).toBeEnabled();
 await page.locator('#facePresetStrength').fill('0.5');
 await group.getByRole('button',{name:'微笑',exact:true}).click();
 await expect.poll(async()=> (await face(page)).expressionKeys?.[0]?.value[0]).toBeCloseTo(.275);
 await expect(page.locator('#faceLiveThumb')).toBeInViewport();
 // A stale pre-edit frame can leave only the back of the actor's cap at the
 // left edge. Check the centroid of actual lit skin in this bundled fixture.
 const center=()=>page.locator('#faceLiveThumb').evaluate((canvas:HTMLCanvasElement)=>{
  const {width,height}=canvas,px=canvas.getContext('2d')!.getImageData(0,0,width,height).data;
  let count=0,horizontal=0;
  for(let i=0;i<px.length;i+=4)if(px[i]>150&&px[i+1]>100&&px[i]>px[i+2]+15){
   count++;horizontal+=(i/4)%width;
  }
  return count>100?horizontal/(count*width):-1;
 });
 await expect.poll(center).toBeGreaterThan(.26);expect(await center()).toBeLessThan(.74);
 await page.screenshot({path:testInfo.outputPath('actor-expression-phone.png')});
 await page.setViewportSize({width:320,height:720});
 const pronunciation=page.locator('[data-face-channel="viseme_aa"]');
 await pronunciation.focus();
 await expect(pronunciation).toBeInViewport({ratio:.9});
 await expect(page.locator('#faceLiveThumb')).toBeInViewport({ratio:.9});
 expect(await page.locator('#faceStudio').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await page.getByRole('button',{name:'工程菜单'}).click();const actor=await page.locator('#lanes .clip[aria-pressed=true]').getAttribute('data-clip-id');
 await page.locator('#undo').click();
 await expect(page.locator('#faceSelectActor')).toBeHidden();
 await expect(page.locator('#lanes .clip[aria-pressed=true]')).toHaveAttribute('data-clip-id',actor!);
 await expect.poll(async()=> (await face(page)).expressionKeys?.length??0).toBe(0);
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
});

test('independent face controls use moving local GLB channels, shared keys and import priority',async({page},testInfo)=>{
 test.setTimeout(90_000);await enter(page);
 await page.locator('#faceAssets').click();
 await page.locator('#facialGlb').setInputFiles({name:'moving-controls.glb',mimeType:'model/gltf-binary',buffer:localShapeFixture()});
 await expect(page.locator('#notice')).toContainText('模型已在当前会话载入',{timeout:15000});
 await page.locator('#faceExpressions').click();
 const jaw=page.locator('[data-face-channel="jawOpen"]');
 await expect(jaw).toBeEnabled({timeout:15000});
 await expect(page.locator('[data-face-channel="mouthSmileLeft"]')).toBeEnabled();
 await expect(page.locator('[data-face-channel="mouthSmileRight"]')).toBeEnabled();
 await expect(page.locator('#faceBlinkLeft')).toBeDisabled();
 await expect(page.locator('[data-face-preset=wink]')).toBeDisabled();
 await jaw.fill('0.63');await expect.poll(async()=>(await face(page)).controls?.jawOpen?.[0]?.value).toBeCloseTo(.63);
 await expect(jaw).toHaveAttribute('aria-valuetext',/实际 63%/);
 await page.locator('#seek').fill('1');await page.locator('#seek').dispatchEvent('input');
 await page.locator('#faceKeyAdd').click();
 await expect(page.locator('#faceKeyCount')).toContainText('2 个表情帧');
 await page.locator('#faceKeyPrev').click();await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeLessThan(.1);
 await page.locator('#faceKeyNext').click();await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeCloseTo(1);
 await page.locator('#faceKeyRemove').click();await expect.poll(async()=>(await face(page)).controls.jawOpen.length).toBe(1);
 const actor=await page.locator('#lanes .clip[aria-pressed=true]').getAttribute('data-clip-id');
 await page.locator('#undo').click();
 await expect(page.locator('#faceSelectActor')).toBeHidden();
 await expect(page.locator('#lanes .clip[aria-pressed=true]')).toHaveAttribute('data-clip-id',actor!);
 await expect.poll(async()=>(await face(page)).controls.jawOpen.length).toBe(2);
 await page.locator('#faceStudio').screenshot({path:testInfo.outputPath('supported-expression-controls.png')});
 await page.locator('#faceTrackFile').setInputFiles({name:'track.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify([{time:0,value:{jawOpen:.2}}]))});
 await expect(page.locator('#notice')).toContainText('已导入 1');
 await expect(jaw).toHaveCount(0);
 await expect(page.locator('#faceBindingSummary')).toContainText('导入');
 expect((await face(page)).controls.jawOpen[0].value).toBeCloseTo(.63);
 await page.locator('#clearFaceTrack').click();await expect(jaw).toBeEnabled();
});
