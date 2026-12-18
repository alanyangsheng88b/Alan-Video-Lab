// Canvas-space labels use the same live camera projections in monitor,
// comparison and export. Keep the presenter side clear of device leaders.
export const hasCinematicSet=ir=>ir.objects.some(o=>o.id.startsWith('cineSet_'));

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
export function arrangeCallouts(labels,w,h,measure){
 const output=[],unit=Math.min(.019*w,.037*h),margin=.03*w;
 const top=.16*h,bottom=.84*h;
 for(const right of [false,true]){
  const rail=labels.filter(l=>(l.x>=.42)===right).sort((a,b)=>a.y-b.y);
  if(!rail.length)continue;
  const entries=rail.map(({x,y,text})=>{
   const lines=text.replace(/\s*·?\s*(G\s*\/\s*D\s*\/\s*S)$/,'\n$1').trim().split('\n');
   const width=Math.min(.235*w,Math.max(5*unit,...lines.map(measure))+1.35*unit);
   return {x:x*w,y:y*h,lines,width,height:(.65+lines.length*1.2)*unit,right};
  });
  // The IR permits eight labels. Even at a common projected y, fit them
  // without obscuring the title, subtitles, or one another.
  const gap=unit*.54;
  const fit=Math.min(1,(bottom-top)/(entries.reduce((s,r)=>s+r.height+gap,0)-gap));
  let edge=top;
  for(const r of entries){
   r.size=unit*fit;r.height*=fit;r.width*=fit;
   const dx=clamp(w*.79-r.x,w*.054,w*.15);
   r.left=right?Math.min(w-margin-r.width,r.x+dx):Math.max(margin,r.x-w*.09-r.width);
   r.top=Math.max(edge,h*.49+(r.y-h*.5)*1.15-r.height/2);
   edge=r.top+r.height+gap*fit;
  }
  edge=bottom;
  for(let i=entries.length-1;i>=0;i--){
   const r=entries[i];
   r.top=Math.min(r.top,edge-r.height);
   edge=r.top-gap*fit;
  }
  output.push(...entries);
 }
 return output;
}

function panel(g,x,y,w,h,r,stroke,fill){
 g.beginPath();
 if(g.roundRect)g.roundRect(x,y,w,h,r);
 else g.rect(x,y,w,h);
 g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.stroke();
}

function cube(g,x,y,r){
 g.beginPath();
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3;
  g.lineTo(x+Math.sin(a)*r,y-Math.cos(a)*r);
 }
 g.closePath();g.moveTo(x-.866*r,y-.5*r);g.lineTo(x,y);g.lineTo(x+.866*r,y-.5*r);
 g.moveTo(x,y);g.lineTo(x,y+r);g.stroke();
}

export function drawCinematicCallouts(g,ir,labels,w,h){
 g.save();
 const base=Math.min(.019*w,.037*h),titleSize=base*1.23;
 const x=w*.024,y=h*.03,sans='px "PingFang SC","Noto Sans CJK SC",sans-serif';
 g.lineJoin='round';g.lineCap='round';g.textBaseline='middle';g.textAlign='left';
 g.lineWidth=Math.max(1,w*.0012);
 g.font='bold '+titleSize+sans;
 const warning='科学示意 · 未经专家审核';
 const titleWidth=g.measureText(ir.title).width;
 g.font=base*.77+sans;
 const content=Math.min(w*.36,Math.max(titleWidth,g.measureText(warning).width));
 panel(g,x,y,content+base*3.8,base*3.15,base*.58,'#75cdfe70','#061a35c7');
 g.strokeStyle='#73eaff';g.lineWidth=Math.max(1,base*.115);cube(g,x+1.48*base,y+1.54*base,base*.9);
 g.fillStyle='#f0faff';g.font='bold '+titleSize+sans;
 g.fillText(ir.title,x+2.99*base,y+.99*base,content);
 g.fillStyle='#b4d8f2';g.font=base*.77+sans;
 g.fillText(warning,x+2.99*base,y+2.29*base,content);
 g.font='600 '+base+sans;
 const boxes=arrangeCallouts(labels,w,h,text=>g.measureText(text).width);
 g.textAlign='center';g.lineWidth=Math.max(1,base*.083);
 for(const {x,y,left,top,width,height,lines,size,right} of boxes){
  const edge=right?left:left+width,cy=top+height/2;
  g.strokeStyle='#74ebff';g.beginPath();g.moveTo(x,y);
  g.lineTo(x+(edge-x)*.66,cy);g.lineTo(edge,cy);g.stroke();
  g.fillStyle='#70edff';g.beginPath();g.arc(x,y,size*.19,0,2*Math.PI);g.fill();
  g.strokeStyle='#ecfcff';g.stroke();
  panel(g,left,top,width,height,size*.5,'#63dcf3','#04182ef2');
  g.fillStyle='#effaff';g.font='600 '+size+sans;
  lines.forEach((line,i)=>g.fillText(line,left+width/2,cy+(i-(lines.length-1)/2)*size*1.2,width-size));
 }
 g.restore();
}
