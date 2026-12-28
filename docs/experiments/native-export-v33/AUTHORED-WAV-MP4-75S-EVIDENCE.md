# Authored WAV opt-in: real 75-second MP4 evidence

This evidence-only extension of [PR #70](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/70) exercises the already merged explicit `boundedWavAudio: true` path with a *new format and longer output*. Production export defaults, supported source formats, and the existing 120-second cap are unchanged. It does not propose a code change.

## Frozen input and actual result

- Tested main: `fafbf5912617d32af79efb70986a192420655a4d`. Exact Git blobs from the retained isolated browser workspace matched the repository: `src/export.js` `0a6518105aa56525363c29815f91cfd1217770b5`, `src/audio-wav-window.mjs` `d23e47022d1775facdab53572f671f8a1a3d66e7`, `src/audio-window.mjs` `02d8442d9061dcbcbd6a5801576255d7192a9881`, `src/browser-export-plan.mjs` `77b8393290b0a38c9acb894462e79b286a61afa4`, `src/project-limits.mjs` `9fea1e83a907d71d081a184bf51a802b7b8fad98`, `src/clip-audio.mjs` `8118baf11bb17fa2a7fc140295294710ee431d22`, `src/video-source-audio.mjs` `fe1587c921c8c4f5adec5f46ae378f34ed7a2114`, `src/motion-studio-project.mjs` `3bab4240d0ff891cf5d79eaf3b501cf5569eedb6`, `package.json` `cd5839ae290e1a69592ec46b5d94f6af1643671f`.
- Actual macOS Chromium 159.0.8154.58 with native browser sandbox; Node 22.23.2 and FFmpeg 8.1.2, existing Vite/Playwright/Mediabunny dependencies. New isolated workspace; external requests blocked; 0 external requests and 0 page errors. No production state, network configuration or existing project change.
- Original synthetic, non-musical deterministic noise markers, flat-color canvas animation. Repeated mono source (two identical aliases concurrently, a late repeat) and asymmetric stereo source. No external audio/media asset.
- Actual output: **390,909 bytes**, SHA256 `02bae790425eb36ded9bb5fd711f2ed272b46483e51c508096c46b116c02c25a`. Independent FFprobe and FFmpeg decode passed.
- H.264 video 320×180@30fps, **2,250/2,250 frames**, duration 75.000s; decoded video frame timestamp maximum absolute deviation from the frame clock 0.000000333334s, strictly increasing. AAC stereo 48 kHz starts at 0.000s, stream/container duration 75.028s, decoded 3,601,344 sample frames (1,344 samples of codec tail beyond 75s); no claim of exact 75.000s AAC container duration.
- Source slice reads: mono **192,044 / 7,200,044 bytes** (both distinct timeline uses included; overlapping same-reader/same-interval aliases deduplicated, 97.33% fewer bytes than one whole serialized source); stereo **192,044 / 384,044 bytes**; 0 full-source `arrayBuffer()` reads. Maximum observed mono/stereo slice 76,800/134,400 bytes. This measures source reads, not mux or process memory bounds.
- Export measured once 7.9161s; harness wall 9.94s; `time -lp` parent process maximum resident set size 231,178,240 bytes, not aggregate Chromium memory. Not a performance comparison, no speedup claim.

| Expected marker range | Decoded active 20ms RMS windows (threshold 0.02) | L/R RMS ratio |
| --- | --- | --- |
| 0.98–1.23s | 0.98–1.24s | 1.00 |
| 37.85–38.10s | 37.84–38.10s | 8.00 |
| 73.38–73.63s | 73.38–73.64s | 1.00 |

All five checked silent intervals (0–0.5, 2–5, 30–32, 40–42, 74–75s) decoded with RMS 0 in both channels. Audio timing check uses decoded sample windows, *not* a live acoustic measurement; the lossy AAC samples are not claimed bit-exact. This is scoped evidence of the explicit WAV-only MP4 path at 75s; general mixed media, Safari, 10-minute output, aggregate-memory bound, and production default or promotion remain unverified.

## Reproduction

Use a separate checkout of the pinned main commit (or matching source blobs) and the existing installed dependencies. Create `test.html` consisting of `<!doctype html><meta charset="utf-8"><title>Scoped WAV export test</title>` in that workspace. Save the following as `test-mp4.mjs` (exact tested script SHA256 `0bb99d802fc2509a0ccb89b182ca58b09e6dd4c43384a9838a019641fe742962`). Adjust the standard Chrome application location only if necessary. Run it in the isolated root with Node; its Vite server listens on loopback only and the browser routes block external network requests. The test writes only the candidate and its JSON receipt inside that workspace.

```js
import { createServer } from 'vite';
import { chromium } from 'playwright';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({root:process.cwd(),cacheDir:process.cwd()+'/.vite',configFile:false,server:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'});let browser;
try {
await server.listen();const u='http://127.0.0.1:'+server.httpServer.address().port;
browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const context=await browser.newContext();const external=[],errors=[];
await context.route('**/*',r=>{const url=r.request().url();if(url.startsWith(u+'/')||url.startsWith('blob:')||url.startsWith('data:'))return r.continue();external.push(new URL(url).origin);return r.abort()});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(u+'/test.html');
const r=await page.evaluate(async()=>{
 const {exportVideo}=await import('/src/export.js');const SR=48000;
 const wav=(channels,frames)=>{const b=new Uint8Array(44+frames*channels*2),d=new DataView(b.buffer);const tag=(at,s)=>[...s].forEach((ch,i)=>b[at+i]=ch.charCodeAt(0));tag(0,'RIFF');d.setUint32(4,b.length-8,true);tag(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,SR,true);d.setUint32(28,SR*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,b.length-44,true);return {b,d}};
 const {b:raw,d}=wav(1,75*SR),{b:st,d:sd}=wav(2,2*SR);
 let rng=1234;const noise=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return ((rng>>>16)-32768)>>1};
 // non-musical deterministic noise marker, signal only in [73.18,73.43)
 for(let i=Math.round(73.18*SR);i<Math.round(73.43*SR);i++)d.setInt16(44+i*2,noise(),true);
 // asymmetric independent channel marker [0.15,0.4), left loud/right quiet
 for(let i=Math.round(.15*SR);i<Math.round(.4*SR);i++){const n=noise();sd.setInt16(44+i*4,n,true);sd.setInt16(46+i*4,n>>3,true)}
 class MeasuredBlob extends Blob{calls=[];fullReads=0;slice(a,b){this.calls.push([a,b]);return super.slice(a,b)}async arrayBuffer(){this.fullReads++;return super.arrayBuffer()}}
 const mono=new MeasuredBlob([raw],{type:'audio/wav'}),stereo=new MeasuredBlob([st],{type:'audio/wav'});
 const clip=(asset,start,offset,duration,gain)=>({kind:'audio',asset,start,offset,duration,gain});
 const clips=[clip('long',.8,73,1,.5),clip('alias',.8,73,1,.25),clip('stereo',37.7,0,1,1),clip('long',73.2,73,1,.75)];
 const assets=new Map([['long',{file:mono}],['alias',{file:mono}],['stereo',{file:stereo}]]);
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;const ctx=canvas.getContext('2d');const draw=async t=>{ctx.fillStyle='#234568';ctx.fillRect(0,0,320,180);ctx.fillStyle='#ffbd32';ctx.fillRect((t*80)%295,30,15,15)};
 let progress=0;const t0=performance.now(),candidate=await exportVideo({format:'mp4',canvas,draw,duration:75,fps:30,clips,assets,progress:p=>{progress=p},boundedWavAudio:true}),t1=performance.now();
 const candidateReads={mono:mono.calls.reduce((n,[a,z])=>n+z-a,0),stereo:stereo.calls.reduce((n,[a,z])=>n+z-a,0),full:mono.fullReads+stereo.fullReads,maxMono:Math.max(...mono.calls.map(([a,z])=>z-a)),maxStereo:Math.max(...stereo.calls.map(([a,z])=>z-a))};
 const b64=async b=>{const x=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<x.length;i+=8192)s+=String.fromCharCode(...x.subarray(i,i+8192));return btoa(s)};
 return {candidate:await b64(candidate.blob),profile:candidate.profile,candidateReads,candidateMs:t1-t0,progress};
});
assert.equal(r.candidateReads.full,0);assert.equal(r.candidateReads.mono,192044);assert.equal(r.candidateReads.stereo,192044);assert.deepEqual(r.profile,{format:'mp4',video:'avc',audio:'aac'});assert.equal(r.progress,1);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
await writeFile('candidate.mp4',Buffer.from(r.candidate,'base64'));delete r.candidate;const receipt={...r,browser:browser.version(),external,errors};await writeFile('browser-receipt.json',JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
}finally{await browser?.close();await server.close()}
```

The independent verifier below reads the emitted MP4 without creating another media file. It assumes Homebrew FFprobe and FFmpeg; select the installed executable locations for other systems. Save as `verify-mp4.py` in the same isolated workspace and run `python3 verify-mp4.py`. The artifact hash is a one-run receipt, not a cross-version deterministic assertion.

```python
import json,subprocess,math,array,hashlib,pathlib
p=pathlib.Path("candidate.mp4")
q=json.loads(subprocess.check_output(["/opt/homebrew/bin/ffprobe","-v","error","-count_frames","-show_streams","-show_format","-of","json",str(p)]))
streams=[{k:s.get(k) for k in ["codec_name","codec_type","sample_rate","channels","width","height","start_time","duration","nb_read_frames","nb_frames","r_frame_rate"]} for s in q["streams"]]
out=subprocess.check_output(["/opt/homebrew/bin/ffmpeg","-v","error","-i",str(p),"-map","0:a:0","-f","f32le","-acodec","pcm_f32le","-"])
a=array.array("f",out); n=len(a)//2
def energy(t0,t1,ch):
 j,k=round(t0*48000),min(round(t1*48000),n)
 return math.sqrt(sum(a[i*2+ch]**2 for i in range(j,k))/(k-j))
markers=[]
for t in [.98,37.85,73.38]:
 left,right=energy(t+.025,t+.225,0),energy(t+.025,t+.225,1)
 active=[w/50 for w in range(round((t-.2)*50),round((t+.5)*50)) if energy(w/50,(w+1)/50,0)>=.02]
 markers.append({"expectedStart":t,"expectedEnd":t+.25,"observedWindowStart":min(active) if active else None,"observedWindowEnd":max(active)+.02 if active else None,"leftRms":left,"rightRms":right,"leftRightRatio":left/right if right else None})
silent=[{"start":s,"end":e,"rmsL":energy(s,e,0),"rmsR":energy(s,e,1)} for s,e in [(0,.5),(2,5),(30,32),(40,42),(74,75)]]
vp=json.loads(subprocess.check_output(["/opt/homebrew/bin/ffprobe","-v","error","-select_streams","v:0","-show_entries","frame=best_effort_timestamp_time","-of","json",str(p)]))
pts=[float(f["best_effort_timestamp_time"]) for f in vp["frames"]]
err=max(abs(t-i/30) for i,t in enumerate(pts))
result={"fileBytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"formatDuration":q["format"]["duration"],"streams":streams,"decodedPcmFrames":n,"markers":markers,"silentRanges":silent,"videoPtsCount":len(pts),"videoPtsMaxErrorSec":err,"videoPtsStrictlyIncreasing":all(a<b for a,b in zip(pts,pts[1:]))}
print(json.dumps(result,indent=2))
assert len(pts)==2250 and err<1e-5 and result["videoPtsStrictlyIncreasing"]
assert all(abs(m["observedWindowStart"]-m["expectedStart"])<=.04 and abs(m["observedWindowEnd"]-m["expectedEnd"])<=.04 for m in markers)
assert .9<markers[0]["leftRightRatio"]<1.1 and .9<markers[2]["leftRightRatio"]<1.1 and markers[1]["leftRightRatio"]>4
assert max(max(x["rmsL"],x["rmsR"]) for x in silent)<.002
```
