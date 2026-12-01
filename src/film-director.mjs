import {validateScene,IR_SPEC} from './scene-ir.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {directorTake} from './animation-director.mjs';
import {speechEnvelope} from './science-film.mjs';
import {visemeTimeline} from './facial-rig.mjs';
export const FILM_SPEC='Create a complete editable science film in Chinese. Return ONLY JSON {title:string,shots:[{duration:number,narration:string,motion:"wave|point|explain|think|show|idle",target:string|null,scene:SceneIR}]}. 1–8 shots, each 1–60 seconds, sum EXACTLY requested duration, narration <=180 characters per shot. Each scene is a complete Scene IR with exactly the shot duration, no presenter, no captions (narration becomes independent subtitles), a meaningful camera, geometry and animated tracks, target refers to a root object in that scene. Frame geometry near origin, reserve left side for presenter, do not invent scientific measurements. Use normalized signals with explicit units and review uncertainties. Do not produce HTML, arbitrary code, URLs, executable expressions or unvalidated assets. '+IR_SPEC;
export function compileFilm(raw,duration,ratio='4:3',fps=60){
 if(!raw||typeof raw.title!=='string'||!raw.title.trim()||!Array.isArray(raw.shots)||raw.shots.length<1||raw.shots.length>8||!Number.isFinite(duration)||duration<1||duration>60||!['4:3','16:9','9:16','1:1'].includes(ratio)||![30,60].includes(fps))throw Error('Film IR: invalid film');
 const clips=[],narration=[];let at=0;
 for(const [i,s] of raw.shots.entries()){
  if(!s||!Number.isFinite(s.duration)||s.duration<1||s.duration>60||typeof s.narration!=='string'||!s.narration.trim()||s.narration.length>180||!['wave','point','explain','think','show','idle'].includes(s.motion))throw Error('Film IR: invalid shot '+i);
  const base=validateScene(s.scene);if(Math.abs(base.duration-s.duration)>.001||base.presenter)throw Error('Film IR: duration or presenter mismatch');
  const target=s.target==null?null:base.objects.find(o=>o.id===s.target&&!o.parent);if(s.target!=null&&!target)throw Error('Film IR: invalid target');
  const d=s.duration,shot={duration:d,motion:s.motion,target,caption:s.narration,orbit:[0,0,1]},actor=directorTake(presenterScene('walk'),shot,[-2.8,0,.8]);actor.presenter.height=2.4;actor.presenter.face={blink:true,gaze:1,expression:s.motion==='think'?'curious':'neutral',speech:speechEnvelope(s.narration,d),visemes:visemeTimeline(s.narration,d)};
  if(target){const o=actor.objects.find(o=>o.id===actor.presenter.target);o.position=target.position.slice();actor.presenter.targets={...actor.presenter.targets,Head:o.id}}
  base.captions=[];clips.push({id:'science-'+i,track:1,kind:'scene',scene:'generated',name:base.title,start:at,duration:d,offset:0,ir:validateScene(base)},{id:'actor-'+i,track:7,kind:'scene',scene:'generated',name:'ALAN · '+s.motion,start:at,duration:d,offset:0,ir:validateScene(actor),nla:{layer:0}},{id:'caption-'+i,track:4,kind:'text',name:'科普字幕',text:s.narration,start:at,duration:d,offset:0});narration.push({start:at,end:at+d,text:s.narration});at+=d;
 }
 if(Math.abs(at-duration)>.001)throw Error('Film IR: total shot duration must equal requested duration');return {title:raw.title.slice(0,100),ratio,fps,duration,clips,narration,source:'llm'};
}
