import {featureBounds} from './sculta-recipe.mjs';

// Dimensioned projection of approved primitives; no guess at booleans whose
// actual profile requires the kernel. Dashed paths mark construction tools.
export function diagram(model,highlight,hidden){
 const top=model.template==='flange'||model.template==='recipe'&&model.parts.some(part=>part.primitives[0].shape==='extrude');
 const v=top?2:1,depth=top?1:2;
 const draw=(tag,attrs,label)=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [name,value] of Object.entries(attrs))node.setAttribute(name,String(value));
  if(label)node.textContent=label;
  return node;
 };
 const solids=model.parts.flatMap(part=>part.primitives.filter(p=>p.op==='add').map(featureBounds));
 const min=i=>Math.min(...solids.map(p=>p.min[i]));
 const max=i=>Math.max(...solids.map(p=>p.max[i]));
 const w=max(0)-min(0),h=max(v)-min(v),scale=Math.min(365/w,197/h);
 const x=value=>232+(value-w/2-min(0))*scale;
 const y=value=>131-(value-h/2-min(v))*scale;
 const svg=draw('svg',{viewBox:'0 0 480 270',role:'img','aria-label':model.name+' · 二维构造示意图'});
 const front=p=>featureBounds(p.primitives[0]).max[depth];
 for(const part of [...model.parts].sort((a,b)=>front(a)-front(b))){
  if(hidden.has(part.id))continue;
  const group=draw('g',{stroke:part.id===highlight?'#fbcd62':'#aaeaff','stroke-width':part.id===highlight?3:1,fill:part.color});
  const body=featureBounds(part.primitives[0]);
  for(const p of part.primitives){
   const {min:lo,max:hi}=featureBounds(p),cx=x(p.center[0]),cy=y(p.center[v]);
   const tool=p.op!=='add',through=lo[depth]<=body.min[depth]&&hi[depth]>=body.max[depth];
   const style=tool?{fill:through&&p.op==='cut'?'#081827':'none','stroke-dasharray':'3 3',stroke:'#fff5b8'}:{};
   const polygon=points=>draw('polygon',{points:points.map(([a,b])=>[cx+a*scale,cy-b*scale].join(',')).join(' '),...style});
   if(p.shape==='cylinder'&&p.axis==='xyz'[depth]){
    group.append(draw('circle',{cx,cy,r:p.diameter*scale/2,...style}));
   }else if(p.shape==='extrude'&&top){
    group.append(polygon(p.sketch.points));
   }else if(p.shape==='revolve'){
    const points=p.sketch.points;
    group.append(top?draw('circle',{cx,cy,r:(hi[0]-lo[0])*scale/2,...style}):
     polygon([...points,...points.map(([r,z])=>[-r,z]).reverse()]));
   }else{
    group.append(draw('rect',{x:x(lo[0]),y:y(hi[v]),width:(hi[0]-lo[0])*scale,height:(hi[v]-lo[v])*scale,...style}));
   }
  }
  svg.append(group);
 }
 const color='#82e6ff',x1=x(min(0)),x2=x(max(0)),y1=y(max(v)),y2=y(min(v)),dx=x2+13;
 const mm=n=>Number(n.toFixed(3))+' mm';
 svg.append(draw('path',{d:'M'+x1+' '+(y2+7)+'v10m0-5H'+x2+'m0-5v10M'+(dx-5)+' '+y1+'h10m-5 0V'+y2+'m-5 0h10',stroke:color,fill:'none'}));
 svg.append(draw('text',{x:232,y:y2+31,'text-anchor':'middle',fill:color,'font-size':16},mm(w)));
 svg.append(draw('text',{transform:'translate('+(dx+18)+' 131) rotate(-90)','text-anchor':'middle',fill:color,'font-size':16},mm(h)));
 return svg;
}
