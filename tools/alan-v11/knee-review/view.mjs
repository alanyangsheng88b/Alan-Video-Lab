import {loadCharacter,loadManifest} from '../../../packages/alan-character-sdk/index.mjs';
import {contactPose} from '../../../packages/alan-cloth/contact-take.mjs';
import {createStage} from '../../../apps/alan-character-studio/stage.mjs';
import {fitKnee} from './fit.mjs';
const q=new URL(location.href).searchParams.get('tier')??'medium';
const c=document.querySelector('canvas');
try {
 const manifest=await loadManifest(), actor=await loadCharacter({manifest,quality:q});
 const fit=fitKnee(actor);
 let onDraw;
 const stage=createStage({canvas:c,actor,onFrame:()=>{onDraw?.();onDraw=null}, onError:e=>{throw e},onAngle(){},onJoint(){},rigCallbacks:{},getScene:()=>({}),onProp(){},onContact(){}});
 stage.setResolution('economy');
 window.renderKnee=async(frame,camera,variant,zoom='waist')=>{
   await actor.restoreState({...contactPose(frame,24),time:frame/24,quality:q,playing:false});
   const metrics=fit.apply(variant==='fit');
   await new Promise(resolve=>{onDraw=resolve;stage.focus(camera,zoom==='full'?false:'waist');stage.schedule();});
   return {tier:q,originalTriangles:manifest.models[q].triangles,movedTriangles:fit.movedTriangles,replaces:fit.replaces,frame,camera,variant,zoom,metrics};
 };
 c.dataset.ready='yes';
}catch(e){c.dataset.failure=e.stack;throw e}
