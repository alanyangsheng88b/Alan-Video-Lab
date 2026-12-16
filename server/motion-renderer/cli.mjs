#!/usr/bin/env node
// Uses an adjacent staging directory, then link(2) to publish without overwriting.
import {stat, readFile, mkdtemp, link, rm, lstat} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {maxInputBytes, normalizeProject} from './project.mjs';
import {encode} from './encode.mjs';

process.umask(0o077);
const controller = new AbortController();
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>controller.abort());
let stage;
const deadline=setTimeout(()=>controller.abort(),240_000).unref();
try {
  const [input, target] = process.argv.slice(2);
  if (process.argv.length!==4 || !target?.toLowerCase().endsWith('.mp4'))
    throw Error('Usage: node server/motion-renderer/cli.mjs INPUT.json NEW_OUTPUT.mp4');
  const output=resolve(target);
  const file=await stat(input);
  if (!file.isFile() || file.size>maxInputBytes) throw Error('Expected a JSON file up to 512 KiB');
  if (await lstat(output).catch(e=>{if(e.code!=='ENOENT')throw e;})) throw Error('Output already exists');
  const project = normalizeProject(JSON.parse(await readFile(input,'utf8')));
  stage=await mkdtemp(join(dirname(output),'.alan-motion-'));
  const path=join(stage,'result.mp4');
  const start=performance.now();
  const result=await encode(project,path,rendered=>{
    if(process.send)process.send({rendered});
    else if(rendered===1 || rendered%project.fps===0)console.error('Frames '+rendered+'/'+project.frames);
  },controller.signal);
  controller.signal.throwIfAborted();
  await link(path,output);
  const report={...result,renderMs:Math.round(performance.now()-start)};
  if(process.send)process.send({result:report});
  else console.log(JSON.stringify(report));
} catch(error) {
  if(!process.send) console.error(error.message);
  process.exitCode=1;
} finally {
  clearTimeout(deadline);
  if(stage)await rm(stage,{recursive:true,force:true});
}
