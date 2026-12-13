import {motionLibraryIR} from './motion-library-take.mjs';
import {makeMotionScene} from './motion-library-scenes.mjs';
import {validateScene} from './scene-ir.mjs';
import {FACE_SEGMENT_PRESETS} from './face-pro-segments.mjs';

// A real, silent 12-pose Scene IR audition. Transitions and orbit are the
// same native face layers used for editable story clips, not poster swaps.
export function v9ExpressionReel(){
 const duration=24;
 const actor=motionLibraryIR({action:'idle',duration,startPose:'idle',endPose:'hold',loop:false});
 const scene=makeMotionScene('lab',undefined,duration);
 scene.title='Alan · 十二种表情连续近景';
 scene.presenter={...actor.presenter,face:{blink:true,gaze:0,performanceSeed:4941,
  clips:FACE_SEGMENT_PRESETS.map((preset,i)=>({id:'v9-reel-'+i,preset,start:2*i,
   duration:Math.min(2.35,duration-2*i),intensity:1,entry:.4,exit:.45,group:'all'}))}};
 return validateScene(scene);
}
