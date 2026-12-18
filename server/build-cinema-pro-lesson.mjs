// Compose the owner's next editable lesson without replacing or publishing media.
import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join,relative,resolve,sep} from 'node:path';
import {validateScene} from '../src/scene-ir.mjs';
import {applyCinematicSet} from '../src/cinematic-sets.mjs';
import {checkTimeline} from './stage-private-sample.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const shotSets=['lab','studio','lab','lab','lab'];
export function composeCinemaLesson(source){
 checkTimeline(Buffer.from(JSON.stringify(source)));
 const next=structuredClone(source);
 next.title='大A科学动画 · 功率管内部结构';
 for(const [index,clip] of next.clips.filter(c=>c.track===1).entries()){
  const actor=next.clips.find(c=>c.track===7&&c.start===clip.start);
  let ir=applyCinematicSet(clip.ir,shotSets[index]);
  if(index!==1)ir.cinema={...ir.cinema,aperture:index===0||index===4?.38:.23,bloom:.1};
  // Material treatment only: keep the original CAD surface, source hash
  // and dimensions. Less procedural bump avoids exaggerated stamped ridges.
  for(const o of ir.objects){
   if(o.id==='tab')Object.assign(o,{color:'#c1cbdb',metalness:.91,roughness:.31,detail:.105});
   else if(o.id==='body')Object.assign(o,{color:'#343942',roughness:.62,detail:.19});
   else if(['gate','drain','source'].includes(o.id))Object.assign(o,{roughness:.34,detail:.08});
   else if(o.id==='lessonStage')Object.assign(o,{color:'#0d2c54',metalness:.62,roughness:.29,physical:{...o.physical,clearcoat:.34}});
  }
  if(index===0)ir.labels=[
   {object:'tab',text:'金属散热片'},
   {object:'body',text:'塑封外壳'},
   {object:'drain',text:'三根引脚 G / D / S'}
  ];
  if(index===1&&ir.cinema?.section?.object==='body'){
   // Keep the real cut and its timing, expose the die and wire bonds more
   // clearly in the actual macro instead of moving the overlay/callout alone.
   ir.cinema.section.keys=ir.cinema.section.keys.map(k=>({...k,time:k.time===3.1?1.9:k.time,value:k.value===.56?.72:k.value}));
  }
  if(!actor||actor.start!==clip.start)throw Error('镜头与角色轨未对齐');
  clip.ir=validateScene(ir);
 }
 checkTimeline(Buffer.from(JSON.stringify(next)));
 return next;
}
async function run(input,output){
 const src=await realpath(input),out=resolve(output),parent=await realpath(dirname(out));
 if(![src,out].every(p=>relative(root,p).startsWith('..'+sep))||parent!==dirname(out))throw Error('工程必须位于公开仓库外，输出须使用新目录');
 const project=composeCinemaLesson(JSON.parse(await readFile(src,'utf8')));
 await mkdir(out,{mode:0o700});
 const uri=join(out,'01-Cinema-Pro-30s.json');
 await writeFile(uri,JSON.stringify(project),{mode:0o600,flag:'wx'});
 console.log(uri);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('Usage: node server/build-cinema-pro-lesson.mjs PRIVATE_HYBRID_PROJECT NEW_OWNER_ONLY_DIR');
 await run(...process.argv.slice(2));
}
