import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {encodePngStream} from '../server/frame-pipe.mjs';
import {writeFile,readFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
function crc32(b){let c=0xffffffff;for(const v of b){c^=v;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(name,data){const n=Buffer.from(name),a=Buffer.alloc(4),z=Buffer.alloc(4);a.writeUInt32BE(data.length);z.writeUInt32BE(crc32(Buffer.concat([n,data])));return Buffer.concat([a,n,data,z])}
function image(i){
 const ih=Buffer.alloc(13);ih.writeUInt32BE(32,0);ih.writeUInt32BE(32,4);ih[8]=8;ih[9]=2;
 const b=Buffer.alloc((32*3+1)*32);for(let y=0;y<32;y++)for(let x=0;x<32;x++){const j=y*97+1+x*3;b[j]=i*35;b[j+1]=30;b[j+2]=230-i*30}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(b)),chunk('IEND',Buffer.alloc(0))])
}
function silentWav(samples){const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+samples*2,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(48000,24);h.writeUInt32LE(96000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(samples*2,40);return Buffer.concat([h,Buffer.alloc(samples*2)])}
const root=await mkdtemp(join(tmpdir(),'alan-frame-pipe-test-'));
const output=join(root,'out.mp4');const wav=join(root,'silent.wav');await writeFile(wav,silentWav(9600));
async function* six(){for(let i=0;i<6;i++)yield image(i)}
try{
 const result=await encodePngStream({outputPath:output,fps:30,frameCount:6,frames:six(),narrationFile:wav,audioFilter:'apad,atrim=duration=0.2'});
 assert.equal(result.frames,6);assert.equal(result.cleanupWarning,false);
 const probe=spawnSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',output],{encoding:'utf8'});assert.equal(probe.status,0);
 const data=JSON.parse(probe.stdout);const v=data.streams.find(x=>x.codec_type==='video'),a=data.streams.find(x=>x.codec_type==='audio');
 assert.equal(v.nb_read_frames,'6');assert.equal(v.avg_frame_rate,'30/1');assert.ok(Math.abs(Number(v.duration)-.2)<.001);assert.ok(Math.abs(Number(a.duration)-.2)<.022);
 const pts=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time','-of','json',output],{encoding:'utf8'});assert.equal(pts.status,0);const times=JSON.parse(pts.stdout).frames.map(x=>Number(x.best_effort_timestamp_time));assert.equal(times.length,6);times.forEach((x,i)=>assert.ok(Math.abs(x-i/30)<1e-6));
 const rgb=spawnSync('ffmpeg',['-v','error','-i',output,'-map','0:v:0','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);assert.equal(rgb.status,0);assert.equal(rgb.stdout.length,6*32*32*3);const reds=Array.from({length:6},(_,i)=>rgb.stdout[i*3072+3*(16*32+16)]);for(let i=1;i<reds.length;i++)assert.ok(reds[i]>reds[i-1]+15);
 const bare=join(root,'bare.mp4');await encodePngStream({outputPath:bare,fps:30,frameCount:6,frames:six()});const bareProbe=spawnSync('ffprobe',['-v','error','-show_streams','-of','json',bare],{encoding:'utf8'});assert.equal(bareProbe.status,0);assert.equal(JSON.parse(bareProbe.stdout).streams.some(x=>x.codec_type==='audio'),false);
 const original=await readFile(output);await assert.rejects(encodePngStream({outputPath:output,fps:30,frameCount:6,frames:six()}),/already exists/);assert.deepEqual(await readFile(output),original);
 async function* short(){yield image(0)}
 await assert.rejects(encodePngStream({outputPath:join(root,'short.mp4'),fps:30,frameCount:6,frames:short()}),/Incomplete/);
 let ctrl=new AbortController();async function* aborted(){yield image(0);ctrl.abort();yield image(1)}
 await assert.rejects(encodePngStream({outputPath:join(root,'abort.mp4'),fps:30,frameCount:2,frames:aborted(),signal:ctrl.signal}));
 async function* fail(){yield image(0);throw Error('frame failed')}
 await assert.rejects(encodePngStream({outputPath:join(root,'fail.mp4'),fps:30,frameCount:2,frames:fail()}),/frame failed/);
 const files=await readdir(root);assert.deepEqual(files.sort(),['bare.mp4','out.mp4','silent.wav']);
 console.log(JSON.stringify({pass:7,pts:times,decodedRedLevels:reds,videoOnlyNoAudio:true,videoFrames:v.nb_read_frames,videoDuration:v.duration,audioDuration:a.duration,codec:v.codec_name,audioCodec:a.codec_name,bytes:result.bytes,cleanup:true,noPartial:true,fixture:'original flat color PNG sequence + silent PCM WAV'}))
}finally{await rm(root,{recursive:true,force:true})}
