import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
test('native Three tools position a scene object, update the shared inspector and persist reopening',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor');
 const box={id:'demo-box',name:'测试立方体',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#f46a28',opacity:1,metalness:.1,roughness:.5};
 const anchorKeys=[{time:0,value:[-1.5,0,0]},{time:2,value:[-1.25,0,0]}];
 const ir={version:1,title:'位置校验',duration:4,background:'#132033',
  camera:{position:[0,2,5],target:[0,0,0],fov:35},
  objects:[box,{...box,id:'anchor',name:'参照物',position:[-1.5,0,0],color:'#51a7d9'}],
  tracks:[{object:'anchor',property:'position',keys:anchorKeys}],labels:[],captions:[],signals:[],review:['基础几何教学演示，不代表实测尺寸。']};
 const id=ir.objects[0].id, x=ir.objects[0].position[0], updated=x+0.7;
 const fixture={ratio:'16:9',fps:30,clips:[{id:'three-r2-lab',kind:'scene',scene:'generated',track:1,name:'三维位置测试',start:0,duration:ir.duration,offset:0,ir}]};
 await page.locator('#jsonFile').setInputFiles({name:'three.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const clip=page.locator('#lanes .clip').filter({hasText:'三维位置测试'});
 const left=page.locator('#oneThreeTools'),field=left.locator('[data-three-axis=X]');
 const screen=page.locator('#screen');
 const pixel=async()=>createHash('sha256').update(await screen.evaluate((c:HTMLCanvasElement)=>{const img=document.createElement('canvas');img.width=48;img.height=27;img.getContext('2d')!.drawImage(c,0,0,48,27);return img.toDataURL()})).digest('hex');
 await clip.click();
 await page.locator('[data-alpha2-module=three]').click();
 await left.locator('select').selectOption(id);
 await expect(field).toHaveValue(String(x));
 await expect(left).toContainText('已有位置关键帧时，XYZ 以关键帧为准。');
 const option=await left.locator('option').first().elementHandle();
 await expect(screen).toHaveAttribute('data-selected-object',id);
 const before=await pixel();
 await field.fill(String(updated));
 await left.getByRole('button',{name:'应用位置'}).click();
 await expect(left.locator('output')).toContainText('可撤销');
 await expect(page.locator('#sceneObjects [data-object-prop=position0]')).toHaveValue(String(updated));
 await expect.poll(pixel).not.toBe(before);
 expect(await option!.evaluate(el=>el===document.querySelector('#oneThreeTools option'))).toBe(true);
 await page.locator('#undo').click();
 await expect(field).toHaveValue(String(x));
 await page.locator('#redo').click();
 await expect(field).toHaveValue(String(updated));
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await clip.click();
 await page.locator('[data-alpha2-module=three]').click();
 await left.locator('select').selectOption(id);
 await expect(field).toHaveValue(String(updated));
 if(process.env.THREE_SCREENSHOT)await page.screenshot({path:process.env.THREE_SCREENSHOT});
 // The same native track lock controls the left pane, right pane and history.
 const track=page.locator('#lanes .lane[data-track="1"] .tracklabel');
 const apply=left.getByRole('button',{name:'应用位置'});
 await track.getByRole('button',{name:'锁定',exact:true}).click();
 await expect(field).toBeDisabled();
 await expect(apply).toBeDisabled();
 await expect(left.locator('select')).toBeDisabled();
 await expect(field).toHaveValue(String(updated));
 await track.getByRole('button',{name:'✓锁定',exact:true}).click();
 await expect(apply).toBeEnabled();

 // A base-only write must not replace or shift an existing position track.
 await left.locator('select').selectOption('anchor');
 await page.locator('#seek').fill('0');
 await expect(screen).toHaveAttribute('data-painted-time','0');
 const nativeIR=async()=>JSON.parse(await page.locator('#irEditor').inputValue());
 const oldKeys=(await nativeIR()).tracks.find((t:{object:string;property:string})=>t.object==='anchor'&&t.property==='position');
 const keyValue=page.locator('#sceneObjects #keyValue');
 await expect(keyValue).toHaveValue('-1.5,0,0');
 await field.fill('-0.9');
 await apply.click();
 await expect(page.locator('#sceneObjects [data-object-prop=position0]')).toHaveValue('-0.9');
 await expect(keyValue).toHaveValue('-1.5,0,0');
 const afterIR=await nativeIR();
 expect(afterIR.tracks.find((t:{object:string;property:string})=>t.object==='anchor'&&t.property==='position')).toEqual(oldKeys);
 expect(afterIR.objects.find((o:{id:string})=>o.id==='anchor').position).toEqual([-.9,0,0]);
});
