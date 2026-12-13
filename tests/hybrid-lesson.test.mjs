import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {buildScultaScene} from '../src/sculta-scene.mjs';
import {composeHybridLecture} from '../server/build-hybrid-lesson.mjs';

async function editableLecture() {
 const definition=JSON.parse(await readFile(new URL('../public/sculta-examples/mosfet.json',import.meta.url)));
 const base=await buildScultaScene(definition,{mode:'demo'});
 const clips=[];
 for(let i=0;i<5;i++){
  const ext={start:6*i,duration:6,offset:0};
  const stage={...structuredClone(base),duration:6};
  stage.captions=[];stage.signals=[];
  for(const track of stage.tracks)for(const key of track.keys)key.time=key.time*6/base.duration;
  if (stage.cinema?.section)delete stage.cinema.section;
  clips.push(
   {id:'cad-'+i,track:1,kind:'scene',scene:'generated',name:'器件',...ext,ir:stage},
   {id:'line-'+i,track:4,kind:'text',text:'封装结构',...ext},
   {id:'actor-'+i,track:7,kind:'scene',scene:'generated',name:'讲解',...ext,ir:{
    version:2,duration:6,title:'讲解',background:'#081326',camera:{position:stage.camera.position,target:stage.camera.target,fov:stage.camera.fov},
    objects:[{id:'guide',name:'指向',shape:'sphere',position:[1,1,0],rotation:[0,0,0],scale:[.03,.03,.03],opacity:0,color:'#ffcc88',metalness:0,roughness:.7}],
    tracks:[],review:['教学示意'],labels:[],captions:[],signals:[],presenter:{
     asset:'alan-original',target:'guide',height:2.8,yaw:0,position:[-1.3,.02,0],
     face:{speech:[{time:0,value:0},{time:2,value:.8}],visemes:[{time:0,value:[0,0,0,0,0,0]},{time:2,value:[.1,.4,0,0,0,0]}]}
    }
   }});
 }
 return {title:'原课件',duration:30,fps:30,ratio:'16:9',clips};
}

test('hybrid camera cut preserves timing, recognized solid source, subtitles and voice alignment',async()=>{
 const source=await editableLecture(),before=structuredClone(source);
 let hookRan=false;
 const film=composeHybridLecture(source,p=>{hookRan=true;return p;});
 assert.ok(hookRan);
 assert.deepEqual(before,source);
 const layout=clips=>clips.map(({id,track,start,duration,offset})=>({id,track,start,duration,offset}));
 assert.deepEqual(layout(film.clips),layout(before.clips));
 assert.deepEqual(film.clips.filter(c=>c.track===4),before.clips.filter(c=>c.track===4));
 const voices=p=>p.clips.filter(c=>c.track===7).map(c=>({speech:c.ir.presenter.face.speech,visemes:c.ir.presenter.face.visemes}));
 assert.deepEqual(voices(film),voices(before));
 const originals=source.clips.filter(c=>c.track===1);
 const displays=film.clips.filter(c=>c.track===1);
 for(const [i,c] of displays.entries()){
  const src=originals[i].ir.cad.sculta, out=c.ir.cad.sculta;
  assert.equal(out.view,'hybrid');
  assert.equal(c.ir.objects.some(o=>o.id==='lessonStage'),i!==1);
  assert.deepEqual({...out,view:src.view},{...src,view:src.view});
  const authored=objects=>objects.filter(o=>o.id!=='lessonStage').map(o=>[o.id,o.position,o.geometry]);
  assert.deepEqual(authored(c.ir.objects),authored(originals[i].ir.objects), 'visual view must not replace the SceneIR geometry');
  assert.ok(c.ir.tracks.some(t=>t.object==='@camera'&&t.keys.length===2));
 }
 assert.equal(displays[1].ir.camera.autoFocus,'die');
 assert.ok(displays[1].ir.camera.fov<displays[0].ir.camera.fov);
});
