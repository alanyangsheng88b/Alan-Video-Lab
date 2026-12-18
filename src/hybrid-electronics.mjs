import * as T from 'three';
import {mosfetParts} from './sculta-mosfet.mjs';
import {catalog} from './sculta-model.mjs';

// An illustrative vertical power MOSFET, not a second model of record.
// All dimensions here are local millimetres. The proxy meshes are never
// inserted into SceneIR, the editor's object map, measurements or CAD export.
const inert=()=>{};
function tag(m,id,name){
 m.name=name;
 m.userData.cadPartId=id;
 m.userData.teachingOnly=true;
 m.raycast=inert;
}
function batch(group,id,mobile){
 // One merged, vertex-coloured draw per part, not one draw per engraving,
 // cell finger or ferrule. Discard intermediate geometry before playback.
 const positions=[],normals=[],colors=[];
 const add=(g,x,y,z,hex,angle=0)=>{
  if(angle)g.rotateZ(angle);
  g.translate(x,y,z);
  const p=g.attributes.position,n=g.attributes.normal,c=new T.Color(hex);
  const count=g.index?.count??p.count;
  for(let k=0;k<count;k++){
   const i=g.index?g.index.getX(k):k;
   positions.push(p.getX(i),p.getY(i),p.getZ(i));
   normals.push(n.getX(i),n.getY(i),n.getZ(i));
   colors.push(c.r,c.g,c.b);
  }
  g.dispose();
 };
 const box=(x,y,z,w,h,d,c)=>add(new T.BoxGeometry(w,h,d),x,y,z,c);
 const line=(x,y,z,w,h,c,angle=0)=>add(new T.PlaneGeometry(w,h),x,y,z,c,angle);
 const ring=(x,y,z,ri,ro,c)=>add(new T.RingGeometry(ri,ro,mobile?20:40),x,y,z,c);
 const foot=(x,y,z,w,h,c)=>add(new T.SphereGeometry(1,mobile?6:10,mobile?4:6).scale(w,h,.055),x,y,z,c);
 const finish=(name,metal,rough)=>{
  const g=new T.BufferGeometry();
  for(const [key,data] of Object.entries({position:positions,normal:normals,color:colors}))
   g.setAttribute(key,new T.Float32BufferAttribute(data,3));
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:mobile?metal*.65:metal,roughness:rough});
  const m=new T.Mesh(g,mat);tag(m,id,name);m.receiveShadow=true;group.add(m);
  return m;
 };
 return {box,line,ring,foot,finish};
}

// An unbranded laser mark. All stroke endpoints are geometry; no bitmap,
// remote typeface, marks implying certification, or fabricated part number.
const letters={
 M:[[0,0],[0,1],[.5,.38],[1,1],[1,0]],
 O:[[.2,0],[0,.18],[0,.82],[.2,1],[.8,1],[1,.82],[1,.18],[.8,0],[.2,0]],
 S:[[1,1],[.15,1],[0,.85],[0,.62],[.15,.5],[.85,.5],[1,.38],[1,.15],[.85,0],[0,0]],
 F:[[0,0],[0,1],[1,1],null,[0,.5],[.72,.5]],
 E:[[1,0],[0,0],[0,1],[1,1],null,[0,.5],[.76,.5]],
 T:[[0,1],[1,1],null,[.5,1],[.5,0]],
 G:[[1,1],[.18,1],[0,.82],[0,.18],[.18,0],[1,0],[1,.46],[.58,.46]],
 D:[[0,0],[0,1],[.62,1],[1,.7],[1,.3],[.62,0],[0,0]]
};
function lettering(draw,word,x,y,z,h,color){
 const w=h*.72,advance=h*1.11;
 for(let i=0;i<word.length;i++){
  let prev;
  const offset=x+(i-(word.length-1)/2)*advance;
  for(const p of letters[word[i]]){
   if(p&&prev){
    const dx=(p[0]-prev[0])*w,dy=(p[1]-prev[1])*h;
    draw.line(offset+(p[0]+prev[0]-1)*w/2,y+(p[1]+prev[1]-1)*h/2,z,
     Math.hypot(dx,dy)+.10*h,.123*h,color,Math.atan2(dy,dx));
   }
   prev=p;
  }
 }
}
function housing(draw,p){
 const {bodyWidth:w,bodyHeight:h,bodyDepth:d,leadPitch:pitch}=p;
 const z=d/2+.012;
 lettering(draw,'MOSFET',0,h*.115,z,Math.min(1.28,w*.12),'#c6d1da');
 draw.line(0,-h*.015,z,w*.76,.045,'#6b8095');
 draw.line(-w*.29,-h*.015,z+.004,w*.18,.055,'#ffb35a');
 for(let i=0;i<3;i++)lettering(draw,'GDS'[i],(i-1)*pitch,-h*.36,z,.62,'#c0cbd2');
 for(const s of [-1,1]){
  draw.line(s*(w/2-.23),0,z,.05,h-.56,s>0?'#192632':'#415468');
  draw.line(0,s*(h/2-.23),z,w-.46,.05,s>0?'#425060':'#131e26');
 }
 const x=-w/2+.85,y=h/2-.85;
 draw.ring(x,y,z,.20,.31,'#627588');
 draw.ring(x,y,z+.003,0,.20,'#111d25');
 return draw.finish('epoxy:laser-mark',.15,.58);
}
function spreader(draw,p,part){
 const hole=part.primitives[1],r=hole.diameter/2;
 const center=part.primitives[0].center;
 const y=hole.center[1]-center[1],seat=-center[1],z=.318;
 // Keep all bore accents OUTSIDE the nominal opening.
 draw.ring(0,y,z,r+.018,r+.14,'#566b80');
 draw.ring(0,y,z+.004,r+.14,r+.25,'#eaf2fb');
 draw.ring(0,y,z+.008,r+.25,r+.31,'#8f9caa');
 draw.box(0,seat,z,4.22,4.02,.06,'#b07546');
 draw.box(0,seat,z+.042,3.91,3.73,.05,'#d7ad7a');
 draw.line(0,seat,z+.072,3.60,3.40,'#a9b2bf');
 for(const side of [-1,1])draw.line(side*(p.bodyWidth/2-.68),0,z,.085,part.primitives[0].size[1]-.68,'#ebf3f7');
 return draw.finish('tab:drain-paddle',.72,.30);
}
const gateGold='#ffbf54',aluminum='#deedff';
const bonds=[
 {id:'gate',from:[-1.13,-.80],to:-.08,radius:.077,height:1.26},
 {id:'source',from:[-.31,.54],to:-.44,radius:.095,height:1.65},
 {id:'source',from:[.38,.14],to:0,radius:.095,height:1.58},
 {id:'source',from:[1.07,-.26],to:.44,radius:.095,height:1.50}
];
function silicon(draw,mobile){
 // The exposed die stays blue between the passivation ring and patterned
 // source pads. The separate solder fillet follows the die in an exploded view.
 draw.box(0,0,-.238,3.76,3.56,.11,'#d19b63');
 draw.box(0,0,-.297,3.56,3.40,.038,'#909cab');
 draw.line(0,0,.213,3.4,3.18,'#135577');
 for(const side of [-1,1]){
  draw.line(0,1.46*side,.221,3.18,.044,'#80ddff');
  draw.line(1.57*side,0,.221,.044,2.91,'#80ddff');
 }
 draw.line(-1.10,.36,.23,.59,1.83,'#2184b1');
 for(let i=0;i<(mobile?4:8);i++)draw.line(-1.10,1.13-i*(mobile ? .43 : .215),.24,.51,.055,'#83dcf3');
 draw.box(-1.13,-.80,.244,.59,.63,.052,gateGold);
 draw.line(.38,1.13,.232,1.96,.25,'#99bdd0');
 for(const [i,b] of bonds.entries()){
  const [x,y]=b.from;
  if(i){
   draw.box(x,0,.244,.55,2.40,.052,'#9dc7d9');
   draw.line(x,0,.273,.43,2.23,'#627fac');
   draw.line(x,y,.28,.43,.52,aluminum);
   if(!mobile)for(const side of [-1,1])draw.line(x+.24*side,0,.277,.026,2.27,'#ebf5ff');
  }
  draw.foot(x,y,.305,.155,.19,i?aluminum:gateGold);
 }
 return draw.finish('die:attach-metal-passivation',.45,.29);
}
function lead(draw,id,p){
 const y=p.leadLength/2,reach=Math.min(1.64,p.bodyHeight/2-2.02);
 const w=id==='source'?1.38:1.08;
 draw.box(0,y-.15,0,w,.54,.54,'#c9d6dc');
 draw.line(-.31,-.12,.251,.066,p.leadLength-.94,'#edf4fd');
 draw.line(.31,-.12,.251,.05,p.leadLength-.94,'#718598');
 if(id==='drain'){
  // Vertical MOSFET: the centre lead returns to the rear paddle, not to a
  // made-up third bond wire on the top metal.
  const span=p.bodyDepth/2-.24;
  draw.box(0,y+.55,0,w,1.1,.43,'#bf9065');
  draw.box(0,y+.93,-span/2,w,.36,span,'#c8975d');
 }else{
  draw.box(0,y+reach/2,0,w,reach,.44,'#be8654');
  draw.box(0,y+reach*.66,.233,w-.09,reach*.55,.076,'#d7e2ed');
  for(const b of bonds)if(b.id===id)draw.foot(b.to,y+reach*.66,.294,.15,.19,id==='gate'?gateGold:aluminum);
 }
 return {mesh:draw.finish('leadframe:'+id,.68,.3),landing:y+reach*.66};
}

// Reuse one bounded tube per connection. Its local endpoint is recomputed
// from the sampled lead and die matrices rather than a second animation clock.
function bondTube(bond,index,die,terminal,landing,depth,mobile){
 const steps=mobile?10:20,sides=mobile?5:8;
 const data=new T.BufferGeometry(),indices=[];
 const attr=()=>new T.BufferAttribute(new Float32Array((steps+1)*sides*3),3).setUsage(T.DynamicDrawUsage);
 const positions=attr(),normals=attr();
 data.setAttribute('position',positions);data.setAttribute('normal',normals);
 for(let i=0;i<steps;i++)for(let k=0;k<sides;k++){
  const a=i*sides+k,b=i*sides+(k+1)%sides;
  indices.push(a,b,a+sides,b,b+sides,a+sides);
 }
 data.setIndex(indices);
 const color=bond.id==='gate'?gateGold:aluminum;
 const mat=new T.MeshStandardMaterial({color,roughness:.22,metalness:mobile ? .42 : .65});
 const mesh=new T.Mesh(data,mat);
 tag(mesh,'die','bond:'+bond.id+':'+index);
 mesh.userData.terminalId=bond.id;
 mesh.frustumCulled=false;
 die.add(mesh);
 const v=()=>new T.Vector3(),start=new T.Vector3(...bond.from,.305);
 const end=v(),prev=v().setScalar(Infinity),delta=v(),axis=v(),center=v(),u=v(),w=v(),n=v();
 const inverse=new T.Matrix4();
 const circle=Array.from({length:sides},(_,k)=>{
  const angle=k*2*Math.PI/sides;return [Math.cos(angle),Math.sin(angle)];
 });
 const arch=Math.min(bond.height,depth/2-.54);
 function update(){
  // Convert a local millimetre landing on the real moving pin into die space.
  inverse.copy(die.matrixWorld).invert();
  end.set(bond.to,landing,.294).applyMatrix4(terminal.matrixWorld).applyMatrix4(inverse);
  if(end.distanceToSquared(prev)<1e-12)return;
  prev.copy(end);delta.subVectors(end,start);
  // A bounded illustrative loop, never a solved length or electrical trace.
  axis.set(0,0,1);
  if(Math.hypot(delta.x,delta.y)<.001)axis.set(1,0,0);
  u.crossVectors(delta,axis);
  if(u.lengthSq()<1e-12)u.set(0,1,0);
  u.normalize();
  for(let i=0;i<=steps;i++){
   const t=i/steps;
   center.copy(start).addScaledVector(delta,t).addScaledVector(axis,4*t*(1-t)*arch);
   w.copy(delta).addScaledVector(axis,4*(1-2*t)*arch).cross(u).normalize();
   for(let k=0;k<sides;k++){
    const [c,s]=circle[k],j=i*sides+k;
    n.copy(u).multiplyScalar(c).addScaledVector(w,s);
    normals.setXYZ(j,n.x,n.y,n.z);
    positions.setXYZ(j,center.x+n.x*bond.radius,center.y+n.y*bond.radius,center.z+n.z*bond.radius);
   }
  }
  positions.needsUpdate=true;normals.needsUpdate=true;
 }
 return {mesh,update,terminal};
}

function eligible(ir,meshes){
 const cad=ir?.cad,record=cad?.sculta;
 if(cad?.classification!=='teaching'||record?.engine!=='sculta-3d@0.4.6'||record.template!=='mosfet'||
    !Number.isFinite(cad.mmPerUnit)||cad.mmPerUnit<=0)return false;
 const p=record.parameters;
 if(!Array.isArray(ir.objects)||!p||!Object.entries(catalog.mosfet.parameters)
   .every(([k,{min,max}])=>Number.isFinite(p[k])&&p[k]>=min&&p[k]<=max))return false;
 // Do not project the teaching overlay onto a custom, swapped or rescaled
 // mesh whose local bounds no longer match the validated source envelope.
 for(const part of mosfetParts(p)){
  const o=ir.objects.find(o=>o.id===part.id),a=o?.geometry?.positions;
  if(!meshes.get(part.id)?.isMesh||o?.shape!=='mesh'||!a?.length)return false;
  const half=part.primitives[0].size.map(x=>x/2);
  for(let k=0;k<3;k++){
   let min=Infinity,max=-Infinity;
   for(let i=k;i<a.length;i+=3){min=Math.min(min,a[i]);max=Math.max(max,a[i])}
   if(!(Math.abs(min*cad.mmPerUnit+half[k])<.003&&Math.abs(max*cad.mmPerUnit-half[k])<.003))return false;
  }
 }
 return true;
}

export function createElectronicDetails({ir,meshes,mobile=false}){
 const stats={active:false,parts:[],wireCount:0,visibleWires:0,triangles:0,draws:0,mobile,teachingOnly:true};
 if(!eligible(ir,meshes))return {stats,update:inert,dispose:inert};
 const layers=new Map(),resources=[],landings=new Map(),p=ir.cad.sculta.parameters;
 const material=(m,parent)=>{
  m.material.clippingPlanes=parent.clippingPlanes??null;
  m.material.opacity=parent.opacity;
  m.material.transparent=parent.transparent;
  m.material.depthWrite=parent.depthWrite;
 };
 for(const part of mosfetParts(p)){
  const {id}=part,group=new T.Group(),mesh=meshes.get(id);
  tag(group,id,'hybrid:'+id);group.scale.setScalar(1/ir.cad.mmPerUnit);group.visible=false;
  const draw=batch(group,id,mobile);
  if(id==='body')housing(draw,p);
  else if(id==='tab')spreader(draw,p,part);
  else if(id==='die')silicon(draw,mobile);
  else landings.set(id,lead(draw,id,p).landing);
  mesh.add(group);layers.set(id,group);stats.parts.push(id);
 }
 const die=layers.get('die');
 const wires=bonds.map((b,i)=>bondTube(b,i,die,layers.get(b.id),landings.get(b.id),p.bodyDepth,mobile));
 stats.wireCount=wires.length;
 for(const group of layers.values())for(const m of group.children){
  resources.push(m);
  stats.triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
 }
 let disposed=false;
 function update(enabled=true){
  if(disposed)return;
  stats.active=!!enabled;stats.visibleWires=0;stats.draws=0;
  for(const group of layers.values()){
   const parent=group.parent,mat=parent.material;
   group.visible=!!enabled&&parent.visible&&mat.opacity>.015;
   if(!group.visible)continue;
   group.updateWorldMatrix(true,false);
   material(group.children[0],mat);
   stats.draws++;
  }
  if(!die.visible)return;
  for(const wire of wires){
   const {mesh,terminal}=wire;
   mesh.visible=terminal.visible;
   if(!mesh.visible)continue;
   material(mesh,die.parent.material);
   wire.update();stats.visibleWires++;stats.draws++;
  }
 }
 function dispose(){
  if(disposed)return;
  disposed=true;stats.active=false;stats.draws=stats.visibleWires=0;
  for(const group of layers.values())group.removeFromParent();
  for(const m of resources){m.geometry.dispose();m.material.dispose()}
 }
 return {get stats(){return {...stats,parts:stats.parts.slice()}},update,dispose};
}
