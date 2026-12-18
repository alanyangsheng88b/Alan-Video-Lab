// Run after the production build, with Playwright Chromium, FFmpeg and ffprobe installed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

function tone(duration,leadingSilence=0){
  const rate=48000,count=Math.round(duration*rate),wav=Buffer.alloc(44+2*count);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(2*count,40);
  for(let n=Math.round(leadingSilence*rate);n<count;n++)
    wav.writeInt16LE(Math.round(6000*Math.sin(2*Math.PI*440*n/rate)),44+n*2);
  return wav;
}
function rms(pcm,start,end){
  let energy=0;
  const a=Math.round(start*48000),b=Math.round(end*48000);
  assert.ok(pcm.length>=2*b);
  for(let n=a;n<b;n++)energy+=pcm.readInt16LE(n*2)**2;
  return Math.sqrt(energy/(b-a));
}
const render=(...args)=>execFileSync(process.execPath,['server/render.mjs',...args],
  {timeout:120000,stdio:'pipe',encoding:'utf8'});
const streams=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
  'stream=codec_name,duration,nb_read_frames,sample_rate','-of','json',file],{encoding:'utf8'})).streams;
const decode=file=>execFileSync('ffmpeg',['-v','error','-xerror','-i',file,'-map','0:a:0','-ac','1','-ar','48000','-f','s16le','pipe:1']);

test('real MP4: silent default, padded WAV and a trimmed single narration clip',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'alan-voice-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const fixture='tests/fixtures/render-smoke.json',wav=join(dir,'测试 tone.wav');
  const padded=join(dir,'padded.mp4'),silent=join(dir,'silent.mp4'),edited=join(dir,'edited.mp4');
  await writeFile(wav,tone(.12));
  render(fixture,padded,'720','mp4','--narration',wav);
  const [video,voice]=streams(padded);
  assert.equal(video.codec_name,'h264');assert.equal(Number(video.nb_read_frames),6);
  assert.equal(voice.codec_name,'aac');assert.equal(Number(voice.sample_rate),48000);
  assert.ok(Math.abs(Number(video.duration)-.2)<.001);
  assert.ok(Math.abs(Number(voice.duration)-.2)<.002);
  const pcm=decode(padded),signal=rms(pcm,.025,.095),tail=rms(pcm,.16,.19);
  assert.ok(signal>3000);assert.ok(tail<50);
  console.log('Padded AAC, 16-bit PCM RMS:',{signal,tail});
  render(fixture,silent,'720','mp4');
  assert.deepEqual(streams(silent).map(s=>s.codec_name),['h264']);

  const project=JSON.parse(await readFile(fixture,'utf8')),input=join(dir,'guided.json');
  project.clips[0].duration=.5;
  project.clips.push({kind:'audio',id:'voice',asset:'not-a-file',name:'not-a-path.wav',
    track:5,start:.1,offset:.15,duration:.18,gain:.5});
  await writeFile(input,JSON.stringify(project));
  await writeFile(wav,tone(.4,.15));
  render(input,edited,'720','mp4','60','--narration',wav);
  const [picture,sound]=streams(edited);
  assert.equal(Number(picture.nb_read_frames),30);assert.equal(sound.codec_name,'aac');
  assert.ok(Math.abs(Number(sound.duration)-.5)<.002);
  const data=decode(edited),before=rms(data,.02,.075),middle=rms(data,.13,.24),after=rms(data,.32,.48);
  assert.ok(before<50&&after<50);
  assert.ok(middle>signal*.4&&middle<signal*.6);
  console.log('Trimmed AAC, 16-bit PCM RMS:',{before,middle,after});
  const rejected=join(dir,'must-not-exist.mp4');
  await writeFile(wav,'not a recording');
  assert.throws(()=>render(fixture,rejected,'720','mp4','--narration',wav),/WAV/);
  await assert.rejects(readFile(rejected),{code:'ENOENT'});
});
