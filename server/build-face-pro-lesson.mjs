import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises';
import {resolve,dirname,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateScene} from '../src/scene-ir.mjs';
import {checkTimeline} from './stage-private-sample.mjs';

const self=fileURLToPath(import.meta.url),root=resolve(dirname(self),'..');
const recipe=[
 ['smile','curious'],['curious','surprised'],['smile','happy'],['curious','smile'],['happy','smile']
];
export function composeFaceLesson(src){
 checkTimeline(Buffer.from(JSON.stringify(src)));
 const p=structuredClone(src);
 for(const [i,c] of p.clips.filter(x=>x.track===7).entries()){
  c.ir.presenter.face.clips=recipe[i].map((preset,j)=>({id:'lesson-face-'+(i+1)+'-'+(j+1),preset,
   start:j?3.02:.18,duration:j?2.55:2.52,intensity:j?.62:.7,entry:.35,exit:.37,group:'all'}));
  c.ir=validateScene(c.ir);
 }
 checkTimeline(Buffer.from(JSON.stringify(p)));
 return p;
}
async function run(input,out){
 const src=await realpath(input),p=resolve(out);
 if(![src,p].every(x=>relative(root,x).startsWith('..'+sep))||await realpath(dirname(p))!==dirname(p))
  throw Error('请使用仓库以外的私有输入及全新输出目录');
 const value=composeFaceLesson(JSON.parse(await readFile(src,'utf8')));
 await mkdir(p,{mode:0o700});
 const path=resolve(p,'01-Facial-Pro-30s.json');
 await writeFile(path,JSON.stringify(value),{mode:0o600,flag:'wx'});
 console.log(path);
}
if(process.argv[1]&&resolve(process.argv[1])===self){
 if(process.argv.length!==4)throw Error('Usage: node server/build-face-pro-lesson.mjs PRIVATE_CINEMA_PROJECT NEW_PRIVATE_DIR');
 await run(...process.argv.slice(2));
}
