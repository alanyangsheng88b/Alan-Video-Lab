import {v11ActingScene} from './v11-acting.mjs';
import {motionLibraryIR} from './motion-library-take.mjs';
import {validateScene} from './scene-ir.mjs';

// Author a *new* take, never a partial replacement of a voiced presenter.
// Inspection orbits and render buffer sizes must not leak into the output.
export function characterTake({acting,duration,speed,stride,expression,intensity,wardrobe,light,shot,jaw}){
 const ir=acting?v11ActingScene({...acting,duration,speed,stride,loop:true}):
  motionLibraryIR({action:'idle',duration,speed,loop:true});
 if(Object.keys(wardrobe).length)ir.presenter.wardrobe={...wardrobe};
 if(!acting||expression){
  // Do not mix a default authored talking mouth into a silent expression test.
  const face=ir.presenter.face={blink:true,gaze:0};
  if(expression){
   const brief=expression==='wink';
   face.clips=[{id:'character-pose',group:'all',preset:expression,start:0,
    duration:brief?Math.min(.79,ir.duration):ir.duration,
    intensity,entry:brief?.19:.31,exit:brief?.24:.34}];
  }
 }
 if(jaw!=null){
  const face=ir.presenter.face??={blink:true,gaze:0};
  face.controls={...face.controls,jawOpen:[{time:0,value:jaw}]};
 }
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
