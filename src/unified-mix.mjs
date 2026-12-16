// Authored in ordinary SceneIR seconds. No rendered frames or external services.
import {createMotionScene, nativeVoiceAsset} from './motion-studio-project.mjs';
import {motionLayer} from './alan-motion.mjs';
import {validateScene} from './scene-ir.mjs';
import {buildScultaScene} from './sculta-scene.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {createScienceFilm} from './science-film.mjs';
import {applyCinematicSet} from './cinematic-sets.mjs';
import {visemeTimeline} from './facial-rig.mjs';

const cut=72/30, end=6;
const lines=['这是氮化镓晶体管','栅极电压控制沟道导通'];
const keys=pairs=>pairs.map(([time,value])=>({time,value,ease:'smooth'}));
const track=(object,property,pairs)=>({object,property,keys:keys(pairs)});
const position=(object,pairs)=>track(object,'position',pairs);

// Measured on native-motion-gan.mp3: mono 48 kHz s16le RMS in 1600-sample bins.
// Characters are estimated within the two spoken phrases, not forced alignment.
const rms=[0,90,148,1323,1337,4259,5420,3884,3233,287,652,564,3219,4300,3455,2765,77,3801,7355,5972,3096,2117,2045,811,239,329,436,1920,4538,6895,7238,5867,3341,111,207,404,2819,4765,5845,3389,116,225,397,4454,7070,3301,2093,1883,743,542,1355,4453,4602,3668,2099,84,931,2163,4210,6108,5634,4170,2994,2049,1952,1506,697,0,0,0,0,0,0,0,94,158,1488,1402,3224,7398,7180,5579,3260,115,373,747,3755,4744,4009,2564,88,2741,5006,3958,2250,1871,1769,1179,1514,2995,4449,5309,4532,731,1095,860,4927,8964,9099,7386,2855,1912,1513,1478,57,1018,1514,2088,4779,3801,2667,1434,87,2888,5113,4247,2704,53,1399,8004,8433,6890,3793,215,5611,8094,7780,5512,565,654,3025,9520,8943,7520,2579,1884,1504,0];
function faceCue(){
 const speech=rms.map((v,i)=>({time:(i+.5)/30,value:v<260?0:Math.min(1,.14+Math.sqrt(v/9520))}));
 const edges=[[2,9,16,24,33,40,49,55,67],[75,83,89,96,103,113,121,126,132,137,147]];
 const intervals=lines.flatMap((line,i)=>[...line].map((text,j)=>({text,start:edges[i][j]/30,end:edges[i][j+1]/30})));
 return {blink:true,expression:'happy',gaze:.12,speech,visemes:visemeTimeline('',end,intervals)};
}

function presenter(p){
 const ir=presenterScene('point');
 const x=p?-.78:-2.3, y=p?-2.58:-1.36;
 const hand=(a,b,z)=>[x+a,y+b,z];
 ir.objects=ir.objects.filter(o=>o.id.endsWith('Target'));
 for(const o of ir.objects){
  o.opacity=0;
  o.position=o.id==='pointTarget'?hand(.65,.96,.23):hand(-.55,1.09,.3);
 }
 ir.tracks=[position('pointTarget',[[0,hand(.65,.96,.23)],[.98,hand(.93,p?1.99:1.55,.36)],
  [2.35,hand(.83,1.29,.21)],[3.32,hand(.91,p?2.03:1.67,.29)],
  [4.8,hand(.86,p?1.91:1.46,.33)],[end,hand(.61,1.05,.33)]])];
 Object.assign(ir.presenter,{position:[x,y,0],height:2.6,yaw:.2,speechAccent:.52,face:faceCue()});
 return validateScene({...ir,duration:end,title:'Alan · 指向讲解',captions:[],labels:[],
  review:['公开 Alan 骨骼角色；离线旁白振幅驱动，拼音口型时间为估计，非音素强制对齐。']});
}

function stage(ir,p,last){
 ir.captions=[];
 ir.cinema={studio:true,environment:.65,exposure:1.04,shadow:true};
 ir.camera=p?{position:[.26,.68,8.45],target:[0,0,0],fov:49}
  :{position:[1.15,1.24,7.65],target:[-.38,0,0],fov:32};
 ir.tracks.push(position('@camera',[[0,ir.camera.position],[ir.duration,last]]));
 const floor=presenterScene().objects[0];
 floor.position=[0,p?-2.66:-1.44,0]; floor.scale=[10,.16,4];
 ir.objects.push(floor);
 const studio=applyCinematicSet(ir,'studio');
 // Keep the decorative light stands outside the camera gate throughout the move.
 studio.objects=studio.objects.filter(o=>!/^cineSet_studio_(left|right)(Soft|Hood)$/.test(o.id));
 return validateScene(studio);
}

async function packageShot(packet,p,signal){
 const ir=await buildScultaScene(packet,{mode:'assembled',view:'hybrid',aspect:p?9/16:16/9,signal});
 if(ir.cad?.sculta?.template!=='gan')throw Error('需要 GaN 封装组件');
 ir.duration=cut;
 ir.title='01 / GaN 封装';
 for(const o of ir.objects){
  o.position[0]+=p?0:.78;
  o.position[1]+=p?1.24:-.15;
 }
 const [x,y,z]=ir.objects.find(o=>o.id==='clip').position;
 ir.tracks=[position('clip',[[0,[x,y,z]],[.46,[x,y,z]],[1.75,[x+.61,y+.39,z+.37]]]),
  track('clip','rotation',[[0,[0,0,0]],[.46,[0,0,0]],[1.75,[.03,.97,0]]]),
  track('clip','opacity',[[0,1],[.98,1],[1.75,.71]]),
  track('body','opacity',[[0,1],[.48,1],[1.67,.31]])];
 return stage(ir,p,p?[1.7,1.22,8.25]:[-.44,.67,7.3]);
}

function channelShot(p,ratio){
 const ir=createScienceFilm('GaN',{duration:end,ratio}).clips[0].ir;
 ir.duration=end-cut;
 ir.title='02 / 栅下通道';
 ir.tracks=[];ir.signals=[];
 ir.electrical.signalLayout='presenter';
 ir.electrical.gate=[{time:0,value:0},{time:1.14,value:0},{time:1.62,value:1},{time:ir.duration,value:1}];
 ir.labels=ir.labels.filter(l=>l.object==='gate'||p&&['source','drain'].includes(l.object));
 // Scale in local coordinates, preserving the physical carrier paths and gate range.
 const stand=presenterScene().objects[0];
 Object.assign(stand,{id:'pedestal',name:'截面展示支座',position:p?[0,.83,0]:[.82,-.47,0],scale:[.415,.415,.415]});
 for(const o of ir.objects){o.parent=stand.id;o.position[1]+=1.54}
 ir.objects.push(stand);
 return stage(ir,p,p?[-.45,1.86,8.35]:[-.3,1.31,7.3]);
}

function composition(orientation,p){
 const ir=createMotionScene('blank',orientation,true);
 ir.title='氮化镓 · 分镜标题与辉光';
 function title(id,text,sub,start,stop,color){
  return {...motionLayer('text',id),title:text,subtitle:sub,start,end:stop,color,
   x:p?0:.15,y:p?-.391:-.36,scale:p?.58:.48,speed:1.7,
   keys:[{time:stop-.45,opacity:1,ease:'smooth'},{time:stop,opacity:0}]};
 }
 ir.motion.layers=[
  {...motionLayer('particles','glow'),blend:'screen',opacity:.36,particleCount:42},
  title('packageTitle','氮化镓晶体管','GaN   /   POWER DEVICE',0,cut,'#8ae9fc'),
  title('gateTitle','栅极控制导通','GATE   /   CHANNEL',cut,end,'#ffd178')
 ];
 return validateScene(ir);
}

export async function createUnifiedMix(orientation='landscape',{packet,signal}={}){
 if(!['portrait','landscape'].includes(orientation))throw Error('不支持的画幅');
 const p=orientation==='portrait',ratio=p?'9:16':'16:9';
 if(!packet){
  const response=await fetch((import.meta.env?.BASE_URL??'/')+'sculta-examples/gan.json',{signal,mode:'same-origin',redirect:'error'});
  if(!response.ok)throw Error('无法读取内置 GaN 封装');
  packet=await response.json();
 }
 const scene=(ir,track,id,start=0)=>({id,kind:'scene',scene:'generated',track,name:ir.title,start,duration:ir.duration,offset:0,ir});
 const captions=lines.map((text,i)=>({id:'gan-line-'+i,kind:'text',track:4,name:'字幕 · '+text,text,start:i?cut:0,duration:i?end-cut:cut,offset:0}));
 return {motionProjectVersion:1,ratio,fps:30,clips:[
  scene(await packageShot(packet,p,signal),1,'gan-package'),
  scene(channelShot(p,ratio),1,'gan-channel',cut),
  scene(presenter(p),7,'alan-presenter'),
  scene(composition(orientation,p),2,'native-motion'),
  ...captions,
  {id:'gan-narration',kind:'audio',track:5,name:'GaN 短讲解 · 离线合成演示音',start:0,offset:0,duration:end,gain:.9,asset:nativeVoiceAsset}
 ]};
}
