// Generated CAD meshes keep their local data when the camera, parent or
// clipping plane moves. Track both BufferAttribute replacement and Three's
// needsUpdate revision. Never freeze the bounds of a morphing actor.
const stamps=new WeakMap();
const revision=attr=>attr?.data?.version??attr?.version;
export function meshShape(geometry){
 const position=geometry.getAttribute('position'),index=geometry.getIndex();
 const pv=revision(position),iv=revision(index);
 const stamp=stamps.get(geometry);
 if(stamp&&stamp.position===position&&stamp.index===index&&stamp.pv===pv&&stamp.iv===iv&&
    stamp.box===geometry.boundingBox&&!geometry.morphAttributes.position?.length)return stamp;
 geometry.computeBoundingBox();
 const next={position,index,pv,iv,box:geometry.boundingBox};
 stamps.set(geometry,next);
 return next;
}
