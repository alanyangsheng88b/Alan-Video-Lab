// Applies a new editable camera cut to the verified 30-second CAD Pro lecture.
// Media stays outside source control; the input narration does not get re-timed.
import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join,relative,resolve,sep} from 'node:path';
import {validateScene} from '../src/scene-ir.mjs';
import {checkTimeline} from './stage-private-sample.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const cut=[
 {start:[.20,1.86,6.95],end:[.32,1.82,6.64],focus:[-.05,1.40,.08],fov:40,aperture:.02},
 {start:[2.43,2.10,4.09],end:[2.19,2.01,3.94],focus:[1.54,1.76,.01],fov:30,aperture:.08,object:'die'},
 {start:[1.85,2.36,7.43],end:[2.10,2.48,7.99],focus:[.56,1.45,.00],fov:39,aperture:.04,object:'tab'},
 {start:[.52,1.55,6.25],end:[.72,1.61,6.44],focus:[.43,1.42,.03],fov:39,aperture:.06,object:'drain'},
 {start:[.38,1.82,6.6],end:[.20,1.83,6.99],focus:[-.03,1.40,.08],fov:40,aperture:.02}
];

export function composeHybridLecture(input,poseProject=p=>p,applyFilm=p=>p) {
 checkTimeline(Buffer.from(JSON.stringify(input)));
 const project=structuredClone(input);
 project.title='大A科学动画 · 功率管的内部结构';
 const bases=project.clips.filter(c=>c.track===1);
 const actors=project.clips.filter(c=>c.track===7);
 for (const [i,{start,end,focus,fov,aperture,object}] of cut.entries()) {
  const base=bases[i],actor=actors[i];
  applyFilm(base.ir);
  const camera={position:[...start],target:[...focus],fov};
  base.ir.camera={...camera,...(object?{autoFocus:object}:{})};
  actor.ir.camera=structuredClone(camera);
  base.ir.tracks=base.ir.tracks.filter(t=>t.object!=='@camera');
  base.ir.tracks.push({object:'@camera',property:'position',keys:[
   {time:0,value:[...start],ease:'smooth'},
   {time:6,value:[...end],ease:'smooth'}
  ]});
  const distance=Math.hypot(...start.map((v,n)=>v-focus[n]));
  base.ir.cinema={...base.ir.cinema,focus:distance,aperture,...(i===0||i===4?{exposure:.86}:{})};
  base.ir.cad.sculta.view='hybrid';
  if(i!==1)base.ir.objects.push({
   id:'lessonStage',name:'讲解台 · 非器件',shape:'box',position:[-.08,-.08,.04],
   scale:[6.25,.16,2.82],rotation:[0,0,0],color:'#19344d',opacity:1,metalness:.14,roughness:.78
  });
  if(i===1){
   // Narration continues during the insert shot. Keep the presenter fully
   // outside the frame rather than accidentally cropping a hand or face.
   const presenter=actor.ir.presenter;
   presenter.position[0]-=.65;
   for(const key of presenter.take??[]) key.position[0]-=.65;
  }
  base.ir.review.push('封装内部画面为教学构造，键合线、固晶层、引线框不作为供应商尺寸或电气验证。');
 }
 const result=poseProject(project);
 for (const clip of result.clips.filter(c=>c.kind==='scene')) clip.ir=validateScene(clip.ir);
 checkTimeline(Buffer.from(JSON.stringify(result)));
 return result;
}

async function run(input,output) {
 const src=await realpath(input),out=resolve(output),parent=await realpath(dirname(out));
 for (const path of [src,out]) if(!relative(root,path).startsWith('..'+sep))throw Error('工程输入与输出须位于公开仓库之外');
 if(parent!==dirname(out))throw Error('输出须位于新目录');
 const project=JSON.parse(await readFile(src,'utf8'));
 const [{authorLecturePerformance},{applyCadFilm}]=await Promise.all([
  import('../src/lecture-performance.mjs'),import('../src/cinematic-quality.mjs')
 ]);
 const result=composeHybridLecture(project,authorLecturePerformance,applyCadFilm);
 await mkdir(out,{mode:0o700});
 const uri=join(out,'01-Hybrid-30s.json');
 await writeFile(uri,JSON.stringify(result),{mode:0o600,flag:'wx'});
 console.log(uri);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 if(process.argv.length!==4)throw Error('Usage: node server/build-hybrid-lesson.mjs SOURCE_PROJECT NEW_OWNER_ONLY_DIRECTORY');
 await run(...process.argv.slice(2));
}
