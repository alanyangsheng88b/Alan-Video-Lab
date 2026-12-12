// Run from the built project root with Chromium, espeak-ng, FFmpeg and ffprobe.
// Real speech, not the renderer test's sine wave. Never select an online provider.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

function produce(args,extra={}){
  const env={...process.env,ALAN_VOICE_PROVIDER:'offline'};
  for(const key of ['ALAN_DURATION','ALAN_RATIO','ALAN_PROJECT_PATH','ALAN_FPS','MINIMAX_API_KEY','MINIMAX_VOICE_ID'])
    delete env[key];
  return execFileSync(process.execPath,['server/produce-science-film.mjs',...args],{
    env:{...env,...extra},timeout:420000,encoding:'utf8',stdio:'pipe'
  });
}
async function workspace(t){
  const dir=await mkdtemp(join(tmpdir(),'alan-science-voice-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}

test('offline render rejects unsafe or ambiguous inputs before invoking a voice provider',async t=>{
  const dir=await workspace(t);
  const args=[dir,'用六秒讲解 GaN','--render'];
  assert.throws(()=>produce(args,{ALAN_VOICE_PROVIDER:'minimax'}),/requires ALAN_VOICE_PROVIDER=offline/);
  assert.throws(()=>produce([...args,'--render']),/Usage:/);
  assert.throws(()=>produce([dir,'GaN','--render=360']),/Usage:/);
  assert.throws(()=>produce([dir,'用61秒讲解氮化镓','--render']),/6 到 60/);
  assert.throws(()=>produce(args,{ALAN_PROJECT_PATH:'some.json'}),/not both/);
  assert.throws(()=>produce(args,{PATH:''}),/Install espeak-ng/);
  assert.throws(()=>produce([dir,'--render'],{ALAN_PROJECT_PATH:'https://example.invalid/movie.json'}),/local paths/);
  assert.deepEqual(await readdir(dir),[]);
  const existing=join(dir,'science60.mp4');
  await writeFile(existing,'previous film');
  assert.throws(()=>produce(args),/Output already exists/);
  assert.equal(await readFile(existing,'utf8'),'previous film');
  assert.deepEqual(await readdir(dir),['science60.mp4']);
});

test('asset-only mode remains editable; leading dashes in authored text are speech, not options',async t=>{
  const dir=await workspace(t),project=join(dir,'edited.json'),out=join(dir,'editable');
  await writeFile(project,JSON.stringify({ratio:'16:9',fps:60,clips:[
    {id:'caption',kind:'text',track:4,start:0,duration:3,offset:0,text:'--version 普通话'}
  ]}));
  produce([out],{ALAN_PROJECT_PATH:project});
  assert.deepEqual((await readdir(out)).sort(),['README.txt','science60-narration.wav','science60.json','science60.srt']);
  assert.match(await readFile(join(out,'science60.srt'),'utf8'),/--version 普通话/);
  assert.equal((await readFile(join(out,'science60-narration.wav'))).length,44+3*48000*2);
});

test('a failed renderer keeps editable files rather than publishing a partial MP4',async t=>{
  const dir=await workspace(t),out=join(dir,'recover');
  assert.throws(()=>produce([out,'用六秒讲解氮化镓','--render'],{
    PLAYWRIGHT_BROWSERS_PATH:join(dir,'missing-browser')
  }),/MP4 render failed; editable project, WAV and SRT retained/);
  assert.deepEqual((await readdir(out)).sort(),['README.txt','science60-narration.wav','science60.json','science60.srt']);
});

// Compare decoded AAC with the actual generated WAV at zero lag *inside each caption*.
// Matching durations alone would not catch reversed cues, a swapped recording or a clock offset.
function checkCue(wav,pcm,start,end){
  let source=0,decoded=0,cross=0,tail=0;
  const rate=48000,first=start*rate,last=end*rate;
  for(let i=first;i<last;i++){
    const a=wav.readInt16LE(44+i*2),b=pcm.readInt16LE(i*2);
    source+=a*a;decoded+=b*b;cross+=a*b;
    if(i>=last-rate*.1)tail+=b*b;
  }
  const rms=Math.sqrt(decoded/(last-first)),correlation=cross/Math.sqrt(source*decoded);
  const tailRms=Math.sqrt(tail/(rate*.1));
  console.log('48 kHz PCM cue:',{start,end,rms,correlation,tailRms});
  assert.ok(rms>100,'no audible speech');
  assert.ok(correlation>.94,'decoded AAC differs from the matching WAV interval');
  assert.ok(tailRms<50,'speech bleeds past the expected pause');
}

test('one Chinese prompt renders the editable 6-second GaN film with caption-aligned Mandarin AAC',async t=>{
  const dir=join(await workspace(t),'氮化镓 样片; literal');
  await mkdir(dir);
  produce([dir,'用六秒讲解氮化镓的工作原理','--render=720']);
  const project=JSON.parse(await readFile(join(dir,'science60.json'),'utf8'));
  const actors=project.clips.filter(c=>c.track===7),captions=project.clips.filter(c=>c.track===4);
  assert.equal(project.kind,'gan');assert.equal(project.duration,6);assert.equal(project.fps,30);
  assert.ok(project.clips.some(c=>c.track===1&&c.ir?.objects?.length>0));
  assert.equal(actors.length,2);assert.equal(captions.length,2);
  assert.deepEqual(project.narration,captions.map(c=>({start:c.start,end:c.start+c.duration,text:c.text})));
  assert.deepEqual(actors.map(c=>[c.start,c.duration]),[[0,3],[3,3]]);
  assert.ok(actors.every(c=>c.ir.presenter.face.speech.some(key=>key.value>0)));
  assert.match(captions[0].text,/氮化镓/);
  assert.equal(await readFile(join(dir,'science60.srt'),'utf8'),
    '1\n00:00:00,000 --> 00:00:03,000\n'+captions[0].text+'\n\n2\n00:00:03,000 --> 00:00:06,000\n'+captions[1].text+'\n');
  const mp4=join(dir,'science60.mp4');
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
    'stream=codec_name,width,height,start_time,duration,r_frame_rate,nb_read_frames,sample_rate','-of','json',mp4])).streams;
  assert.deepEqual(streams.map(s=>s.codec_name),['h264','aac']);
  const [video,voice]=streams;
  assert.equal(video.width,1280);assert.equal(video.height,720);assert.equal(video.r_frame_rate,'30/1');
  assert.equal(Number(video.nb_read_frames),180);assert.equal(Number(voice.sample_rate),48000);
  for(const s of streams){
    assert.equal(Number(s.start_time),0);
    assert.ok(Math.abs(Number(s.duration)-6)<.002);
  }
  const pcm=execFileSync('ffmpeg',['-v','error','-xerror','-i',mp4,'-map','0:a:0','-ac','1','-ar','48000','-f','s16le','pipe:1']);
  const wav=await readFile(join(dir,'science60-narration.wav'));
  assert.equal(wav.length,44+6*48000*2);
  checkCue(wav,pcm,0,3);checkCue(wav,pcm,3,6);
});
