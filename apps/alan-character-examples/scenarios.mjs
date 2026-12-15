// This is the Video Lab interchange adapter, not an import of its editor.
// SceneIR authoring and validation are pure; the runtime owns actual playback.
import {v11ActingScene} from '../../src/v11-acting.mjs';
import {validateScene} from '../../src/scene-ir.mjs';
import {RELEASE, QUALITIES, SLOTS} from '../../packages/alan-character-core/index.mjs';

export const shots = [
  {label:'开场挥手', action:'greet', face:'happy', intensity:.78},
  {label:'指向器件', action:'point', face:'curious', intensity:.68},
  {label:'总结讲解', action:'summarize', face:'smile', intensity:.88},
];
export const devices = [
  {label:'待机', pose:'attention', face:'neutral', intensity:1, detail:'等待连接', display:'—', color:'#b5c5d9'},
  {label:'上线', action:'greet', face:'happy', intensity:.85, detail:'连接成功', display:'24 °C', color:'#66e9df'},
  {label:'读数', action:'explain', face:'smile', intensity:.85, detail:'温度正常', display:'32 °C', color:'#8abaff'},
  {label:'高温', action:'point', face:'surprised', intensity:.8, detail:'温度告警', display:'72 °C', color:'#ffbd80'},
];
export const shotDuration=4, duration=shots.length*shotDuration;
export const melody=[60,64,67,71,69,67,64,62];
export const noteHz = midi => 440*2**((midi-69)/12);
export const appFromQuery = search=>{
  const app = new URLSearchParams(search).get('app');
  return ['airharp','iot'].includes(app) ? app : 'video';
};
const wardrobeKeys=SLOTS.map(slot=>slot.id);
export function inheritedLook(text) {
  // Retain the selected body and clothes, not the Studio's own motion, URL,
  // time, or camera. Never resolve remote content from browser storage.
  try{
    const data=JSON.parse(text);
    if(!QUALITIES.includes(data?.quality)||Object.keys(RELEASE).some(k=>data[k]!==RELEASE[k]))return null;
    const wardrobe={};
    for(const key of wardrobeKeys){
      const item=data.wardrobe?.[key];
      if([true,false,'studio'].includes(item))wardrobe[key]=item;
    }
    return {quality:data.quality,wardrobe};
  }catch{return null}
}
export function shotAt(t){
  const time = Number.isFinite(t)?Math.max(0,Math.min(t,duration)):0;
  const index = Math.min(Math.floor(time/shotDuration),shots.length-1);
  return {index,seconds:time-index*shotDuration};
}
export function beatAt(t){
  const beat=Number.isFinite(t)?Math.max(0,t):0;
  return {index:Math.floor(beat)%melody.length,phase:beat-Math.floor(beat),cycle:Math.floor(beat/melody.length)};
}

export function projectForVideoLab(look={}){
  const wardrobe = {};
  for(const key of wardrobeKeys){
    if(look[key]===false||look[key]==='off')wardrobe[key]='off';
    if(look[key]==='studio')wardrobe[key]='studio';
  }
  const clips=shots.map(({label,action,face,intensity},i)=>{
    const ir=v11ActingScene({action,duration:shotDuration,speed:1,loop:false});
    ir.presenter.wardrobe={...wardrobe};
    ir.presenter.face.clips=[{id:'sdk-face-'+i,preset:face,group:'all',start:0,
      duration:shotDuration,intensity,entry:0,exit:0}];
    return {id:'sdk-take-'+i,start:i*shotDuration,duration:shotDuration,offset:0,
      kind:'scene',scene:'generated',track:1,name:label,ir:validateScene(ir),
      speed:1,opacity:1,fadeIn:0,fadeOut:0,cameraZoom:1};
  });
  return {ratio:'16:9',fps:30,clips};
}

// The host can own its own sequencer without inheriting any editor UI.
export function cue(actor, item, loop=false){
  if(item.action)actor.playMotion(item.action,{loop,fade:0});
  else actor.setPose(item.pose);
  actor.setExpression(item.face,item.intensity);
}

// Run *after* the absolute SDK solve. Next seek reconstructs the canonical
// frame, so repeated seeking never accumulates rotations or edits the source.
export function pulseHands(actor, beat){
  actor.seek((beat.index+beat.phase)*.5);
  const activeSide=beat.index%2?'Right':'Left';
  const pulse=beat.enabled?Math.exp(-beat.phase*5):0;
  const sway=Math.sin((beat.index+beat.phase)*Math.PI)*.045;
  for(const side of ['Left','Right']){
    const strength=side===activeSide?pulse:0;
    actor.bones.get(side+'Hand').rotateZ((side==='Left'?1:-1)*(sway+strength*.35));
    actor.bones.get(side+'HandIndex2').rotateX(.38*strength);
  }
  actor.bones.get('Head').rotateX(.046*Math.sin((beat.index+beat.phase)*Math.PI*2));
  return {activeSide,pulse};
}
