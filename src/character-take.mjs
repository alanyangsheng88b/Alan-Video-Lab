import {v11ActingScene,mergeV11Acting} from './v11-acting.mjs';
import {motionLibraryIR} from './motion-library-take.mjs';
import {placeFaceSegment} from './face-pro-segments.mjs';
import {validateScene} from './scene-ir.mjs';

// A single value at time zero is editable here; later keys belong to the
// detailed face timeline. Never displace imported or speech-driven curves.
export function jawIsAuthored(face){
 const keys=face?.controls?.jawOpen;
 return Boolean(face?.arkitTrack?.channels.includes('jawOpen')||face?.visemes?.length||face?.speech?.length||
  keys?.length>1||keys?.[0]?.time>0);
}

function editFace(p,duration,{expression,intensity,entry,exit,jaw,gaze,blink}){
 if(!expression&&jaw==null&&gaze==null&&blink==null)return;
 const face=p.face??={blink:true,gaze:0};
 if(expression){
  const id='character-pose',previous=face.clips?.find(item=>item.id===id);
  const brief=expression==='wink',start=previous?.start??0;
  const span=previous?.duration??duration;
  const item=placeFaceSegment({preset:expression,intensity,duration:brief?.79:30,
   entry:entry??(brief?.19:.31),exit:exit??(brief?.24:.34)},
   {id,start,available:span,group:previous?.group??'all'});
  face.clips=previous?face.clips.map(c=>c.id===id?item:c):[...(face.clips??[]),item];
 }
 if(jaw!=null){
  if(jawIsAuthored(face))throw Error('此片段已有口型或下颌曲线，请在表情与口型中逐帧调整。');
  face.controls={...face.controls,jawOpen:[{time:0,value:jaw}]};
 }
 if(gaze!=null)face.gaze=gaze;
 if(blink!=null)face.blink=blink;
}

// Preview and apply use this same IR. A preset is a single editable layer,
// not a replacement of the facial performance, clip, timeline or actor rig.
export function applyCharacterEdits(source,edits){
 if(!source?.presenter)throw Error('请选择含有 Alan 的片段。');
 const {acting,speed,stride,wardrobe,shot,light}=edits;
 const ir=acting?mergeV11Acting(source,{...acting,speed,stride,loop:true}):validateScene(source);
 const p=ir.presenter;
 if(wardrobe!==undefined)p.wardrobe={...wardrobe};
 editFace(p,ir.duration,edits);
 if(shot)ir.camera.shot=shot;
 if(light)ir.cinema={...ir.cinema,...light};
 return validateScene(ir);
}

// Author a *new* take. Inspection orbits and render buffer sizes must not
// leak into the output.
export function characterTake(options){
 const {acting,duration,speed,stride,expression,wardrobe,light,shot}=options;
 const ir=acting?v11ActingScene({...acting,duration,speed,stride,loop:true}):
  motionLibraryIR({action:'idle',duration,speed,loop:true});
 if(Object.keys(wardrobe).length)ir.presenter.wardrobe={...wardrobe};
 if(!acting||expression||options.jaw!=null){
  // Do not mix a default authored talking mouth into a silent expression test.
  ir.presenter.face={blink:true,gaze:0};
 }
 editFace(ir.presenter,ir.duration,options);
 if(shot)ir.camera.shot=shot;
 if(light)ir.cinema={...ir.cinema,...light};
 return validateScene(ir);
}

export function updateCostume(previous,part,style){
 const wardrobe={...previous};
 if(style==='original')delete wardrobe[part];else wardrobe[part]=style;
 return wardrobe;
}

export function galleryPage(list,page,perPage=9){
 const pages=Math.max(1,Math.ceil(list.length/perPage));
 const index=Math.min(pages-1,Math.max(0,Math.trunc(page)));
 return {index,pages,items:list.slice(index*perPage,(index+1)*perPage)};
}
