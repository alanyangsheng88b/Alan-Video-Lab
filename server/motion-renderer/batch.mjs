#!/usr/bin/env node
// Render four motion-only sources in both layouts through the production CLI,
// then independently decode the videos. The UI and this script share the factory.
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {resolve, join} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {normalizeProject,soundtrack} from './project.mjs';
import {createMotionProject} from '../../src/motion-studio-project.mjs';

const exec=promisify(execFile);
const cli=fileURLToPath(new URL('./cli.mjs',import.meta.url));
const hash=buf=>createHash('sha256').update(buf).digest('hex');
const out=resolve(process.argv[2]??'out');
await mkdir(out,{mode:0o700,recursive:true});
const results=[];
for (const kind of ['type','ui','science','cinema']) {
  for (const orientation of ['landscape','portrait']) {
    const name=kind+'-'+orientation, stem=join(out,name);
    const input=stem+'.json', mp4=stem+'.mp4';
    const raw=createMotionProject(kind,orientation);
    await writeFile(input,JSON.stringify(raw,null,2)+'\n',{flag:'wx'});
    const saved=JSON.parse(await readFile(input,'utf8'));
    const plan=normalizeProject(saved);
    const rendered=await exec(process.execPath,[cli,input,mp4],{timeout:250_000});
    const result=JSON.parse(rendered.stdout);
    assert.equal(hash(await readFile(mp4)),result.sha256);
    const probe=await exec('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',mp4]);
    const [video,audio]=JSON.parse(probe.stdout).streams;
    assert.deepEqual([video.width,video.height,video.nb_read_frames,video.r_frame_rate,video.codec_name,
      audio.codec_name,audio.sample_rate],[plan.width,plan.height,'180','30/1','h264','aac','48000']);
    const decode=async args=>(await exec('ffmpeg',['-nostdin','-v','error','-threads','2','-i',mp4,
      ...args],{encoding:'buffer',maxBuffer:5*1024*1024,timeout:60_000})).stdout;
    const expected=soundtrack(plan);
    const pcm=await decode(['-map','0:a:0','-ac','1','-ar','48000','-f','f32le','pipe:1']);
    assert.ok(pcm.length>=expected.length*4);
    // Lag is measured on the decoded soundtrack, with no compensation or trim.
    let xy=0,xx=0,yy=0;
    for(let i=0;i<expected.length;i++) {
      const a=expected[i],b=pcm.readFloatLE(i*4);
      xy+=a*b;xx+=a*a;yy+=b*b;
    }
    const ncc=xy/Math.sqrt(xx*yy);
    assert.ok(ncc>.98, 'PCM mismatch '+name);
    const samples=[0,24,90,120,179], filter='select='+samples.map(f=>'eq(n\\,'+f+')').join('+');
    const frames=await decode(['-vf',filter+',scale=320:-2','-fps_mode','passthrough',
      '-an','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
    const size=320*(orientation==='landscape'?180:568)*3;
    assert.equal(frames.length, samples.length*size);
    const decoded=samples.map((f,i)=>hash(frames.subarray(i*size,(i+1)*size)));
    assert.ok(new Set(decoded).size>=4, 'Repeated frames '+name);
    await decode(['-vf','select=eq(n\\,90)','-frames:v','1','-threads','1','-y',stem+'.png']);
    const record={name,...result,decodedFrames:Number(video.nb_read_frames),sampleFrames:samples,
      distinctSamples:new Set(decoded).size,pcmZeroLagNcc:Number(ncc.toFixed(6))};
    results.push(record);
    console.log(JSON.stringify(record));
  }
}
await writeFile(join(out,'verification.json'),JSON.stringify(results,null,2)+'\n',{flag:'wx'});
