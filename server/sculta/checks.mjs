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
function glbGeometry(b,parts){
 check(b.readUInt32LE(0)===0x46546c67&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length&&b.readUInt32LE(16)===0x4e4f534a);
 const at=20+b.readUInt32LE(12);
 const g=JSON.parse(b.toString('utf8',20,at),(k,v)=>{check(k!=='uri');return v});
 check(g.asset?.version==='2.0'&&g.asset.extras?.sculta_yup===true&&g.buffers.length===1);
 check(b.readUInt32LE(at+4)===0x004e4942&&b.readUInt32LE(at)+at+8===b.length);
 check(g.nodes.length===Object.keys(parts).length&&new Set(g.nodes.map(n=>n.name)).size===g.nodes.length);
 for(const n of g.nodes){
  const part=parts[n.name],mesh=g.meshes[n.mesh];
  check(part&&mesh.primitives.length===1&&!n.matrix&&!n.rotation);
  const p=mesh.primitives[0],a=g.accessors[p.attributes.POSITION],view=g.bufferViews[a.bufferView];
  check(p.mode===4&&a.componentType===5126&&a.type==='VEC3'&&view.buffer===0&&
   a.count>0&&a.count<=50000&&g.accessors[p.indices].count===3*part.tris);
  const start=at+8+(view.byteOffset??0)+(a.byteOffset??0);
  const scale=n.scale??[1,1,1],translate=n.translation??[0,0,0];
  check(vec(scale)&&vec(translate));
  // Named nodes may instance a shared mesh. Check actual vertex positions,
  // including their transforms, against the Z-up mm observation, not metadata.
  const low=[Infinity,Infinity,Infinity],high=low.map(x=>-x);
  for(let j=0;j<a.count;j++)for(let k=0;k<3;k++){
   const v=(b.readFloatLE(start+j*(view.byteStride??12)+k*4)*scale[k]+translate[k])*1000;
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
 const s=b.toString('utf8').trim();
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
 const ids=model.parts.map(p=>p.id);let tris=0;
 check(ids.length===Object.keys(parts).length);
 for(const id of ids){
  const p=parts[id];
  check(p?.watertight&&p.consistent_winding&&p.components===1&&p.non_manifold_edges===0&&p.non_manifold_verts===0&&
   p.boundary_edges===0&&p.degenerate_faces===0&&p.nan_verts===0&&p.volume>0&&vec(p.bbox_min)&&vec(p.bbox_max)&&
   Number.isInteger(p.tris)&&p.tris>0&&p.genus===(id==='plate'?5:id==='tab'?1:0));
  tris+=p.tris;
 }
 glbGeometry(glb,parts);
 check(stl.readUInt32LE(80)===tris&&stl.length===84+50*tris);
 for(let t=0;t<tris;t++)for(let i=0;i<12;i++)check(Math.abs(stl.readFloatLE(84+t*50+i*4))<1000);
 const text=step.toString('utf8');
 check(text.startsWith('ISO-10303-21;')&&text.trimEnd().endsWith('END-ISO-10303-21;')&&text.includes('SI_UNIT(.MILLI.,.METRE.)')&&
  ids.every(id=>text.includes("MANIFOLD_SOLID_BREP('"+id+"',"))&&
  (text.match(/CYLINDRICAL_SURFACE\(/g)??[]).length===(model.template==='flange'?5:1));
 check(png.toString('hex',0,8)==='89504e470d0a1a0a'&&png.readUInt32BE(16)===384&&png.readUInt32BE(20)===384);
 checkBlueprint(svg);
}
