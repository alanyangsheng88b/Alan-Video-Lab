import {mkdir,readFile,realpath,writeFile} from 'node:fs/promises';
import {dirname,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateScene} from '../src/scene-ir.mjs';
import {checkTimeline} from './stage-private-sample.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export function composeV9Lesson(project){
 checkTimeline(Buffer.from(JSON.stringify(project)));
 const changed=structuredClone(project);
 for(const [i,actor] of changed.clips.filter(c=>c.track===7).entries()){
  actor.ir.presenter.face.performanceSeed=[203,811,4979,6221,10529][i];
  actor.ir=validateScene(actor.ir);
 }
 checkTimeline(Buffer.from(JSON.stringify(changed)));
 return changed;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('Usage: node server/build-v9-lesson.mjs PRIVATE_PRIOR_EDITOR_PROJECT NEW_PRIVATE_DIR');
 const file=await realpath(process.argv[2]),out=resolve(process.argv[3]);
 if(![file,out].every(x=>relative(root,x).startsWith('..'+sep))||await realpath(dirname(out))!==dirname(out))
  throw Error('选择公开仓库以外的本机原工程和新目录');
 const result=composeV9Lesson(JSON.parse(await readFile(file,'utf8')));
 await mkdir(out,{mode:0o700});
 await writeFile(resolve(out,'project.json'),JSON.stringify(result),{mode:0o600,flag:'wx'});
 console.log(resolve(out,'project.json'));
}
