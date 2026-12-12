// Run after Playwright on the actual downloaded files. No encoder or fixture substitution.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {basename,join} from 'node:path';

const paths=readdirSync('test-results',{recursive:true});
function probe(filename,fps,optional=false){
  const matches=paths.filter(p=>basename(p)===filename);
  if(optional&&!matches.length)return;
  assert.equal(matches.length,1,'Expected one browser download of '+filename);
  const file=join('test-results',matches[0]);
  const {streams,format,frames}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_frames','-show_entries',
    'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate,sample_rate:frame=media_type,best_effort_timestamp_time,nb_samples',
    '-of','json',file]));
  const video=streams.find(s=>s.codec_type==='video'),audio=streams.find(s=>s.codec_type==='audio');
  const webm=filename.endsWith('.webm');
  assert.equal(streams.length,2);
  assert.ok((webm?['vp8','vp9']:['h264']).includes(video.codec_name));
  assert.equal(audio.codec_name,webm?'opus':'aac');
  assert.equal(Number(audio.sample_rate),48000);
  assert.deepEqual([video.width,video.height,video.avg_frame_rate],[1920,1080,fps+'/1']);
  // The final Opus/AAC packet may extend slightly beyond the one-second video.
  assert.ok(Math.abs(Number(format.duration)-1)<.03);
  const vFrames=frames.filter(f=>f.media_type==='video'),aFrames=frames.filter(f=>f.media_type==='audio');
  const pts=f=>Number(f.best_effort_timestamp_time);
  assert.equal(vFrames.length,fps);
  vFrames.forEach((f,i)=>assert.ok(Math.abs(pts(f)-i/fps)<.0011,'Unexpected video presentation time'));
  let samples=0;
  for(const f of aFrames){
    assert.ok(Math.abs(pts(f)-pts(aFrames[0])-samples/48000)<.0011,'Discontinuous audio clock');
    samples+=f.nb_samples;
  }
  const decode=(...args)=>execFileSync('ffmpeg',['-v','error','-xerror','-i',file,...args,'pipe:1']);
  // SYNC is the only light content in this region of the rendered picture.
  const gray=decode('-map','0:v:0','-vf','crop=600:176:660:904,scale=180:48,format=gray',
    '-fps_mode','passthrough','-f','rawvideo');
  const frameSize=180*48;
  assert.equal(gray.length,fps*frameSize);
  const marker=Math.floor(gray.findIndex(x=>x>160)/frameSize);
  assert.equal(marker,fps/5);
  const videoStart=pts(vFrames[marker]);
  const pcm=decode('-map','0:a:0','-ac','1','-ar','48000','-f','s16le');
  assert.equal(pcm.length,samples*2);
  const signal=Array.from({length:samples},(_,i)=>pcm.readInt16LE(i*2));
  const audible=x=>Math.abs(x)>500;
  const audioStart=pts(aFrames[0])+signal.findIndex(audible)/48000;
  const audioEnd=pts(aFrames[0])+signal.findLastIndex(audible)/48000;
  const rms=(start,end)=>{
    const segment=signal.slice(start*48000,end*48000);
    return Math.sqrt(segment.reduce((sum,x)=>sum+x*x,0)/segment.length);
  };
  assert.ok(rms(.02,.14)<50&&rms(.25,.55)>2000&&rms(.67,.97)<50,'Expected silence, then tone, then silence');
  const deltaMs=1000*(audioStart-videoStart);
  assert.ok(Math.abs(deltaMs)<=1000/fps,'Decoded audio onset is over one frame away from the visible marker');
  assert.ok(Math.abs(audioEnd-.6)<=1/fps,'Audio did not end at the clip boundary');
  console.log({filename,video:video.codec_name,audio:audio.codec_name,fps,frames:vFrames.length,
    duration:format.duration,videoStart,audioStart,audioEnd,deltaMs,signalRms:rms(.25,.55)});
}
probe('browser-sync-30.webm',30);
probe('browser-sync-60.webm',60);
// If this Chromium can also encode AAC, apply the same assertions to its native MP4.
probe('browser-native-30.mp4',30,true);
