import {createCanvas, GlobalFonts} from '@napi-rs/canvas';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createReadStream, existsSync} from 'node:fs';
import {writeFile, rm, stat} from 'node:fs/promises';
import {drawFrame, soundtrack} from './project.mjs';
import {encodeVoice} from '../../src/production-pcm.mjs';

const exec = promisify(execFile);
const MAX_BYTES = 96 * 1024 * 1024;

export async function digest(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

// Explicit aliases are essential: some Skia builds load only the first JP face
// of the Debian TTC by default. On macOS set both vars to the desired SC OTFs.
export function loadFonts() {
  for (const [suffix,weight,env] of [
    ['Regular','400','ALAN_CJK_REGULAR'], ['Bold','700','ALAN_CJK_BOLD']
  ]) {
    const file = process.env[env] ?? '/usr/share/fonts/opentype/noto/NotoSansCJK-'+suffix+'.ttc';
    if(!existsSync(file) || !GlobalFonts.registerFromPath(file, 'Noto Sans SC', {weight}))
      throw Error('Missing CJK font. Install fonts-noto-cjk or set '+env);
  }
}

export async function encode(project, output, progress, signal) {
  loadFonts();
  const {width,height,frames,fps}=project;
  const canvas=createCanvas(width,height), ctx=canvas.getContext('2d');
  const wav=output+'.wav';
  const samples=soundtrack(project);
  signal.throwIfAborted();
  await writeFile(wav,new Uint8Array(encodeVoice(samples,48000)),{flag:'wx',mode:0o600});
  let ff, closed, stderr='';
  try {
    // Only fixed argv + validated numeric fields. No input filenames from HTTP.
    ff=spawn('ffmpeg',[
      '-hide_banner','-nostdin','-loglevel','error','-n','-filter_threads','1',
      '-f','rawvideo','-pix_fmt','rgba','-s:v',width+'x'+height,'-r',String(fps),'-i','pipe:0',
      '-protocol_whitelist','file','-f','wav','-i',wav,
      '-map','0:v:0','-map','1:a:0','-map_metadata','-1',
      '-c:v','libx264','-threads:v','2','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',
      '-c:a','aac','-b:a','160k','-ar','48000','-threads:a','1',
      '-movflags','+faststart','-fs',String(MAX_BYTES),'-f','mp4',output
    ],{stdio:['pipe','ignore','pipe'],signal});
    closed = new Promise(resolve=>{
      let error;
      ff.once('error',err=>{error=err;});
      ff.once('close',code=>resolve({code,error}));
    });
    ff.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-512);});
    ff.stdin.on('error',()=>{}); // errors are surfaced by write callbacks / exit code
    for (let i=0;i<frames;i++) {
      signal.throwIfAborted();
      drawFrame(ctx,project,i);
      // Skia can expose backing storage: wait until each frame leaves the pipe.
      await new Promise((ok,bad)=>ff.stdin.write(canvas.data(),err=>err?bad(err):ok()));
      if(i===0 || (i+1)%5===0 || i+1===frames) progress(i+1);
    }
    ff.stdin.end();
    const status=await closed;
    if(status.error)throw status.error;
    if(status.code!==0)throw Error('FFmpeg failed: '+stderr);
    signal.throwIfAborted();
    const bytes=(await stat(output)).size;
    const {stdout}=await exec('ffprobe',['-v','error','-show_streams','-of','json',output],{signal,timeout:10_000});
    const [v,a]=JSON.parse(stdout).streams;
    if(bytes>MAX_BYTES || v?.codec_name!=='h264' || v.width!==width || v.height!==height ||
      Number(v.nb_frames)!==frames || v.r_frame_rate!==fps+'/1' ||
      a?.codec_name!=='aac' || Number(a.sample_rate)!==48000 || Math.abs(Number(a.duration)-frames/fps)>.04)
      throw Error('Incomplete or invalid encoded output');
    return {width,height,fps,frames,bytes,sha256:await digest(output)};
  } finally {
    if(ff && ff.exitCode===null && ff.signalCode===null)ff.kill('SIGKILL');
    if(closed)await closed;
    await rm(wav,{force:true});
  }
}
