// Conservative projected diameter in drawing-buffer pixels; near-plane intersections stay full quality.
export const LOD_SHAPES=['sphere','cylinder','cone','torus','arrow','capsule'];
export function projectedDiameter(radius,depth,fov,height,near=.05){
 if(![radius,depth,fov,height,near].every(Number.isFinite)||radius<=0||height<=0||depth-radius<=near||fov<=0||fov>=180)return Infinity;
 return radius*height/(Math.tan(fov*Math.PI/360)*(depth-radius));
}
// Hysteresis is in pixel space, not frame time. full=0, medium=1, low=2.
export function chooseLOD(pixels,previous=null){
 if(!Number.isFinite(pixels)||pixels<0)return 0;
 if(previous===0)return pixels<38?2:pixels<112?1:0;
 if(previous===1)return pixels>168?0:pixels<38?2:1;
 if(previous===2)return pixels>168?0:pixels>58?1:2;
 return pixels>=140?0:pixels>=48?1:2;
}
export function lodEligible(scene,o){
 if(!LOD_SHAPES.includes(o.shape)||scene.physics||scene.ik||scene.electrical||o.id===scene.cinema?.section?.object||scene.presenter?.grasps?.some(e=>e.object===o.id)||o.id===scene.presenter?.target||Object.values(scene.presenter?.targets??{}).includes(o.id))return false;
 return true;
}
