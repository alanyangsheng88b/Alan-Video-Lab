// One catalogue for the picker, the preview, the guarded command and export.
// Thumbnails are offline renders of these sets. They never become scene content.
import {applyCinematicSet,cinematicSetOf} from './cinematic-sets.mjs';

export const MOTION_SCENES=Object.freeze([
 ['lab','电子实验室','lab','#061529'],
 ['studio','科技演播室','studio','#0a1533'],
 ['classroom','教学讲堂','classroom','#deb992'],
 ['electronics','芯片实验室','electronics','#100f25'],
 ['dark','深色简洁','background','#10284a'],
 ['light','浅色简洁','background','#e6ecf5'],
 ['custom','自定义背景','background','#245368']
].map(([id,label,category,color])=>Object.freeze({
 id,label,category,color,thumbnail:'/motion-scenes/'+id+'.webp'
})));
const cards=new Map(MOTION_SCENES.map(card=>[card.id,card]));

export function motionSceneId(ir){
 const set=cinematicSetOf(ir);
 if(set==='backdrop')return 'custom';
 if(set!=='solid')return set;
 return ['dark','light'].find(id=>cards.get(id).color===ir.background.toLowerCase())??'custom';
}

// A custom photo is a bounded, embedded Scene IR texture, never an external
// URL. Pass an already-decoded {color,image} from importTexture, or just a swatch.
export function applyMotionScene(ir,id,custom){
 const card=cards.get(id);
 if(!card)throw Error('未知的场景卡片');
 const {color=card.color,image}=(id!=='custom'||custom===undefined)?{}:
  typeof custom==='string'?{color:custom}:custom;
 const kind=card.category!=='background'?id:image!==undefined?'backdrop':'solid';
 return applyCinematicSet(ir,kind,{color,image,featured:true});
}

export function makeMotionScene(id='lab',custom,duration=4){
 if(!Number.isFinite(duration)||duration<=0||duration>60)throw Error('动作布景时长应在 0 到 60 秒之间');
 const light=id==='light'||id==='classroom';
 const stage={id:'lessonStage',name:'讲解台',shape:'box',position:[0,-.08,0],
  scale:[6.25,.16,2.82],rotation:[0,0,0],color:light?'#c2ad93':'#112d52',
  opacity:1,metalness:light?.14:.64,roughness:light?.55:.3,physical:{clearcoat:.32}};
 const target={id:'pointTarget',name:'指向目标',shape:'sphere',position:[1.15,1.95,.32],
  scale:[.06,.06,.06],rotation:[0,0,0],color:'#00f0ff',opacity:0,metalness:0,roughness:.65};
 return applyMotionScene({
  version:2,title:cards.get(id)?.label??'动作布景',duration:Math.max(1,duration),background:'#061529',
  camera:{position:[0,1.55,5.95],target:[0,1.47,0],fov:33,autoFocus:'@presenter'},
  cinema:{studio:true,environment:.62,exposure:1.04,shadow:true,focus:5.95,aperture:.22,
   vignette:.18,bloom:.16,fxaa:true,grade:.1,ssao:.27,lut:'neutral',batch:true},
  objects:[stage,target],tracks:[],captions:[],labels:[],signals:[],
  review:['演示布景为可编辑的三维示意，不代表器件工程尺寸。']
 },id,custom);
}
