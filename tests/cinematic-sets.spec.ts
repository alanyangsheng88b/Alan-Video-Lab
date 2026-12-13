import {test,expect} from '@playwright/test';
import sharp from 'sharp';
import {applyCinematicSet} from '../src/cinematic-sets.mjs';

test('native export frames show 3 different backgrounds and a scoped, keyframed oscilloscope trace',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?alan-render=1');
 await page.waitForFunction(()=>!!(window as any).__alanRender);
 const source={
  version:2,title:'布景测试',duration:3,background:'#19232f',
  camera:{position:[.2,1.86,6.95],target:[-.05,1.4,.08],fov:40},
  objects:[
   {id:'subject',name:'主体',shape:'box',position:[0,1.4,0],scale:[.9,.9,.9],
    rotation:[0,0,0],color:'#f86622',opacity:1,metalness:0,roughness:.7},
   {id:'lessonStage',name:'讲解台',shape:'box',position:[-.08,-.08,.04],
    scale:[6.25,.16,2.82],rotation:[0,0,0],color:'#19344d',opacity:1,metalness:.14,roughness:.78}
  ],
  captions:[],labels:[],tracks:[],signals:[],review:['测试示意']
 };
 const lab=applyCinematicSet(source,'lab'),studio=applyCinematicSet(lab,'studio');
 const solid=applyCinematicSet(studio,'solid',{color:'#143b22'});
 lab.tracks.push({object:'cineSet_lab_trace',property:'opacity',keys:[{time:0,value:1},{time:1,value:0}]});
 const clips=[lab,studio,solid].map((ir,i)=>({
  id:'test'+i,kind:'scene',track:1,scene:'generated',name:'布景',start:i*3,offset:0,duration:3,ir
 }));
 await page.evaluate(p=>(window as any).__alanRender.prepare(p),{ratio:'16:9',fps:30,clips});
 const frame=async(time:number)=>{
  const png=await page.evaluate(t=>(window as any).__alanRender.frame(t,1280,720),time);
  const {data,info}=await sharp(Buffer.from(png,'base64')).removeAlpha().raw().toBuffer({resolveWithObject:true});
  expect([info.width,info.height,info.channels]).toEqual([1280,720,3]);
  return data;
 };
 const on=await frame(0),off=await frame(1.5),sweep=await frame(4.5),plain=await frame(7.5);
 const changed=(a:Buffer,b:Buffer,x:number,y:number,w:number,h:number)=>{
  let n=0;
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
   const p=3*(1280*j+i);
   if(Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]))>12)n++;
  }
  return n;
 };
 // Identical camera: the trace changes in its own region, not on the subject.
 expect(changed(on,off,45,255,265,150)).toBeGreaterThan(100);
 expect(changed(on,off,345,175,860,350)).toBe(0);
 for(const [a,b] of [[on,sweep],[sweep,plain],[plain,on]]){
  expect(changed(a,b,0,125,330,400)).toBeGreaterThan(5000);
  expect(changed(a,b,614,336,50,42)).toBe(0);
 }
 expect(errors).toEqual([]);
});
