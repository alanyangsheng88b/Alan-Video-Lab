// Usage: node scripts/check-unified-mp4.mjs unified-landscape.mp4 [unified-portrait.mp4]
// Decodes stock, unedited examples only. A/V start, content and pause checks do not
// establish phoneme accuracy or the quality of the model's mouth topology.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const videos=process.argv.slice(2);
if(!videos.length)throw Error('Supply at least one original unified-mix MP4 path.');
const decode=path=>execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:a:0','-ac','1','-ar','48000','-af','apad','-t','6','-f','s16le','-']);
const ref=decode(fileURLToPath(new URL('../src/assets/native-motion-gan.mp3',import.meta.url)));
for(const path of videos.map(p=>resolve(p))){
 const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
 'stream=codec_name,codec_type,width,height,avg_frame_rate,duration,sample_rate,nb_read_frames,start_time','-of','json',path]));
 const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio');
 assert.equal(v.codec_name,'h264');
 assert.ok([720,1080].includes(Math.min(v.width,v.height)));
 assert.equal(Math.max(v.width,v.height)*9,Math.min(v.width,v.height)*16);
 assert.equal(v.avg_frame_rate,'30/1');
 assert.equal(Number(v.nb_read_frames),180);
 assert.equal(a.codec_name,'aac');
 assert.equal(Number(a.sample_rate),48000);
 for(const stream of [v,a]){
  assert.equal(Number(stream.start_time),0);
  assert.ok(Math.abs(Number(stream.duration)-6)<1/30);
 }
 const pcm=decode(path);assert.equal(pcm.length,ref.length);
 let dot=0,power=0,norm=0,pause=0;
 for(let i=0;i<pcm.length;i+=2){
  const x=pcm.readInt16LE(i),y=ref.readInt16LE(i);
  dot+=x*y;power+=x*x;norm+=y*y;
  const t=i/96000;
  if((t>=2.28&&t<2.43)||t>=5.05)pause+=x*x;
 }
 const correlation=dot/Math.sqrt(power*norm);
 assert.ok(correlation>.97,'Narration drift or different audio');
 assert.ok(pause/power<.001,'Unexpected signal in narration pauses');
 console.log(JSON.stringify({width:v.width,height:v.height,frames:Number(v.nb_read_frames),zeroLagCorrelation:correlation,
  pauseEnergyFraction:pause/power,sha256:createHash('sha256').update(readFileSync(path)).digest('hex')}));
}
