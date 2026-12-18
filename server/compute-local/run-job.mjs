// Internal child worker. Only fixed IPC plans from authenticated compute-local are passed here.
import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {promisify} from 'node:util';
import {hashResult, MAX_RESULT_BYTES, PRESETS} from './tools.mjs';

const run=promisify(execFile);
const progress=rendered=>process.send?.({rendered});
try{
 const [input,out]=process.argv.slice(2);
 if(input==='--probe-motion'&&process.argv.length===3){
  const [{normalizeProject},{loadFonts}]=await Promise.all([import('../motion-renderer/project.mjs'),import('../motion-renderer/encode.mjs')]);
  if(typeof normalizeProject!=='function')throw Error('Motion validator unavailable');
  loadFonts();
  process.stdout.write('motion-ready\n');
 }else{
  if(!process.send||!input||!out)throw Error('Private worker child only');
  const job=JSON.parse(await readFile(input,'utf8'));
  let result;
  if(job.task==='media-smoke'){
   const [width,height]=PRESETS[job.params.orientation];
   // CPU-only synthetic one-second probe; absolutely no user paths, URLs, filters or shell commands.
   await run('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-n','-filter_threads','1',
     '-f','lavfi','-i','testsrc2=size='+width+'x'+height+':rate=30:duration=1',
     '-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=1',
     '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-c:v','libx264','-threads:v','2',
     '-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-threads:a','1',
     '-movflags','+faststart','-fs',String(MAX_RESULT_BYTES),'-f','mp4',out],{maxBuffer:512*1024});
   const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file','-count_frames',
     '-show_entries','stream=codec_name,width,height,nb_read_frames,r_frame_rate,sample_rate,duration',
     '-of','json',out],{maxBuffer:32768});
   const [video,audio]=JSON.parse(stdout).streams??[];
   if(video?.codec_name!=='h264'||video.width!==width||video.height!==height||
      Number(video.nb_read_frames)!==30||video.r_frame_rate!=='30/1'||audio?.codec_name!=='aac'||
      Number(audio.sample_rate)!==48000||Math.abs(Number(audio.duration)-1)>.03||!Number.isFinite(Number(audio.duration)))
     throw Error('Probe decoding failed');
   progress(30);
   result={width,height,fps:30,frames:30,...await hashResult(out)};
  }else if(job.task==='motion-render'){
   const [{normalizeProject},{encode}]=await Promise.all([import('../motion-renderer/project.mjs'),import('../motion-renderer/encode.mjs')]);
   const plan=normalizeProject(job.params.project);
   result=await encode(plan,out,progress,new AbortController().signal);
  }else throw Error('Unsupported task');
  process.send({result});
 }
}catch{process.exitCode=1}
