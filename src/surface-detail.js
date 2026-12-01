import * as T from 'three';
// Deterministic procedural micro-height and roughness, not scanned materials.
// A runtime owns the shared texture cache and disposes it exactly once.
export function makeSurfaceCache(mobile=false){
 const cache=new Map(),size=mobile?64:128;
 const noise=(x,y)=>{let n=(Math.imul(x+13,374761393)+Math.imul(y+7,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
 function get(profile){
  if(cache.has(profile))return cache.get(profile);
  const h=new Float32Array(size*size),normal=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const v=noise(x,y),brushed=profile==='metal'||profile==='copper';h[y*size+x]=brushed?.035*Math.sin(y*Math.PI*2/8)+.014*v:.045*(v-.5)+.012*Math.sin(x*Math.PI/8)*Math.sin(y*Math.PI/8)}
  const at=(x,y)=>h[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,nx=at(x-1,y)-at(x+1,y),ny=at(x,y-1)-at(x,y+1),l=Math.hypot(nx,ny,1);normal.set([Math.round((nx/l*.5+.5)*255),Math.round((ny/l*.5+.5)*255),Math.round((.5+.5/l)*255),255],i);const g=Math.round(190+65*noise(x,y));rough.set([g,g,g,255],i)}
  const texture=data=>{const t=new T.DataTexture(data,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t};
  const value={normal:texture(normal),roughness:texture(rough)};cache.set(profile,value);return value;
 }
 return {apply(material,object){if(!object.detail||!object.material||['glass','emissive'].includes(object.material))return;const t=get(object.material);material.normalMap=t.normal;material.roughnessMap=t.roughness;material.normalScale.setScalar(object.detail*3)},get count(){return cache.size*2},dispose(){for(const t of cache.values()){t.normal.dispose();t.roughness.dispose()}cache.clear()}};
}
