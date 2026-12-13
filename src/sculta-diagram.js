// The fallback diagram projects trusted recipe primitives. It is deliberately
// marked 2D: it is not a generated mesh, cannot be exported or inserted.
export function diagram(model,highlight,hidden){
 const plate=model.template==='flange',v=plate?2:1;
 const draw=(tag,attrs,label)=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [name,value] of Object.entries(attrs))node.setAttribute(name,String(value));
  if(label)node.textContent=label;
  return node;
 };
 const solids=model.parts.flatMap(part=>part.primitives.filter(p=>p.op==='add'));
 const min=i=>Math.min(...solids.map(p=>p.center[i]-p.size[i]/2));
 const max=i=>Math.max(...solids.map(p=>p.center[i]+p.size[i]/2));
 const w=max(0)-min(0),h=max(v)-min(v),scale=Math.min(365/w,197/h);
 const x=value=>232+(value-w/2-min(0))*scale;
 const y=value=>131-(value-h/2-min(v))*scale;
 const svg=draw('svg',{viewBox:'0 0 480 270',role:'img','aria-label':model.name+' · 二维参数示意图'});
 const front=p=>Math.max(...p.primitives.filter(s=>s.op==='add').map(s=>s.center[2]+s.size[2]/2));
 for(const part of [...model.parts].sort((a,b)=>front(a)-front(b))){
  if(hidden.has(part.id))continue;
  const group=draw('g',{stroke:part.id===highlight?'#fbcd62':'#aaeaff','stroke-width':part.id===highlight?3:1,fill:part.color});
  for(const p of part.primitives){
   const cx=x(p.center[0]),cy=y(p.center[v]);
   if(p.op==='add'){
    const width=p.size[0]*scale,height=p.size[v]*scale;
    group.append(draw('rect',{x:cx-width/2,y:cy-height/2,width,height,rx:1.5}));
   }else if(p.shape==='cylinder'){
    group.append(draw('circle',{cx,cy,r:p.diameter*scale/2,fill:'#081827'}));
   } // Blind pockets on the hidden rear face don't change the silhouette.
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
