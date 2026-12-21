// Local, explicitly supplied narration only. Project references are not paths.
import {execFile} from 'node:child_process';
import {copyFile,lstat} from 'node:fs/promises';
import {extname,join,resolve} from 'node:path';
import {promisify} from 'node:util';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {readProjectEnvelope} from '../src/project-document.mjs';
import {frameSamples,sampleRate as rate} from '../src/browser-export-plan.mjs';

const run=promisify(execFile);
const samples=seconds=>Math.round(seconds*rate);

export function renderOptions(args){
  const index=args.indexOf('--narration');
  const positional=index<0?args:args.slice(0,index);
  const [projectPath,outputPath,quality='1080',format='mp4',requestedFps]=positional;
  const fps=requestedFps===undefined?undefined:Number(requestedFps);
  if(!projectPath||!outputPath||positional.length>5||!['720','1080','2160'].includes(quality)||
     !['mp4','png'].includes(format)||(fps!==undefined&&![30,60].includes(fps)))
    throw Error('Usage: npm run render:local -- project.json output.mp4 [720|1080|2160] [mp4|png] [30|60] [--narration voice.wav]');
  let wav;
  if(index>=0){
    const path=args[index+1];
    if(format!=='mp4'||index!==args.length-2||!path||extname(path).toLowerCase()!=='.wav'||
       /^(?:[a-z][\w+.-]*:\/\/|[\\/]{2})/i.test(path))
      throw Error('MP4 narration requires one explicit local WAV file: --narration voice.wav');
    wav=resolve(path);
  }
  return {projectPath,outputPath,quality,format,fps,wav};
}

const maxWavBytes=64*1024*1024;

// A portable project explicitly identifies its media. Supplying a local path
// grants access to that file, not permission to substitute different bytes.
// Legacy authoring inputs without a portable schema/manifest keep the original
// explicit WAV contract, including a scene/text project with a zero-start WAV.
export function narrationMediaPin(project,cue){
  if(!cue||(project.projectSchema===undefined&&project.mediaRefs===undefined))return null;
  const {mediaRefs}=readProjectEnvelope(project);
  const ref=mediaRefs.find(row=>row.key===cue.asset);
  if(!ref||!ref.type.toLowerCase().startsWith('audio/')||!ref.sha256||ref.bytes>maxWavBytes)
    throw Error('Portable narration requires a verified audio media reference; reconnect the original WAV and export the project again');
  return {bytes:ref.bytes,sha256:ref.sha256};
}

export function splitNarration(project){
  if(!Array.isArray(project.clips)||project.clips.length>100)
    throw Error('Expected a project with at most 100 clips');
  const clips=project.clips.filter(c=>c.kind==='scene'||c.kind==='text');
  const voices=project.clips.filter(c=>c.kind==='audio');
  const cue=voices[0];
  if(!clips.length||clips.length+voices.length!==project.clips.length||voices.length>1||
     (cue&&(cue.track!==5||project.muted?.includes?.(5))))
    throw Error('Only scenes, text and one unmuted track-5 narration clip are supported; no other media or mixes');
  if(cue&&(![cue.start,cue.offset,cue.duration,cue.gain??1].every(Number.isFinite)||
     cue.start<0||cue.offset<0||cue.duration<=0||(cue.gain??1)<0||(cue.gain??1)>1))
    throw Error('Invalid narration timing or gain');
  const mediaPin=narrationMediaPin(project,cue);
  return {picture:{...project,clips},cue,...(mediaPin?{mediaPin}:{})};
}

function pinMismatch(){
  const error=Error('Narration WAV fingerprint differs from the portable project; provide the original verified WAV');
  error.code='NARRATION_FINGERPRINT_MISMATCH';return error;
}

// Verify the private copy that will actually be probed and encoded, not a
// prior stat or hash of the source pathname.
export async function verifyNarrationPin(file,pin,signal){
  if(!Number.isSafeInteger(pin?.bytes)||pin.bytes<44||pin.bytes>maxWavBytes||!(/^[a-f0-9]{64}$/).test(pin.sha256??''))throw pinMismatch();
  const meta=await lstat(file);
  if(!meta.isFile()||meta.size!==pin.bytes)throw pinMismatch();
  const digest=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(file,{signal})){
    bytes+=chunk.length;
    if(bytes>pin.bytes)throw pinMismatch();
    digest.update(chunk);
  }
  if(bytes!==pin.bytes||digest.digest('hex')!==pin.sha256)throw pinMismatch();
}

export async function prepareWav(path,dir,signal,mediaPin){
  // Probe and encode the same private copy. Do not inherit recording tags or resolve URLs.
  const file=join(dir,'narration.wav');
  let stream;
  try{
    const info=await lstat(path);
    if(!info.isFile()||info.size<44||info.size>maxWavBytes)throw Error();
    await copyFile(path,file);
    if(mediaPin)await verifyNarrationPin(file,mediaPin,signal);
    const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file','-f','wav',
      '-i',file,'-show_entries','stream=codec_name,sample_rate,channels,duration','-of','json'],
      {timeout:10000,maxBuffer:65536,signal});
    const {streams}=JSON.parse(stdout);
    if(streams.length!==1)throw Error();
    stream=streams[0];
  }catch(error){
    if(signal.aborted)throw Error('Cancelled');
    if(error.code==='NARRATION_FINGERPRINT_MISMATCH')throw error;
    if(error.path==='ffprobe'&&error.code==='ENOENT')throw Error('Install ffprobe with FFmpeg to inspect the WAV recording');
    throw Error('Cannot read WAV: supply a regular local PCM WAV file up to 64 MiB (no links)');
  }
  const duration=Number(stream.duration),sampleRate=Number(stream.sample_rate);
  if(!/^pcm_(u8|s16le|s24le|s32le|f32le)$/.test(stream.codec_name)||![1,2].includes(stream.channels)||
     !(sampleRate>=8000&&sampleRate<=96000)||!(duration>0&&duration<=60))
    throw Error('Unsupported WAV: use mono or stereo PCM, 8–96 kHz, up to 60 seconds');
  return {file,duration};
}

export function narrationFilter(cue,wavDuration,duration,fps){
  const start=samples(cue?.start??0),offset=samples(cue?.offset??0);
  const length=samples(cue?.duration??wavDuration);
  if(length<1||offset+length>samples(wavDuration)+1)throw Error('Narration region exceeds the supplied WAV');
  if(start+length>samples(duration)+1)throw Error('Narration exceeds the visual timeline; shorten the recording or extend the scene');
  // Align after resampling. Never shorten the video to the audio stream.
  const total=frameSamples(duration,fps);
  return ['aresample='+rate,'atrim=start_sample='+offset+':end_sample='+(offset+length),
    'asetpts=PTS-STARTPTS','volume='+(cue?.gain??1).toFixed(6),'adelay='+start+'S:all=1',
    'apad=whole_len='+total,'atrim=end_sample='+total].join(',');
}
