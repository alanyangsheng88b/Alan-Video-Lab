// Reproducible authoring. Voice model, soundtrack and artifacts are local inputs.
// Do not include any media or the user's model in the public checkout.
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {stockVoice,prepareStockSpeech,masterStockVoice} from './mandarin-voice.mjs';
import {checkTimeline,checkWav} from './stage-private-sample.mjs';
import {buildScultaScene} from '../src/sculta-scene.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {authorMotion,initialMotion} from '../src/motion-controller.mjs';

const shots=[
 {title:'外观 · 封装',say:'今天拆开功率管，先看外壳和三根引脚。',gesture:'wave',mode:'assembled',target:'body',
  labels:[['body','塑封外壳']],cam:[[.75,1.9,8.8],[.45,1.92,8.15]],gaze:.7},
 {title:'剖切 · 芯片',say:'剖开塑封，蓝色方块就是硅芯片。',gesture:'point',mode:'section',target:'die',
  labels:[['die','硅芯片']],cam:[[3.25,2.1,7.95],[3.65,2.05,7.55]],gaze:.58},
 {title:'拆解 · 散热片',say:'背面的金属片，把芯片的热量带出去。',gesture:'explain',mode:'exploded',target:'tab',
  labels:[['tab','金属散热片']],cam:[[2.1,2.04,8.8],[2.8,2.28,9.15]],gaze:.6},
 {title:'拆解 · 三根引脚',say:'栅极控制通断，正向电流由漏极到源极。',gesture:'point',mode:'exploded',target:'gate',
  labels:[['drain','三根引脚 · G / D / S']],cam:[[.15,1.75,8.65],[.35,1.88,9.15]],gaze:.63},
 {title:'回装 · 教学示意',say:'装回去。尺寸和脚位，以器件手册为准。',gesture:'show',mode:'assembled',target:'body',
  labels:[['body','结构示意 · 非制造尺寸']],cam:[[.3,1.93,8.6],[.45,1.9,8.95]],gaze:.72}
];
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const rate=48000,duration=30,span=6,leadIn=.28;
const sha=b=>createHash('sha256').update(b).digest('hex');
const num=x=>Math.round(x*100000)/100000;
const shift=(a,b)=>a.map((x,i)=>num(x+b[i]));
const ok=(c,m)=>{if(!c)throw Error(m);};
function run(args,input){
 const p=spawnSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error',...args],{input,maxBuffer:20<<20,timeout:60000});
 if(p.error||p.status!==0)throw Error('FFmpeg failed: '+(p.error?.message??p.stderr.toString().slice(-400)));
 return p.stdout;
}
function wav(raw,channels){
 const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(raw.length+36,4);h.write('WAVEfmt ',8);
 h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(channels,22);h.writeUInt32LE(rate,24);
 h.writeUInt32LE(rate*channels*2,28);h.writeUInt16LE(channels*2,32);h.writeUInt16LE(16,34);
 h.write('data',36);h.writeUInt32LE(raw.length,40);return Buffer.concat([h,raw]);
}
function translated(base,shot,index){
 const scene=structuredClone(base), δ=[1.38,1.48,.05], partId=new Set(scene.objects.map(o=>o.id));
 for(const o of scene.objects)o.position=shift(o.position,δ);
 scene.duration=span;
 scene.title='科学 CAD '+shot.title;scene.review=[...scene.review,'教学灯光、部件站位和爆炸偏移只影响演示。'];
 scene.captions=[];scene.labels=shot.labels.map(([object,text])=>({object,text}));
 const target=index===3?[.36,1.05,.04]:[.36,1.37,.04];
 scene.camera={position:shot.cam[0],target,fov:37};
 const tracks=[];
 for(const t of scene.tracks){
  if(!partId.has(t.object)||shot.mode!=='exploded'||t.property!=='position')continue;
  const initial=t.keys[0].value;
  const expanded=t.keys.reduce((far,k)=>Math.hypot(...k.value.map((v,i)=>v-initial[i]))>
   Math.hypot(...far.map((v,i)=>v-initial[i]))?k.value:far,initial);
  ok(Math.hypot(...expanded.map((v,i)=>v-initial[i]))>.1,'教学爆炸轨没有真实部件位移');
  // Return exactly to assembled geometry before the final camera.
  const points=index===2?[[0,initial],[.65,initial],[3,expanded],[6,expanded]]
    :[[0,expanded],[3.85,expanded],[6,initial]];
  tracks.push({...t,keys:points.map(([time,v])=>({time,value:shift(v,δ),ease:'smooth'}))});
 }
 tracks.push({object:'@camera',property:'position',keys:[
  {time:0,value:shot.cam[0],ease:'smooth'},{time:span,value:shot.cam[1],ease:'smooth'}
 ]});
 scene.tracks=tracks;
 if(shot.mode==='section'){
  const cut=structuredClone(base.cinema.section);cut.keys=[{time:0,value:0},{time:.55,value:0},{time:3.1,value:.56},{time:6,value:.56}];
  scene.cinema.section=cut;
 }else delete scene.cinema.section;
 return validateScene(scene);
}
function performer(base,shot,index,timing){
 const o=base.objects.find(p=>p.id===shot.target);
 const anchor=[-1.57,.02,.27],target=o.position.slice();
 // Point toward the selected component, never pretend to touch it.
 target[0]-=.22;target[2]+=.24;
 const yaw=index===1||index===3?.33:.18;
 const start={...initialMotion(),position:anchor,yaw};
 const guide={id:'pointTarget',name:'讲解视线/指向目标',shape:'sphere',
   position:target,scale:[.04,.04,.04],opacity:0,rotation:[0,0,0],color:'#8fddff',metalness:0,roughness:.7};
 const align=keys=>{
  const result=keys.filter(k=>k.time<5.7).map(k=>({...k,time:num(k.time+leadIn)}));
  if(result[0].time>0)result.unshift({time:0,value:result[0].value});
  const last=keys.at(-1);
  if(result.at(-1).time<6)result.push({time:6,value:last.value});
  return result;
 };
 return validateScene({
  version:2,title:'Alan · '+shot.title,duration:span,background:base.background,camera:base.camera,
  objects:[guide],tracks:[],captions:[],signals:[],labels:[],review:['视线、表情与真实同次 Kokoro 语音时序配合，不是录音级别的人声音素强制对齐。'],
  presenter:{asset:'alan-original',position:anchor,height:2.8,yaw,target:guide.id,
   take:authorMotion(shot.gesture,{duration:span,speed:.74,start}),blendDuration:.35,
   face:{blink:true,gaze:shot.gaze,expression:index===0||index===4?'happy':'neutral',
    controls:{browInnerUp:[{time:0,value:.03},{time:1.2,value:index%2?.21:.15},{time:2.55,value:.04},{time:6,value:.03}]},
    speech:align(timing.speech),visemes:align(timing.visemes)}}
 });
}
async function generate(buildDir,modelDir,score){
 const out=resolve(buildDir);const parent=await realpath(dirname(out));const rel=relative(root,out);
 ok(parent===dirname(out)&&(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel)),'输出须在仓库外的本机新目录');
 await mkdir(out,{mode:0o700});
 const speechDir=join(out,'voice-tokens');await mkdir(speechDir,{mode:0o700});
 const source=JSON.parse(await readFile(join(root,'public/sculta-examples/mosfet.json'),'utf8'));
 const template=await buildScultaScene(source,{mode:'demo'});
 const voice=stockVoice('kokoro',{ALAN_VOICE_MODEL_DIR:resolve(modelDir),ALAN_VOICE_TIMING:'native',ALAN_VOICE_SPEED:'1.06'});
 const cue=shots.map(c=>({text:c.say,start:0,end:5.7}));
 const speech=await prepareStockSpeech(voice,cue,speechDir);
 const timeline=Buffer.alloc(rate*duration*2),story=[];
 for(const [i,shot] of shots.entries()){
  const start=i*span, scene=translated(template,shot,i);
  const chunk=run(['-i',join(speechDir,i+'.wav'),'-ar',String(rate),'-ac','1','-f','s16le','pipe:1']);
  ok(chunk.length<=(span-leadIn)*rate*2&&chunk.length>rate*2,'配音超出分镜');
  chunk.copy(timeline,Math.round((start+leadIn)*rate)*2);
  story.push(
   {id:'cad-pro-base-'+(i+1),track:1,kind:'scene',scene:'generated',name:shot.title,start,duration:span,offset:0,ir:scene},
   {id:'cad-pro-alan-'+(i+1),track:7,kind:'scene',scene:'generated',name:'大A · '+shot.title,start,duration:span,offset:0,ir:performer(scene,shot,i,speech[i].keys)},
   {id:'cad-pro-caption-'+(i+1),track:4,kind:'text',name:'科普字幕',text:shot.say,start,duration:span,offset:0}
  );
 }
 const mastered=masterStockVoice(timeline);
 const narration=wav(mastered.pcm,1);
 await writeFile(join(out,'02-Mandarin.wav'),narration,{mode:0o600,flag:'wx'});
 const background=run(['-i',resolve(score),'-af','apad,atrim=duration=30,loudnorm=I=-31:TP=-8:LRA=9','-ac','2','-ar','48000','-t','30','-f','s16le','pipe:1']);
 ok(background.length===duration*rate*4,'配乐长度不精确');
 // Keep the bed independently editable and gently reduce it when voice is audible.
 for(let i=0;i<duration*rate;i++){
  const j=i%(span*rate), index=Math.floor(i/(span*rate));
  const t=j/rate-leadIn, tail=speech[index].seconds-t;
  const duck=Math.min(1,Math.max(0,t/.12),Math.max(0,tail/.18));
  const gain=1-(1-.55)*duck;
  for(const c of [0,1]){const at=4*i+2*c;background.writeInt16LE(Math.round(background.readInt16LE(at)*gain),at);}
 }
 const bed=wav(background,2);
 await writeFile(join(out,'03-Music.wav'),bed,{mode:0o600,flag:'wx'});
 const project=Buffer.from(JSON.stringify({title:'大A科学 CAD · 功率管结构',ratio:'16:9',fps:30,duration,clips:story}));
 checkTimeline(project);checkWav(narration,1,duration);checkWav(bed,2,duration);
 await writeFile(join(out,'01-CAD-Pro-30s.json'),project,{mode:0o600,flag:'wx'});
 const evidence={duration,voice:voice.label,shots:shots.map((s,i)=>({title:s.title,mode:s.mode,
  speechSeconds:num(speech[i].seconds),pcmSha256:speech[i].pcmSha256})),mastered:{lufs:mastered.lufs,peak:mastered.peak},
  hashes:{project:sha(project),voice:sha(narration),music:sha(bed),mesh:source.files.glb.sha256}};
 await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify(evidence));
}

if(process.argv.length!==5)throw Error('Usage: node server/build-cad-pro-lesson.mjs NEW_OUTPUT_DIR LOCAL_KOKORO_MODEL_DIR LOCAL_LICENSED_SCORE');
await generate(...process.argv.slice(2));
