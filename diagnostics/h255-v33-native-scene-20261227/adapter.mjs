// Narrow CPU flat diagnostic preview, not full V33 browser render.
import {validateScene,evaluateFrame} from './src/scene-ir.mjs';
import {readFileSync,statSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const W=320,H=180,FPS=30;
const need=(ok,why)=>{if(!ok)throw Error(why)};
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
function admit(raw){
 const ir=validateScene(raw);
 need(ir.version===1&&ir.duration===1&&ir.objects.length===1&&ir.tracks.length===1,'SUBSET_SCHEMA');
 need(same(ir.camera.position,[0,0,7])&&same(ir.camera.target,[0,0,0])&&ir.camera.fov===40,'SUBSET_CAMERA');
 need(ir.captions.length===0&&ir.signals.length===0&&ir.labels.length===0,'SUBSET_TEXT_SIGNALS');
 const o=ir.objects[0],tr=ir.tracks[0];
 need(o.shape==='box'&&same(o.rotation,[0,0,0])&&same(o.scale,[1,1,1])&&o.opacity===1&&o.metalness===0&&o.roughness===1,'SUBSET_GEOMETRY_MATERIAL');
 need(tr.object===o.id&&tr.property==='position'&&tr.keys.length===2&&tr.keys[0].time===0&&tr.keys[1].time===1,'SUBSET_TRACK');
 need(tr.keys.every(k=>Array.isArray(k.value)&&Math.abs(k.value[0])<=1.5&&k.value[1]===0&&k.value[2]===0&&!k.ease&&!k.axisBezier&&!k.bezier),'SUBSET_POSITION');
 need(same(o.position,tr.keys[0].value),'SUBSET_INITIAL_POSE');
 return ir;
}
const color=s=>[1,3,5].map(i=>Number.parseInt(s.slice(i,i+2),16));
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(points){
 const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const h=[]; for(const q of p){while(h.length>=2&&cross(h.at(-2),h.at(-1),q)<=0)h.pop();h.push(q)}
 const l=h.length; for(let i=p.length-2;i>=0;i--){const q=p[i];while(h.length>l&&cross(h.at(-2),h.at(-1),q)<=0)h.pop();h.push(q)}
 h.pop();return h;
}
function renderFrame(ir,t){
 const pose=evaluateFrame(ir,t).poses.get(ir.objects[0].id);
 need(pose&&same(pose.rotation,[0,0,0])&&same(pose.scale,[1,1,1])&&pose.opacity===1,'POSE_UNSUPPORTED');
 const f=H/2/Math.tan(ir.camera.fov*Math.PI/360),points=[];
 for(const dx of [-.5,.5])for(const dy of [-.5,.5])for(const dz of [-.5,.5]){
  const [x,y,z]=pose.position;const distance=7-(z+dz);need(distance>.05,'NEAR_CLIP');
  points.push([W/2+(x+dx)*f/distance,H/2-(y+dy)*f/distance]);
 }
 const poly=hull(points),buf=Buffer.alloc(W*H*3),bg=color(ir.background),fg=color(ir.objects[0].color);
 buf.fill(Buffer.from(bg));
 let minX=W,maxX=-1,minY=H,maxY=-1,covered=0;
 // Flat unlit projected convex silhouette of one unit box only; not PBR/Three visual equivalence.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const inside=poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],[x+.5,y+.5])>=-1e-8);
  if(inside){const i=(y*W+x)*3;buf[i]=fg[0];buf[i+1]=fg[1];buf[i+2]=fg[2];minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);covered++}
 }
 need(covered>0&&covered<W*H,'COVERAGE');
 return {buf,pose:pose.position,bounds:[minX,minY,maxX,maxY],covered};
}
const sha=b=>createHash('sha256').update(b).digest('hex');
function sync(argv,opts={}){
 const r=spawnSync(argv[0],argv.slice(1),{maxBuffer:32*1024*1024,timeout:20000,...opts});
 need(r.status===0&&!r.error,'CLI_'+String(r.status)+' '+String(r.stderr??'').slice(-300));return r.stdout;
}
async function main(){
 const raw=JSON.parse(readFileSync('./fixture.json','utf8'));const ir=admit(raw);
 const negatives=[x=>x.objects[0].shape='sphere',x=>x.camera.position[0]=1,x=>x.captions.push({start:0,end:1,text:'not supported'}),x=>x.objects[0].opacity=.5,x=>x.objects[0].script='not allowed'];
 let rejected=0;
 for(const mutate of negatives){const bad=structuredClone(raw);mutate(bad);try{admit(bad)}catch{rejected++}}
 need(rejected===negatives.length,'NEGATIVE_ADMISSION');
 const samples=[0,.5,1].map(t=>({t,x:evaluateFrame(ir,t).poses.get(ir.objects[0].id).position[0]}));
 need(same(samples.map(q=>q.x),[-1,0,1]),'AUTHORITATIVE_POSE');
 const out='preview.mp4';let renderMs=0,wall=performance.now(),frames=[];
 const proc=spawn('/usr/bin/ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-f','rawvideo','-pix_fmt','rgb24','-video_size','320x180','-framerate','30','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-g','30','-bf','0','-threads','4','-video_track_timescale','30000','-movflags','+faststart','-n',out],{stdio:['pipe','ignore','pipe']});
 const error=[];proc.stderr.on('data',b=>{if(error.length<4)error.push(b)});let exit=once(proc,'close');
 try {for(let i=0;i<FPS;i++){const start=performance.now(),f=renderFrame(ir,i/FPS);renderMs+=performance.now()-start;frames.push({pose:f.pose,bounds:f.bounds,covered:f.covered});if(!proc.stdin.write(f.buf))await once(proc.stdin,'drain')}proc.stdin.end();let [status]=await exit;need(status===0,'ENCODE_EXIT '+Buffer.concat(error).toString().slice(-300))}
 finally{if(proc.exitCode===null)proc.kill()}
 wall=performance.now()-wall;
 const prob=JSON.parse(sync(['/usr/bin/ffprobe','-v','error','-show_streams','-show_format','-of','json',out]));
 need(prob.streams.length===1&&prob.streams[0].codec_name==='h264'&&prob.streams[0].time_base==='1/30000'&&Number(prob.streams[0].nb_frames)===FPS&&Number(prob.streams[0].duration)===1,'METADATA');
 const pts=JSON.parse(sync(['/usr/bin/ffprobe','-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=pts','-of','json',out])).frames.map(x=>x.pts);
 need(same(pts,Array.from({length:FPS},(_,i)=>i*1000)),'PTS');
 const data=sync(['/usr/bin/ffmpeg','-hide_banner','-loglevel','error','-nostdin','-i',out,'-f','rawvideo','-pix_fmt','rgb24','-threads','2','pipe:1']);
 need(data.length===W*H*3*FPS,'DECODE_LENGTH');
 let maxBoundsError=0;
 for(let i=0;i<FPS;i++){
  const b=data.subarray(i*W*H*3,(i+1)*W*H*3);let minX=W,maxX=-1,minY=H,maxY=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const off=(y*W+x)*3;if(b[off+1]>b[off]+35&&b[off+1]>b[off+2]+25&&b[off+1]>120){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}}
  need(maxX>=minX&&maxY>=minY,'DECODE_COLOR_MARKER');
  const err=Math.max(...[minX,minY,maxX,maxY].map((x,j)=>Math.abs(x-frames[i].bounds[j])));maxBoundsError=Math.max(maxBoundsError,err);need(err<=3,'DECODE_GEOMETRY_BOUNDS');
 }
 console.log(JSON.stringify({status:'PASS',sceneAuthority:'exact V33 validateScene/evaluateFrame',subset:'one box, fixed perspective front view, flat projected silhouette, silent',samples,negativeRejected:rejected,frameCount:FPS,ptsExact:true,decodedGeometryBoundsVerified:FPS,maxBoundsErrorPixels:maxBoundsError,firstBounds:frames[0].bounds,midBounds:frames[15].bounds,lastBounds:frames[29].bounds,renderMs,streamEncodeWallMs:wall,outputBytes:statSync(out).size,outputSha256:sha(readFileSync(out)),duration:1,browser:false,gpu:false,privateData:false,actualSound:false,fullV33Quality:false}));
}
await main();