import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {buildScultaScene} from '../src/sculta-scene.mjs';
import {composeCinemaLesson} from '../server/build-cinema-pro-lesson.mjs';
import {cinematicSetOf} from '../src/cinematic-sets.mjs';

const part=o=>[o.id,o.position,o.geometry];
const projection=clips=>clips.map(({id,start,duration,track,offset})=>[id,start,duration,track,offset]);
async function fixture(){
 const packet=JSON.parse(await readFile(new URL('../public/sculta-examples/mosfet.json',import.meta.url)));
 const base=await buildScultaScene(packet,{mode:'section',view:'hybrid'});
 const clips=[];
 for(let i=0;i<5;i++){
  const t={start:6*i,duration:6,offset:0};
  const ir=structuredClone(base);ir.duration=6;ir.captions=[];ir.signals=[];ir.tracks=[];
  if(i===1)ir.cinema.section.keys=[{time:0,value:0},{time:3.1,value:.56},{time:6,value:.56}];
  else delete ir.cinema.section;
  clips.push(
   {id:'base-'+i,track:1,kind:'scene',scene:'generated',name:'器件',ir,...t},
   {id:'sub-'+i,track:4,kind:'text',name:'字幕',text:'结构示意',...t},
   {id:'actor-'+i,track:7,kind:'scene',scene:'generated',name:'Alan',...t,ir:{
    version:2,title:'真实音轨示意',duration:6,background:'#10213a',
    camera:{position:[0,2,8],target:[0,1.2,0],fov:40},captions:[],signals:[],tracks:[],labels:[],review:['教学示意'],
    objects:[{id:'gaze',name:'视线',shape:'sphere',position:[1,1,0],rotation:[0,0,0],scale:[.03,.03,.03],color:'#abcdef',opacity:0,metalness:0,roughness:.6}],
    presenter:{asset:'alan-original',height:2.8,target:'gaze',position:[-1.45,0,0],yaw:0,face:{
     speech:[{time:0,value:0},{time:2,value:.7}],visemes:[{time:0,value:[0,0,0,0,0,0]},{time:2,value:[.1,.3,0,0,0,0]}]}
    }
   }});
 }
 return {title:'原工程',ratio:'16:9',fps:30,duration:30,clips};
}

test('complete 3D lesson adds editable sets, not meshes in the CAD source or changes to narration',async()=>{
 const old=await fixture(), before=structuredClone(old), p=composeCinemaLesson(old);
 assert.deepEqual(old,before);
 assert.deepEqual(projection(p.clips),projection(old.clips));
 assert.deepEqual(p.clips.filter(c=>c.track!==1),old.clips.filter(c=>c.track!==1));
 const beforeClips=old.clips.filter(c=>c.track===1),after=p.clips.filter(c=>c.track===1);
 assert.deepEqual(after.map(c=>cinematicSetOf(c.ir)),['lab','studio','lab','lab','lab']);
 for(const [i,c] of after.entries()){
  const src=beforeClips[i].ir,ids=new Set(src.objects.map(o=>o.id));
  assert.deepEqual(c.ir.cad,src.cad);
  assert.deepEqual(c.ir.objects.filter(o=>ids.has(o.id)).map(part),src.objects.map(part));
  assert.deepEqual(c.ir.tracks,src.tracks);
  assert.deepEqual(c.ir.camera,src.camera);
 }
 assert.deepEqual(after[0].ir.labels.map(o=>o.object),['tab','body','drain']);
 assert.deepEqual(after[1].ir.cinema.section.keys.map(k=>k.value),[0,.72,.72]);
 assert.deepEqual(after[1].ir.cinema.section.keys.map(k=>k.time),[0,1.9,6]);
});
