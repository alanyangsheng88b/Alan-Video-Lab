// Pure validation shared by the Node CLI and the separately deployed Worker.
// Accept Uint8Array, including a view into a larger engine memory buffer.
export const bodyLimit=16*1024,maxFile=1<<20;
export const engine='sculta-3d@0.4.6';
const utf8=new TextDecoder('utf-8',{fatal:true});
const read=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const text=b=>utf8.decode(b);
const length=s=>new TextEncoder().encode(s).byteLength;

export const formats={
 glb:['model.glb','model/gltf-binary'],
 stl:['model.stl','model/stl'],
 step:['model.step','model/step'],
 png:['preview.png','image/png'],
 svg:['blueprint.svg','image/svg+xml']
};

const check=v=>{if(!v)throw Error('未通过导出校验')};
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<.0001);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1000);
// Neither service accepts executable source on the wire. This second bound
// also applies to trusted catalog expansions, before any engine session opens.
export function checkCompilation({model,source}){
 check(model?.unit==='mm'&&model.engine===engine&&Array.isArray(model.parts)&&
  model.parts.length>0&&model.parts.length<=12&&typeof source==='string'&&length(source)<=bodyLimit&&
  !/\b(load|import|read|exec|open|include|export)\s*\(|:\/\//i.test(source));
 let count=0,cost=0;
 const ids=new Set();
 for(const p of model.parts){
  check(/^[a-z][a-z0-9_]{0,23}$/.test(p.id)&&!ids.has(p.id));
  ids.add(p.id);
  check(Array.isArray(p.primitives)&&p.primitives.length>0&&p.primitives.length<=6);
  for(const f of p.primitives){
   const points=f.sketch?.points?.length??0;
   check(points<=16);
   // Budget inputs, then measure the true post-boolean complexity separately.
   const weight={box:12,cylinder:128,extrude:4*points,revolve:48*points}[f.shape];
   check(Number.isFinite(weight)&&weight>0);
   count++;cost+=weight;
  }
 }
 check(count<=24&&cost<=6000);
}

export function checkGeometry(model,parts){
 const ids=model.parts.map(p=>p.id);
 check(ids.length===Object.keys(parts).length);
 let tris=0,vertices=0;
 for(const id of ids){
  const p=parts[id];
  check(p?.watertight&&p.consistent_winding&&p.components===1&&p.non_manifold_edges===0&&p.non_manifold_verts===0&&
   p.boundary_edges===0&&p.degenerate_faces===0&&p.nan_verts===0&&Number.isFinite(p.volume)&&p.volume>0&&
   vec(p.bbox_min)&&vec(p.bbox_max)&&Number.isInteger(p.verts)&&p.verts>0&&Number.isInteger(p.tris)&&p.tris>0&&
   Number.isInteger(p.genus)&&p.genus>=0&&p.euler===2-2*p.genus);
  if(model.template==='flange')check(p.genus===5);
  if(model.template==='mosfet')check(p.genus===(id==='tab'?1:0));
  tris+=p.tris;vertices+=p.verts;
 }
 check(tris<=6000&&vertices<=6000);
 return tris;
}

function glbGeometry(b,parts){
 const d=read(b);let vertices=0;
 check(d.getUint32(0,true)===0x46546c67&&d.getUint32(4,true)===2&&d.getUint32(8,true)===b.length&&d.getUint32(16,true)===0x4e4f534a);
 const at=20+d.getUint32(12,true);
 const g=JSON.parse(text(b.subarray(20,at)),(k,v)=>{check(k!=='uri');return v});
 check(g.asset?.version==='2.0'&&g.asset.extras?.sculta_yup===true&&g.buffers.length===1);
 check(d.getUint32(at+4,true)===0x004e4942&&d.getUint32(at,true)+at+8===b.length);
 check(g.nodes.length===Object.keys(parts).length&&new Set(g.nodes.map(n=>n.name)).size===g.nodes.length);
 for(const n of g.nodes){
  const part=parts[n.name],mesh=g.meshes[n.mesh];
  check(part&&mesh.primitives.length===1&&!n.matrix&&!n.rotation);
  const p=mesh.primitives[0],a=g.accessors[p.attributes.POSITION],view=g.bufferViews[a.bufferView];
  check(p.mode===4&&a.componentType===5126&&a.type==='VEC3'&&view.buffer===0&&
   a.count>0&&(vertices+=a.count)<=6000&&g.accessors[p.indices].count===3*part.tris);
  const start=at+8+(view.byteOffset??0)+(a.byteOffset??0);
  const scale=n.scale??[1,1,1],translate=n.translation??[0,0,0];
  check(vec(scale)&&vec(translate));
  // Named nodes may instance a shared mesh. Check actual vertex positions,
  // including their transforms, against the Z-up mm observation, not metadata.
  const low=[Infinity,Infinity,Infinity],high=low.map(x=>-x);
  for(let j=0;j<a.count;j++)for(let k=0;k<3;k++){
   const v=(d.getFloat32(start+j*(view.byteStride??12)+k*4,true)*scale[k]+translate[k])*1000;
   low[k]=Math.min(low[k],v);high[k]=Math.max(high[k],v);
  }
  check(same([low[0],-high[2],low[1]],part.bbox_min)&&same([high[0],-low[2],high[1]],part.bbox_max));
 }
}
const tags=new Set('svg line g text rect defs marker path'.split(' '));
const attrs=new Set(('d fill font-family font-size font-weight height id marker-end marker-start markerHeight markerWidth '+
 'orient refX refY stroke stroke-dasharray stroke-linecap stroke-opacity stroke-width text-anchor viewBox width x1 x2 x xmlns y1 y2 y').split(' '));
// Only accept the inert blueprint vocabulary emitted by the pinned engine.
// Serve as base64 for download, never as HTML or inline SVG.
export function checkBlueprint(b){
 const s=text(b).trim();
 check(s.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')&&s.endsWith('</svg>')&&!/[&\\]/.test(s));
 const plain=s.replace(/<\/?([A-Za-z]+)([^<>]*)>/g,(_,tag,tail)=>{
  check(tags.has(tag));
  const extra=tail.replace(/ ([A-Za-z0-9-]+)="([^"]*)"/g,(_,key,value)=>{
   check(attrs.has(key));
   if(key==='xmlns')check(value==='http://www.w3.org/2000/svg');
   else if(key==='marker-start'||key==='marker-end')check(value==='url(#arr)');
   else check(/^[a-zA-Z0-9 #.,-]*$/.test(value));
   return '';
  });
  check(extra===''||extra==='/');return '';
 });
 check(!/[<>]/.test(plain));
}
export function checkOutputs(model,parts,{glb,stl,step,png,svg}){
 const ids=model.parts.map(p=>p.id);
 const tris=checkGeometry(model,parts);
 const buffers=[glb,stl,step,png,svg];
 check(buffers.every(b=>b instanceof Uint8Array&&b.length>=100&&b.length<=maxFile)&&
  buffers.reduce((n,b)=>n+b.length,0)<=2*maxFile);
 glbGeometry(glb,parts);
 const mesh=read(stl);
 check(mesh.getUint32(80,true)===tris&&stl.length===84+50*tris);
 for(let t=0;t<tris;t++)for(let i=0;i<12;i++)check(Math.abs(mesh.getFloat32(84+t*50+i*4,true))<1000);
 const data=text(step);
 check(data.startsWith('ISO-10303-21;')&&data.trimEnd().endsWith('END-ISO-10303-21;')&&data.includes('SI_UNIT(.MILLI.,.METRE.)')&&
  ids.every(id=>data.includes("MANIFOLD_SOLID_BREP('"+id+"',"))&&
  (data.match(/MANIFOLD_SOLID_BREP\(/g)??[]).length===ids.length);
 // A custom plate, lathe or catalog part need not have the old flange's holes.
 if(model.template==='flange'||model.template==='mosfet')
  check((data.match(/CYLINDRICAL_SURFACE\(/g)??[]).length===(model.template==='flange'?5:1));
 const image=read(png);
 check(image.getUint32(0)===0x89504e47&&image.getUint32(4)===0x0d0a1a0a&&
  image.getUint32(16)===384&&image.getUint32(20)===384);
 checkBlueprint(svg);
}
