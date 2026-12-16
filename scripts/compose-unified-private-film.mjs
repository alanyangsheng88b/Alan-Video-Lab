// Offline authoring from the verified six-second scenes and the licensed 30s sample.
import {readFile,writeFile} from 'node:fs/promises';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {motionLayer} from '../src/alan-motion.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {checkTimeline} from '../server/stage-private-sample.mjs';

export function layerPrivateFilm(p){
 checkTimeline(Buffer.from(JSON.stringify(p)));
 const graphic=(title,subtitle,shot,color)=>{
  const ir=createMotionScene('blank','landscape',true);
  ir.title='科学动效 · '+title;
  ir.motion.layers=[
   {...motionLayer('text','chapter-title'),title,subtitle,start:.1,end:5.8,x:0,y:-.39,
    scale:.39,speed:1.65,color,keys:[{time:5.15,opacity:1,ease:'smooth'},{time:5.8,opacity:0}]},
   ...(shot===0||shot===4?[{...motionLayer('particles','chapter-light'),blend:'screen',particleCount:16,opacity:.18}]:[])
  ];
  return validateScene(ir);
 };
 const titles=[['认识功率管','01 / PACKAGE','#a7edff'],['剖开塑封看芯片','02 / DIE','#a7edff'],['热量如何散出去','03 / THERMAL PATH','#ffc783'],['三根引脚各有职责','04 / GATE · DRAIN · SOURCE','#a7edff'],['回装与查阅手册','05 / DATASHEET','#a7edff']];
 return {...p,clips:[...p.clips,...titles.map(([t,sub,color],i)=>{
  const ir=graphic(t,sub,i,color);
  return {id:'unified-30s-graphics-'+i,track:2,kind:'scene',scene:'generated',name:ir.title,start:6*i,duration:6,offset:0,ir};
 })]};
}
// Mutate only the five explicitly identified, editable chapter-title layers in
// a verified native film. The caller retains the original and restages the new hash.
export function optInChapterScrims(project){
 checkTimeline(Buffer.from(JSON.stringify(project)),{motion:true});
 const next=structuredClone(project);
 for(const [i,c] of next.clips.filter(c=>c.track===2).entries()){
  const hits=c.ir.motion.layers.filter(l=>l.id==='chapter-title'&&l.kind==='text');
  if(c.id!=='unified-30s-graphics-'+i||hits.length!==1)throw Error('Unexpected private chapter-title layer; retain original');
  hits[0].backdrop='scrim';
  // The widest heading clears the CAD badge by a full visual gutter.
  if(i===3)hits[0].x=.03;
  validateScene(c.ir);
 }
 checkTimeline(Buffer.from(JSON.stringify(next)),{motion:true});
 return next;
}
if(process.argv[1]?.endsWith('/compose-unified-private-film.mjs')){
 const args=process.argv.slice(2),scrims=args[0]==='--title-scrims';
 const [src,out]=scrims?args.slice(1):args;
 if(!src||!out||args.length!==(scrims?3:2))throw Error('Usage: node scripts/compose-unified-private-film.mjs [--title-scrims] PROJECT.json NEW.json');
 const source=JSON.parse(await readFile(src,'utf8'));
 const p=scrims?optInChapterScrims(source):layerPrivateFilm(source);
 await writeFile(out,JSON.stringify(p)+'\n',{flag:'wx',mode:0o600});
}
