# Opt-in authored WAV export audio windows

Current direct browser export uses the existing shared frame/sample clock and mux. A previous bounded audio option windows the mixed output but still calls full-file `decodeAudioData(await file.arrayBuffer())`. This candidate adds an explicit programmatic `exportVideo({...options, boundedWavAudio:true})` option to use the existing authored PCM16 RIFF reader instead. It is not enabled by the editor or any existing default. The direct browser limit remains 120 seconds; this is not ten-minute delivery.

**Supported:** authored 48 kHz PCM16 mono/stereo RIFF WAV, existing integer clip start/offset/duration/gain, explicit silent pictures, same source Blob reused across clips. Each output block uses at most 48,000 sample frames and existing bounded reader checks; the encoder consumes ordinary stereo AudioBuffer blocks on the existing video progress coordination. Existing `boundedAudio` and normal export are unchanged. Unsupported WAV headers, source-audio video, motion sound, missing assets, bad trims and cancellation are rejected, not silently converted to silence or fallback. Source PCM bytes are not all materialized on the candidate path. The mux and output target can still consume memory; no claim of globally bounded browser export.

## Scoped verification

Run:
```sh
node --check src/export.js
node --check src/audio-wav-window.mjs
node --test tests/native-wav-export-plan.integration.mjs
```

Actual Node 24.24.0 and FFmpeg 7.1.6 execution: three targeted tests passed. Synthetic public nonmusic pulses in a 75-second mono and 2-second stereo source are mixed over a 2.1-second timeline, across the 1-second window boundaries. All 201,600 stereo samples match the existing mixer fed independently FFmpeg-decoded source PCM exactly, including overlap, gain, duplicate Blob and silence. Mono source 7,200,044 bytes, 96,044 source bytes read; stereo 384,044 bytes, 192,044 source bytes read; no full Blob read. Unsupported input and in-flight cancellation produce no false PCM. These are sample-accurate helper results, **not actual encoded WebCodecs output or hardware sound**.

## Independent actual browser and emitted media acceptance

A second scoped verification used the exact candidate `58fbac8513d4755507bf2f379e69edc3c567c360` (unchanged product source blobs: `src/export.js` `0a6518105aa56525363c29815f91cfd1217770b5`, `src/audio-wav-window.mjs` `d23e47022d1775facdab53572f671f8a1a3d66e7`). Existing Mac Chrome 159.0.8154.58 with Chromium sandbox, Playwright 1.66.0, Node 22.23.2 and mediabunny 1.66.7 produced actual WebM VP9+Opus, 320×180 at 30fps from the same self-authored synthetic nonmusic source and 2.1-second timeline. No external requests or browser page errors, no hardware playback.

| Actual emitted/readback observation | Opt-in WAV | Existing legacy |
|---|---:|---:|
| File bytes | 40,418 | 40,418 |
| Video frames/packets | 63/63 | 63/63 |
| Audio packets | 106 | 106 |
| Audio clock/channels | 48k/stereo | 48k/stereo |
| Container duration (incl encoder padding) | 2.120s | 2.120s |
| Decoded stereo samples | 202,896 | 202,896 |
| Observed elapsed (single trial) | 388.2ms | 272.5ms |

Separate FFmpeg 8.1.2 decoded both actual outputs. Per-stream packet PTS match exactly and are monotonic (video 0 through 2.067s; Opus −0.007 through 2.093s, 312-sample pre-skip). The first nonzero audio frame at a 0.005 threshold is 16,791 in both. Decoded float32 difference RMSE 0.000030582830641104835, correlation 0.9999960406773941, max absolute difference 0.0007327068597078323. These are lossy codec-domain measurements, not bit-identical PCM claims. Candidate source reads remain 96,044/7,200,044 mono bytes and 192,044/384,044 stereo bytes, zero full source reads. The unsupported 44.1kHz PCM and nonzero video original source are rejected, as is cancellation on the first draw. No claim of speed or RSS improvement from one slower opt-in trial; only actual source-read reduction and this scoped output consistency.

Actual artifact SHA256 (not checked into Git): opt-in `83833dc29e7e2fbbacfbf46fb0e8a1fe46ad98fa89408a08db2b654f419336ec`, legacy `60ca439c932c5a37e37016bc8a3e692f64956802e446dbb695ae4614deafa5ba`. The outputs and actual harness bytes were additionally read back without rerendering.

### Reproduce the independent browser probe

Use a disposable working directory/check-out of the exact source, with the existing project runtime dependencies available. Place an isolated `test.html` with content `<!doctype html><meta charset="utf-8"><title>Scoped WAV export test</title>` in that disposable root (not the application entry point); copy the following harness as `test.mjs` and run `node test.mjs` from the disposable root. The test server binds loopback, aborts external requests, and browser runs with the native sandbox. Only existing local Chrome is used; substitute a supported locally installed executable path if necessary, never disable the sandbox. Actual harness SHA256 `97d243a850e2182f11fffed1ff9ae38bb6280fe5e3feb7cb1bf7d89cbe5718eb` (original bytes before Markdown fence; no final line break). Extracted code below is the actual tested harness, not an additional executed test.

```js
import { createServer } from 'vite';
import { chromium } from 'playwright';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({root:process.cwd(),cacheDir:process.cwd()+'/.vite',configFile:false,server:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'});let browser;
try{
await server.listen();const u='http://127.0.0.1:'+server.httpServer.address().port;
browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const context=await browser.newContext({acceptDownloads:true}); const external=[],errors=[];
await context.route('**/*',r=>{const url=r.request().url();if(url.startsWith(u+'/')||url.startsWith('blob:')||url.startsWith('data:'))return r.continue();external.push(new URL(url).origin);return r.abort()});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(u+'/test.html');
const r=await page.evaluate(async()=>{
 const {exportVideo}=await import('/src/export.js');
 const SR=48000;
 const wav=(channels,frames,rate=SR)=>{const b=new Uint8Array(44+frames*channels*2),d=new DataView(b.buffer);const tag=(at,s)=>[...s].forEach((ch,i)=>b[at+i]=ch.charCodeAt(0));tag(0,'RIFF');d.setUint32(4,b.length-8,true);tag(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,rate,true);d.setUint32(28,rate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,b.length-44,true);return {b,d}};
 const {b:raw,d}=wav(1,75*SR),{b:st,d:sd}=wav(2,2*SR);
 for(let i=0;i<SR;i+=211)d.setInt16(44+(73*SR+i)*2,i%2?4096:-8192,true);
 for(let i=0;i<SR;i+=199){sd.setInt16(44+i*4,8192,true);sd.setInt16(46+i*4,-4096,true)}
 class MeasuredBlob extends Blob{calls=[];fullReads=0; slice(a,b){this.calls.push([a,b]);return super.slice(a,b)} async arrayBuffer(){this.fullReads++;return super.arrayBuffer()}}
 const mono=new MeasuredBlob([raw],{type:'audio/wav'}),stereo=new MeasuredBlob([st],{type:'audio/wav'});
 const clip=(asset,start,offset,duration,gain)=>({kind:'audio',asset,start,offset,duration,gain});
 const clips=[clip('long',.35,73,1,.5),clip('alias',.35,73,1,.25),clip('stereo',.9,0,1,1)];
 const assets=new Map([['long',{file:mono}],['alias',{file:mono}],['stereo',{file:stereo}]]);
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;const ctx=canvas.getContext('2d');const draw=async t=>{ctx.fillStyle='#234568';ctx.fillRect(0,0,320,180);ctx.fillStyle='#ffbd32';ctx.fillRect(t*80,30,15,15)};
 const args={format:'webm',canvas,draw,duration:2.1,fps:30,clips,assets,progress:()=>{}};
 const t0=performance.now(),candidate=await exportVideo({...args,boundedWavAudio:true}),t1=performance.now();
 const candidateReads={mono:mono.calls.reduce((n,[a,z])=>n+z-a,0),stereo:stereo.calls.reduce((n,[a,z])=>n+z-a,0),full:mono.fullReads+stereo.fullReads};
 const legacy=await exportVideo(args),t2=performance.now();
 const b64=async b=>{const x=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<x.length;i+=8192)s+=String.fromCharCode(...x.subarray(i,i+8192));return btoa(s)};
 const unsupported=async(clips,assets,extra={})=>{try{await exportVideo({...args,clips,assets,boundedWavAudio:true,...extra});return 'UNEXPECTED_SUCCESS'}catch(e){return e.message}};
 const invalid=await unsupported([clip('bad',0,0,1,1)],new Map([['bad',{file:new Blob([wav(1,SR,44100).b])}]]));
 const video=await unsupported([{kind:'video',sourceAudio:true,gain:1}],new Map());
 const controller=new AbortController(),cancel=await unsupported(clips,assets,{signal:controller.signal,draw:async()=>controller.abort()});
 return {candidate:await b64(candidate.blob),legacy:await b64(legacy.blob),profile:candidate.profile,legacyProfile:legacy.profile,candidateReads,candidateMs:t1-t0,legacyMs:t2-t1,invalid,video,cancel};
 });
 assert.equal(r.candidateReads.full,0);assert.equal(r.candidateReads.mono,96044);assert.equal(r.candidateReads.stereo,192044);assert.match(r.invalid,/Unsupported WAV PCM/);assert.match(r.video,/WAV 分块混音/);assert.match(r.cancel,/取消|Cancelled/);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 await writeFile('candidate.webm',Buffer.from(r.candidate,'base64'));await writeFile('legacy.webm',Buffer.from(r.legacy,'base64'));delete r.candidate;delete r.legacy;console.log(JSON.stringify({...r,browser:browser.version(),external,errors}));
}finally{await browser?.close();await server.close()}
```

Independent output inspection (repeat only when validating a changed candidate or obtaining new evidence, not for the sake of repeating this test):

```sh
ffprobe -v error -count_frames -count_packets -show_entries stream=codec_name,codec_type,width,height,avg_frame_rate,sample_rate,channels,nb_read_frames,nb_read_packets,start_time,duration:format=duration -of json candidate.webm
ffprobe -v error -show_packets -show_entries packet=stream_index,pts_time,duration_time -of json candidate.webm
ffmpeg -v error -i candidate.webm -map 0:a:0 -f f32le -acodec pcm_f32le pipe:1
```

Use the same commands on legacy output; decode the little-endian float32 streams, compare equal-length interleaved samples and stream-specific PTS in order. RMSE is the square root of mean squared difference; correlation here is uncentered normalized dot product; onset index is first absolute sample above 0.005 divided by 2 (stereo frame). No binary outputs are committed.

## Exit / next acceptance

Actual short WebM integration passed as described, replacing the earlier cloud-runtime-specific browser HOLD only for this scope. Ready for review as explicit opt-in; preserve existing defaults and limit. MP4/AAC, broader browser compatibility, OPFS destination, prolonged workloads, renderer resilience, all unsupported source combinations, actual acoustic playback and ten-minute export remain unverified for this new path. Further work should use the now-established evidence and test only the changed/required boundary; no repeat encode of the accepted 75-second caption-only fixture or unnecessary 600-second render. Do not automatically promote the option based on read savings alone.
