#!/usr/bin/env python3
"""Validate actual native render outputs without publishing media or model assets."""
import sys,json,subprocess,hashlib,math,array,os,time,datetime,resource,re
from pathlib import Path
if len(sys.argv)!=6: raise SystemExit("usage: verify output-dir metrics-dir input.json source-root receipt.json")
out,metrics,input_path,source_root,receipt=map(Path,sys.argv[1:])
started=time.monotonic()
def cmd(*args,timeout=45):return subprocess.check_output(args,timeout=timeout,stderr=subprocess.STDOUT)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def text(*args):return cmd(*args).decode('utf-8','replace').strip()
def version(*args):return text(*args).splitlines()[0][:300]
allowed={'science60.mp4','science60.json','science60-narration.wav','science60.srt','README.txt'}
assert {p.name for p in out.iterdir()}==allowed, 'unexpected outputs'
for name in allowed:
    p=out/name;assert p.is_file() and not p.is_symlink() and 0<p.stat().st_size<=64*1024*1024, f'invalid output {name}'
p=out/'science60.mp4';wav=out/'science60-narration.wav'
project=json.loads((out/'science60.json').read_text())
original=json.loads(input_path.read_text())
assert project['ratio']=='16:9' and project['fps']==30 and abs(project['duration']-6)<.000001
assert [x['id'] for x in project['clips']]==['sar-public-scene','sar-caption-01','sar-caption-02']
captions=[x for x in project['clips'] if x['track']==4]
assert [(x['start'],x['duration'],x['text']) for x in captions]==[(x['start'],x['duration'],x['text']) for x in original['clips'][1:]]
assert project['narration']==[{'start':x['start'],'end':x['start']+x['duration'],'text':x['text']} for x in captions]
assert not any(x['track']==7 or x['kind'] not in ('scene','text') for x in project['clips'])
srt=(out/'science60.srt').read_text()
assert captions[0]['text'] in srt and captions[1]['text'] in srt and '00:00:00,000 --> 00:00:03,000' in srt and '00:00:03,000 --> 00:00:06,000' in srt
probe=json.loads(cmd('ffprobe','-v','error','-count_frames','-show_entries','stream=codec_name,codec_type,width,height,start_time,duration,r_frame_rate,nb_read_frames,sample_rate,channels','-of','json',str(p)))
streams=probe['streams']; assert len(streams)==2
video,audio=streams
assert video['codec_type']=='video' and video['codec_name']=='h264'
assert (video['width'],video['height'],video['r_frame_rate'],int(video['nb_read_frames']))==(1280,720,'30/1',180)
assert audio['codec_type']=='audio' and audio['codec_name']=='aac' and int(audio['sample_rate'])==48000 and audio['channels']==1
assert all(abs(float(s['duration'])-6)<.003 and abs(float(s['start_time']))<.001 for s in streams)
# Full decode must succeed, not merely trust metadata, then decode source-aligned PCM.
cmd('ffmpeg','-v','error','-xerror','-i',str(p),'-f','null','-',timeout=45)
wave=wav.read_bytes();assert len(wave)==44+6*48000*2 and wave[:4]==b'RIFF' and wave[8:12]==b'WAVE'
source=array.array('h');source.frombytes(wave[44:]);decoded=array.array('h');decoded.frombytes(cmd('ffmpeg','-v','error','-xerror','-i',str(p),'-map','0:a:0','-ac','1','-ar','48000','-f','s16le','pipe:1'))
if sys.byteorder!='little': source.byteswap();decoded.byteswap()
assert len(decoded)>=len(source) and len(decoded)-len(source)<=2048
cue_results=[]
for a,b in [(0,3),(3,6)]:
    lo,hi=a*48000,b*48000; X,Y=source[lo:hi],decoded[lo:hi]
    s=sum(v*v for v in X);d=sum(v*v for v in Y);cross=sum(x*y for x,y in zip(X,Y))
    rms=math.sqrt(d/len(Y));corr=cross/math.sqrt(s*d);tail_rms=math.sqrt(sum(v*v for v in Y[-4800:])/4800)
    assert rms>100 and corr>.94 and tail_rms<50,(a,b,rms,corr,tail_rms)
    cue_results.append(dict(start_s=a,end_s=b,decoded_pcm_rms=round(rms,3),source_wav_correlation=round(corr,6),tail_rms=round(tail_rms,3)))
# Genuine decoded changes within a fixed-caption interval (top 72%, exclude subtitle).
# Downsample frames for bounded analysis; not a proof of aesthetically good composition.
pixels=cmd('ffmpeg','-v','error','-xerror','-i',str(p),'-map','0:v:0','-vf','scale=160:90,format=rgb24','-f','rawvideo','pipe:1',timeout=45)
framebytes=160*90*3;assert len(pixels)==180*framebytes
roi=160*64*3
changes=[]
for left,right in [(15,72),(105,165)]:
    x=pixels[left*framebytes:left*framebytes+roi];y=pixels[right*framebytes:right*framebytes+roi]
    diff=[abs(a-b) for a,b in zip(x,y)]
    mae=sum(diff)/len(diff);fraction=sum(v>=8 for v in diff)/len(diff)
    assert mae>.15 and fraction>.001,(left,right,mae,fraction)
    changes.append(dict(first_frame=left,last_frame=right,roi='top 64/90 decoded downsampled frame, excludes bottom caption',mean_absolute_rgb_delta=round(mae,5),channel_fraction_delta_ge_8=round(fraction,6)))
host=json.loads((metrics/'host.json').read_text());stage={}
for f in sorted(metrics.glob('*.json')):
    if f.name in ('host.json','verify.json'):continue
    obj=json.loads(f.read_text())
    assert obj['exit_code']==0 and all(obj[k]>=0 for k in ('elapsed_seconds','user_seconds','system_seconds','max_rss_kib'))
    stage[f.stem]=obj
assert set(stage)=={'apt_update','apt_install','npm_ci','build','chromium_install','render'}
assert sha(input_path)=='b3b1838681e5c3b04d245bb25ba388f69e5497df351b5b5dcceaf30fa3b47e02'
assert text('git','-C',str(source_root),'rev-parse','HEAD')=='dfef645643fe7906430a0e4e37127761b08245f0'
# Browser revision and executable path are from installed pinned Playwright, not a guessed version.
browser=json.loads(text('node','--input-type=module','-e','import {chromium} from "@playwright/test";const b=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});try{console.log(JSON.stringify({version:b.version(),executable:chromium.executablePath()}))}finally{await b.close()}'))
result=dict(schema='alan.public-sar-production.v1',observed_utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),source_commit='dfef645643fe7906430a0e4e37127761b08245f0',
 input_sha256=sha(input_path),inputs={'project_bytes':input_path.stat().st_size,'public_render_smoke_sha256':sha(source_root/'tests/fixtures/render-smoke.json'),'lock_sha256':sha(source_root/'package-lock.json'),'renderer_sha256':sha(source_root/'server/render.mjs'),'producer_sha256':sha(source_root/'server/produce-science-film.mjs')},
 host=host,versions={'node':version('node','--version'),'npm':version('npm','--version'),'playwright':version('npx','--no-install','playwright','--version'),'chromium':browser,'ffmpeg':version('ffmpeg','-version'),'ffprobe':version('ffprobe','-version'),'espeak_ng':version('espeak-ng','--version')},
 timings=stage,verification={'elapsed_seconds':round(time.monotonic()-started,3),'max_child_rss_kib':resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss,'full_decode':True,'frames':180,'audio_sample_rate':48000,'cue_pcm':cue_results,'visual_motion':changes,'probe':streams,'editable_project_contract':True},
 outputs=[{'name':name,'bytes':(out/name).stat().st_size,'sha256':sha(out/name)} for name in sorted(allowed)],cost_scope='Standard GitHub-hosted public runner policy free; invoice unavailable. No paid AI, no GPU request, no Docker, no artifact upload or cache use; package installation network only. GNU time max RSS per measured stage, not whole-node usage.',
 scope='Bounded new public SAR educational clip, no private assets or presenter; actual offline eSpeak Mandarin (not Alan voice), real Chromium/Playwright and FFmpeg. No aesthetic/physical hardware/Blender claim.')
serialized=json.dumps(result,separators=(',',':'),ensure_ascii=False)
assert len(serialized.encode())<=16384
receipt.write_text(serialized+'\n')
