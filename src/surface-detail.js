import * as T from 'three';
// Deterministic procedural micro-height and roughness, not scanned materials.
// A runtime owns the shared texture cache and disposes it exactly once.
export function makeSurfaceCache(mobile=false,anisotropy=1){
 const cache=new Map(),size=mobile?64:128;
 const noise=(x,y)=>{let n=(Math.imul(x+13,374761393)+Math.imul(y+7,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
 function get(profile){
  if(cache.has(profile))return cache.get(profile);
  const h=new Float32Array(size*size),normal=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4);
  // A periodic sine turned the tab into evenly spaced corrugations in
  // close-ups. Use irregular, correlated machining grain instead, blending
  // across x so the repeat boundary is continuous.
  const brushed=['metal','copper','solder'].includes(profile);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const v=noise(x,y)-.5,u=x/16,i=Math.floor(u),t=u-i;
   const grain=(1-t)*noise(i,y)+t*noise((i+1)%(size/16),y)-.5;
   h[y*size+x]=brushed?.016*grain+.006*v:.041*v;
  }
  const at=(x,y)=>h[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,nx=at(x-1,y)-at(x+1,y),ny=at(x,y-1)-at(x,y+1),l=Math.hypot(nx,ny,1);normal.set([Math.round((nx/l*.5+.5)*255),Math.round((ny/l*.5+.5)*255),Math.round((.5+.5/l)*255),255],i);const g=Math.round((brushed?208:190)+(brushed?47:65)*noise(x,y));rough.set([g,g,g,255],i)}
  const texture=data=>{const t=new T.DataTexture(data,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.anisotropy=anisotropy;t.needsUpdate=true;return t};
  const value={normal:texture(normal),roughness:texture(rough)};cache.set(profile,value);return value;
 }
 return {apply(material,object){if(!object.detail||!object.material||['glass','emissive'].includes(object.material))return;const t=get(object.material);material.normalMap=t.normal;material.roughnessMap=t.roughness;material.normalScale.setScalar(object.detail*3)},get count(){return cache.size*2},dispose(){for(const t of cache.values()){t.normal.dispose();t.roughness.dispose()}cache.clear()}};
}
