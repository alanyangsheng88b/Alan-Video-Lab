/**
 * Adapted from Alan Toolkit V2.4 d866cd6 · Canvas plates and original motion timing.
 * The compositions are functions of data and time, not external video or live state.
 * No DOM, globals or I/O. (c) Alan Video Lab contributors.
 */
const TAU=2*Math.PI, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),
 mix=(a,b,t)=>a+(b-a)*t, ramp=(f,a,b)=>clamp((f-a)/(b-a)),
 ease=t=>t*t*(3-2*t), exit=t=>1-Math.pow(1-t,3),
 elastic=t=>t===0||t===1?t:1+Math.pow(2,-7*t)*Math.sin((t-.115)*17)*.35;
const fontC='"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
const fontE='"DejaVu Sans",'+fontC, mono='"DejaVu Sans Mono",monospace,'+fontC;
function font(d) {
 return d.font==='mono'?mono:d.font==='serif'?'"Noto Serif CJK SC","Songti SC","DejaVu Serif",serif,'+fontC:fontC;
}
function fit(c,s,size,maxWidth,f,weight=700){
 c.font=weight+" "+size+"px "+f;
 return Math.min(size,size*maxWidth/Math.max(1,c.measureText(s).width));
}
function headline(c,d,x,y,n,col,width) {
 const face=font(d);
 text(c,d.title,x,y,fit(c,d.title,n,width,face),col,face);
}
function caption(c,d,x,y,size,color,width,face=mono) {
 if(d.font!=='sans')face=font(d);
 if(d.font==='mono'){
  // Fixed-pitch headlines often share the same CJK glyphs. Give the English line
  // optical tracking while preserving CJK cluster advances on limited font stacks.
  const chars=[...d.subtitle], gap=Math.min(size*.1,width*.18/Math.max(chars.length,1));
  const n=fit(c,d.subtitle,size,width-chars.length*gap,face);
  for(const ch of chars){
   text(c,ch,x,y,n,color,face);
   x+=c.measureText(ch).width+gap;
  }
 }else text(c,d.subtitle,x,y,fit(c,d.subtitle,size,width,face),color,face);
}
function rect(c,x,y,w,h,r,fill,stroke){
 c.beginPath(); if(r)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
 if(fill){c.fillStyle=fill;c.fill();} if(stroke){c.strokeStyle=stroke;c.lineWidth=1.25;c.stroke();}
}
function text(c,s,x,y,n,col,f=fontC,weight=700,align="left"){
 c.font=weight+" "+n+"px "+f;c.textBaseline="alphabetic";c.textAlign=align;c.fillStyle=col;c.fillText(s,x,y);
}
function line(c,x,y,u,v,col,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=width;c.stroke();
}
function ellipse(c,x,y,rx,ry,stroke,fill,width=1){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
 if(fill){c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function alpha(c,a,fn){c.save();c.globalAlpha*=clamp(a);fn();c.restore();}
function grad(c,x,y,u,v,stops){
 const h=c.createLinearGradient(x,y,u,v);stops.forEach(([s,t])=>h.addColorStop(s,t));return h;
}
function field(c,w,h,points,base="#071226"){
 c.fillStyle=base;c.fillRect(0,0,w,h);
 for(const [x,y,rad,col] of points){
  const a=c.createRadialGradient(x,y,0,x,y,rad);a.addColorStop(0,col);a.addColorStop(1,"#00000000");
  c.fillStyle=a;c.fillRect(0,0,w,h);
 }
}
function grid(c,x,y,w,h,spacing,col){
 for(let i=x;i<x+w;i+=spacing)line(c,i,y,i,y+h,col);
 for(let i=y;i<y+h;i+=spacing)line(c,x,i,x+w,i,col);
}
function head(c,w,h,p,cat,idx,col){
 const x=p?68:105,y=p?100:84;
 line(c,x,y+17,w-x,y+17,"#e0edff35");
 rect(c,x,y-14,8,8,2,col);
 text(c,"ALAN STUDIO  /  MOTION LAB",x+22,y,15,"#d6e6f5",mono,600);
 text(c,idx+"  /  "+cat,w-x,y,15,col,mono,600,"right");
}
function footer(c,w,h,p,s,col,f){
 const x=p?68:105,y=h-(p?120:67);
 line(c,x,y-25,w-x,y-25,"#bccfeb40");
 const prog=(f+1)/180;
 line(c,x,y-25,x+(w-2*x)*prog,y-25,col,2);
 text(c,s,x,y+2,p?17:15,"#becdde",mono,500);
 text(c,"F"+String(f).padStart(3,"0")+"  /  180",w-x,y+2,p?17:15,"#dbe6ef",mono,500,"right");
}
function glyphRun(c,d,s,x,y,size,f,start,hue,p){
 const face=font(d);
 const gap=Math.min(p?4:8,80/Math.max(1,[...s].length));
 size=fit(c,s,size,(p?747:1360)-gap*[...s].length,face,900);
 const letters=[...s];let at=x;
 c.font="900 "+size+"px "+face;
 for(let k=0;k<letters.length;k++){
  const a=start+k*Math.min(d.characterGap,80/Math.max(1,[...d.title].length)), t=ramp(f,a,a+Math.max(1,d.reveal[1]-d.reveal[0]-19)), width=c.measureText(letters[k]).width;
  c.save(); c.beginPath();c.rect(at-3,y-size-6,width+11,size+19);c.clip();
  c.globalAlpha*=clamp(t*2);
  const paint=grad(c,at,y-size,at+width,y+8,[[0,"#fffafb"],[.65,"#ffe6be"],[1,hue]]);
  text(c,letters[k],at,y+(1-elastic(t))*size*.87*d.intensity,size,paint,face,900);
  c.restore(); c.font="900 "+size+"px "+face;
  at+=width+gap;
 }
}
function type(c,w,h,p,f,d){
 const copper=d.color,x=p?73:126, r=ease(ramp(f,63,111)), ly=p?660:545;
 if(!d.transparent) field(c,w,h,[[w*.83,h*.54,w*.68,"#7e35166b"],[w*.18,h*.1,w*.55,"#30215878"]],"#110f1b");
 c.save();c.translate(w*(p?.63:.74),h*(p?.68:.48));c.rotate(-.24+f*.0007*d.intensity);
 for(let i=0;i<13;i++){
  const z=65+i*34+aosc(f,i)*3; ellipse(c,0,0,z,z*.55,"#ffa96e20",null,1.35);
 }
 line(c,-430,0,430,0,"#ffd0a528");line(c,0,-330,0,330,"#ffd0a528");
 c.restore();
 head(c,w,h,p,"TYPE","01",copper);
 text(c,"E D I T O R I A L     T Y P E     S Y S T E M",x,p?321:250,p?17:20,copper,mono,500);
 if(p){
  const words=[...d.title],split=words.length>6?Math.ceil(words.length/2):2;
  glyphRun(c,d,words.slice(0,split).join(''),x,540,147,f,d.reveal[0],copper,true);
  glyphRun(c,d,words.slice(split).join(''),x,702,126,f,d.reveal[0]+split*Math.min(d.characterGap,80/words.length),copper,true);
 }else glyphRun(c,d,d.title,x,458,151,f,d.reveal[0],copper,false);
 const yy=p?853:ly, strip=ease(ramp(f,47,78));
 rect(c,x,yy-30,Math.max(1,strip*(p?525:480)),3,1,copper);
 alpha(c,strip,()=>caption(c,d,x,yy+35,p?32:34,"#e9b588",w-2*x,fontE));
 const cards=d.labels.map((s,i)=>["0"+(i+1),s]);
 cards.forEach(([k,s],i)=>{
  const q=ease(ramp(f,58+i*7,87+i*7));
  const xx=x+(p?0:i*197), y=(p?1040+i*105:698)+(1-q)*24;
  alpha(c,q,()=>{rect(c,xx,y,p?526:176,p?76:62,9,"#ffffff0a","#ffdabb35");text(c,k,xx+14,y+(p?48:39),16,copper,mono);text(c,s,xx+50,y+(p?50:40),fit(c,s,22,p?446:114,fontC),"#fff2dd");});
 });
 alpha(c,r,()=>{const bx=w-(p?96:142),by=h*(p?.31:.37);ellipse(c,bx,by,22,22,copper);ellipse(c,bx,by,4,4,null,copper);});
 footer(c,w,h,p,"01   /   LETTERFORM REVEAL",copper,f);
 const cut=ease(ramp(f,d.clipExit[0],d.clipExit[1]));if(cut>0&&!d.transparent)c.fillStyle="#100d18",c.fillRect(w*(1-cut),0,w*cut,h);
}
const aosc=(f,s)=>Math.sin(f*.038+s*1.72);
function ui(c,w,h,p,f,d){
 const mint=d.color; if(!d.transparent) field(c,w,h,[[w*.78,h*.3,w*.58,"#4a40a77c"],[w*.1,h*.92,w*.62,"#116b7265"]],"#09152a");
 grid(c,0,0,w,h,60,"#c4d8ff0b");head(c,w,h,p,"INTERFACE","02",mint);
 const x=p?68:109; headline(c,d,x,p?261:244,p?87:96,"#effbff",w-2*x);
 caption(c,d,x,p?311:291,20,mint,w-2*x);
 const px=x, py=p?370:335, pw=p?764:1382,ph=p?910:409;
 rect(c,px,py,pw,ph,28,grad(c,px,py,px+pw,py+ph,[[0,"#26375add"],[1,"#14223cdd"]]),"#d9e8ff50");
 rect(c,px+22,py+22,pw-44,53,13,"#0b132bb9","#ffffff20");
 const q=ease(ramp(f,...d.switch)), menu=exit(ramp(f,...d.expand))*(1-ease(ramp(f,128,148)));
 text(c,d.station,px+43,py+56,fit(c,d.station,19,pw-220,fontE),"#f0f5ff",fontE);
 rect(c,px+pw-146,py+36,99,28,12,"#164a4a","#67e6df75");
 text(c,"LIVE",px+pw-99,py+56,14,mint,mono,700,"center");
 const cx=px+(p?40:343),cy=py+100,cw=p?684:995,ch=p?420:234;
 rect(c,cx,cy,cw,ch,15,"#101d35","#ffffff22");
 text(c,d.labels[Number(q>.54)],cx+22,cy+43,25,"#f5feff");
 grid(c,cx+23,cy+72,cw-46,ch-94,p?46:51,"#92b3e523");
 const gy=cy+ch*.64;
 c.beginPath();
 for(let i=0;i<=96;i++){
  const a=i/96, yy=gy+(Math.sin(a*TAU*(2+q)+f*.055)*.7+Math.sin(a*TAU*5-f*.03)*.17)*(p?105:44)*Math.min(1.3,d.intensity)*(a*.35+.65);
  i?c.lineTo(cx+24+a*(cw-48),yy):c.moveTo(cx+24,yy);
 }
 c.strokeStyle=grad(c,cx,cy,cx+cw,cy,[[0,"#a298ff"],[1,mint]]);c.lineWidth=4;c.stroke();
 const listx=p?cx:px+45,listy=p?cy+447:cy;
 ["01   Overview","02   Calibration","03   Output"].forEach((s,i)=>{
   const yy=listy+i*(p?70:66), active=i===0?1-q:i===1?q:0;
   rect(c,listx,yy,p?cw:258,52,11,active>.5?"#31566a":"#11213d","#9bd8ef25");
   alpha(c,active,()=>rect(c,listx+8,yy+12,3,27,1,mint));
   text(c,s,listx+23,yy+33,18,active>.5?"#eaffff":"#b5c4dc",fontE,600);
 });
 if(menu>.001){
   const mw=p?395:390,mx=px+pw-mw-30,my=py+78-(1-menu)*16;
   alpha(c,menu,()=>{rect(c,mx,my,mw,158,16,"#0e2039f4","#a4ece47d");
    text(c,"快速设置",mx+22,my+38,22,"#eefffa");
    text(c,"SAMPLE RATE",mx+22,my+72,15,mint,mono);text(c,d.sampleRate.toFixed(1)+" kHz",mx+mw-22,my+72,16,"#f0ffff",mono,700,"right");
    line(c,mx+20,my+89,mx+mw-20,my+89,"#bad7e231");text(c,"BUFFER",mx+22,my+123,15,mint,mono);text(c,String(d.buffer),mx+mw-22,my+123,16,"#f0ffff",mono,700,"right");
   });
 }
 const cyy=p?1340:775;
 text(c,"02     /     CARD TRANSITION & CONTEXT MENU",x,cyy, p?16:17,"#a1c9e6",mono,500);
 footer(c,w,h,p,"02   /   CONTROL SURFACE",mint,f);
}
function science(c,w,h,p,f,d){
 const gold=d.color, cyan="#59e8e0", at=p?71:108;
 if(!d.transparent) field(c,w,h,[[w*.86,h*.51,w*.58,"#15736b53"]],"#081824");
 head(c,w,h,p,"SCIENCE","03",gold);
 headline(c,d,at,p?254:230,p?75:87,"#f1fcfa",w-at*2);
 caption(c,d,at,p?300:280,20,cyan,w-at*2);
 const bx=at,by=p?356:325,bw=p?758:620,bh=p?430:405;
 const gx=p?at:778,gy=p?841:325,gw=p?758:712,gh=p?427:405;
 rect(c,bx,by,bw,bh,23,"#0f2739","#9cd8dc40");
 rect(c,gx,gy,gw,gh,23,"#0f2739","#9cd8dc40");
 text(c,"01   电路 / CHARGE PATH",bx+26,by+48,22,"#edf9f6");
 text(c,"02   波形 / STEP RESPONSE",gx+26,gy+48,22,"#edf9f6");
 const lx=bx+bw*.18,rx=bx+bw*.81,top=by+bh*.36,bt=by+bh*.75,mid=(lx+rx)*.5;
 line(c,lx,top,mid-90,top,cyan,3);line(c,mid+90,top,rx,top,cyan,3);
 c.beginPath();c.moveTo(mid-90,top);
 for(let j=1;j<=12;j++)c.lineTo(mid-90+j*15,top+(j%2===0?-16:16)*(j===12?0:1));
 c.strokeStyle=gold;c.lineWidth=3;c.stroke();
 line(c,lx,top,lx,bt,cyan,3);line(c,lx,bt,rx,bt,cyan,3);
 line(c,rx,top,rx,by+bh*.51,cyan,3);line(c,rx,by+bh*.57,rx,bt,cyan,3);
 line(c,rx-38,by+bh*.51,rx+38,by+bh*.51,gold,4);line(c,rx-38,by+bh*.57,rx+38,by+bh*.57,gold,4);
 ellipse(c,lx,by+bh*.53,23,23,cyan,"#132e40",2);text(c,"+",lx,by+bh*.53+7,21,gold,mono,600,"center");
 text(c,"R  "+Number(d.resistance.toPrecision(5))+" Ω",mid,top-34,19,gold,mono,600,"center");
 text(c,"C",rx+56,by+bh*.55+8,21,gold,mono,600);
 text(c,Number(d.capacitance.toPrecision(5))+" µF",rx-56,by+bh*.55+8,18,gold,mono,600,"right");
 text(c,Number(d.voltage.toPrecision(5))+" V",lx+41,by+bh*.53+8,18,gold,mono,600);
 const prog=ramp(f,...d.charge), {tauMs}=rcPoint(d,0);
 // The horizontal axis is physical time, not a fraction of the new time constant.
 const range=d.windowMs, tauX=tauMs/range, value=rcPoint(d,prog*range);
 const reading=value.volts.toFixed(2)+" V  /  "+(prog*range).toFixed(2)+" ms";
 text(c,reading,gx+gw-26,gy+48,fit(c,reading,16,gw-400,mono),cyan,mono,600,"right");
 if(f>=d.charge[0])for(let j=0;j<6;j++){
  const u=((f*.025*d.intensity+j/6)%1),xx=mix(lx+10,rx-10,u);
  alpha(c,Math.exp(-prog*range/tauMs),()=>ellipse(c,xx,top-24,3,3,null,"#a8ffef"));
 }
 const aa=gx+53,bb=gy+gh-64,ww=gw-85,hh=gh-145, relax=t=>-Math.expm1(-range*t/tauMs);
 grid(c,aa,bb-hh,ww,hh,49,"#b8eef230");line(c,aa,bb,aa+ww,bb,cyan,2);line(c,aa,bb,aa,bb-hh,cyan,2);
 const xTau=aa+ww*tauX,yTau=bb-hh*(1-Math.exp(-1));
 if(tauX<=1){c.setLineDash([7,6]);line(c,xTau,bb,xTau,yTau,gold,1.8);line(c,aa,yTau,xTau,yTau,gold,1.8);c.setLineDash([]);}
 c.beginPath();c.moveTo(aa,bb);
 for(let j=1;j<=Math.floor(100*prog);j++){const t=j/100;c.lineTo(aa+t*ww,bb-hh*relax(t));}
 c.lineTo(aa+ww*prog,bb-hh*relax(prog));
 c.strokeStyle=gold;c.lineWidth=4;c.stroke();
 if(prog>0)ellipse(c,aa+ww*prog,bb-hh*relax(prog),6,6,"#fff3bf",gold,2);
 if(tauX<=1){text(c,"τ",xTau,bb+30,21,gold,fontE,700,"center");text(c,"63.2%",aa+10,yTau-9,15,gold,mono);}
 const y=p?1330:783, size=p?39:34;
 // Typeset the exponent as a complete fraction. Most CJK webfonts omit superscript letters.
 let pen=at;
 for(const [s,z,dy] of [["V(t) = V",1,0],["s",.62,.19],[" (1 − e",1,0],["−t/(RC)",.64,-.52],[")",1,0]]) {
   text(c,s,pen,y+size*dy,size*z,"#f0faf8",fontE);
   pen+=c.measureText(s).width+1;
 }
 const note="τ = "+Number(tauMs.toPrecision(4))+" ms · 一个时间常数：达到最终值的 63.2%";
 text(c,note,p?at:gx+6,y+(p?55:-4),fit(c,note,p?24:23,p?bw:gw,fontE),cyan,fontE);
 footer(c,w,h,p,"03   /   IDEAL FIRST-ORDER RC MODEL",gold,f);
}
function cinema(c,w,h,p,f,d){
 const gold=d.color, sea="#62e2ed";
 if(!d.transparent) field(c,w,h,[[w*.54,h*.51,w*.53,"#095b6d78"],[w*.8,h*.15,w*.56,"#34347750"]],"#040b17");
 head(c,w,h,p,"CINEMATIC","04",gold);
 const cx=p?w*.5:w*.68,cy=p?h*.57:h*.56, zoom=mix(.85,1.19,ease(ramp(f,...d.approach)));
 c.save();c.translate(cx,cy);c.scale(zoom,zoom);
 for(let i=0;i<Math.round(d.particleCount*d.intensity);i++){
  const a=i*2.399963+f*(.001+((i%6)*.0009)), r=27+((i*291)%482);
  const x=Math.cos(a)*r,y=Math.sin(a)*r*.73;
  alpha(c,.14+(i%6)*.1,()=>ellipse(c,x,y,1+(i%4)*.48,1+(i%4)*.48,null,i%5?sea:gold));
 }
 for(let i=0;i<5;i++){
  const r=p?89+i*50:100+i*56;
  ellipse(c,0,0,r,r*.73,"#81e5ed48",null,1.5);
 }
 c.rotate(-.38);
 for(let i=0;i<3;i++){
  c.beginPath();c.ellipse(0,0,126+i*57,(126+i*57)*.39,0,f*.018+i, f*.018+i+2.9);
  c.strokeStyle=i===1?gold:sea;c.lineWidth=i===1?3:2;c.stroke();
 }
 c.rotate(.38);
 line(c,-342,0,342,0,"#85dfea44");line(c,0,-305,0,305,"#85dfea44");
 const k=13+Math.sin(f*.1)*2;
 ellipse(c,0,0,41,41,"#b5fff6",null,1);
 ellipse(c,0,0,k,k,"#fff4ce",gold,2);
 c.restore();
 const left=p?68:120, y=p?320:386, tx=exit(ramp(f,17,49));
 alpha(c,tx,()=>{headline(c,d,left,y,p?77:103,"#e9f9ff",p?w-left*2:610);caption(c,d,left,y+57,p?18:21,gold,p?w-left*2:610);});
 rect(c,left,p?1250:694,p?532:372,61,12,"#10263caa","#8cdef049");
 text(c,"RANGE  0.74   /   PHASE "+String(Math.floor(f*.73)).padStart(3,"0"),left+17,p?1287:731,15,sea,mono);
 footer(c,w,h,p,"04   /   OPTICAL FIELD SIMULATION",gold,f);
 const out=ease(ramp(f,...d.iris));if(out>0&&!d.transparent){
   c.save();c.fillStyle="#030712";c.beginPath();c.rect(0,0,w,h);
   c.ellipse(cx,cy,(1-out)*w+.001,(1-out)*h+.001,0,0,TAU);c.fill("evenodd");c.restore();
 }
}

// R in ohms; C in microfarads; time in milliseconds. Ideal zero-state step.
export function rcPoint(d,timeMs) {
  const tauMs=d.resistance*d.capacitance/1000;
  return {tauMs,volts:-d.voltage*Math.expm1(-Math.max(0,timeMs)/tauMs)};
}

function kineticScrim(c,w,p,f,d,face,size,y,titleWidth) {
  c.save();
  // A title's blend is independent of the scrim: its dark core must obscure
  // the shot even when a custom title itself blends with the image.
  c.globalCompositeOperation='source-over';
  const sub=d.subtitle?fit(c,d.subtitle,p?26:32,w*.85,face):0;
  c.font='700 '+sub+'px '+face;
  const width=Math.max(titleWidth,sub?c.measureText(d.subtitle).width:0);
  const pad=size*.15, feather=size*.35;
  const left=(w-width)*.5-pad-feather, right=w-left;
  const top=y-size*1.12, bottom=y+(sub?sub*2.6:size*.28);
  const edge=feather/(right-left);
  c.fillStyle=grad(c,left,top,right,top,
    [[0,'#06132300'],[edge,'#061323e5'],[1-edge,'#061323e5'],[1,'#06132300']]);
  alpha(c,ease(ramp(f,0,18)),()=>rect(c,left,top,right-left,bottom-top,size*.1,c.fillStyle));
  c.restore();
}
function kinetic(c,w,h,p,f,d) {
  const face=font(d), chars=[...d.title];
  const size=fit(c,d.title,p?105:122,w*.85,face);
  c.font="700 "+size+"px "+face;
  let x=(w-c.measureText(d.title).width)*.5;
  const y=h*.5+size*.35;
  if(d.backdrop==='scrim')kineticScrim(c,w,p,f,d,face,size,y,w-2*x);
  for(let i=0;i<chars.length;i++){
    const width=c.measureText(chars[i]).width;
    const delay=i*Math.min(4,70/chars.length);
    const t=ramp(f,delay,delay+19), phase=t+(elastic(t)-t)*d.intensity;
    c.save(); c.beginPath(); c.rect(x-2,y-size-4,width+4,size*1.25+4); c.clip();
    c.globalAlpha*=clamp(t*2);
    text(c,chars[i],x,y+size*(1-phase),size,d.color,face);
    c.restore(); x+=width;
  }
  alpha(c,ease(ramp(f,24,45)),()=>{
    const n=fit(c,d.subtitle,p?26:32,w*.85,face);
    text(c,d.subtitle,w*.5,y+n*2,n,"#f8fbff",face,700,"center");
  });
}
function subtitle(c,w,h,p,f,d){
  const face=font(d), n=fit(c,d.title,p?46:42,w*.8,face),
    reveal=exit(ramp(f,0,12)), y=h*(p?.82:.84)+24*(1-reveal)*d.intensity;
  c.font='700 '+n+'px '+face;
  const width=c.measureText(d.title).width+66;
  alpha(c,reveal,()=>{
    rect(c,(w-width)/2,y-n*.96,width,n*1.62,12,"#061326e7","#ffffff28");
    text(c,d.title,w/2,y+n*.18,n,d.color,face,700,"center");
    if(d.subtitle){
      const sn=fit(c,d.subtitle,p?24:21,w*.8,face);
      rect(c,w/2-c.measureText(d.subtitle).width/2-16,y+n*.72,c.measureText(d.subtitle).width+32,sn*1.6,6,"#061326cf");
      text(c,d.subtitle,w/2,y+n*.72+sn*1.14,sn,"#e8f4fa",face,700,"center");
    }
  });
}
function shape(c,w,h,p,f,d){
  const k=1+(elastic(ramp(f,0,24))-1)*d.intensity;
  c.translate(w*.5,h*.5);
  c.scale(k,k);
  if(d.shape==='circle')ellipse(c,0,0,90,90,null,d.color);
  else if(d.shape==='line')line(c,-192,0,192,0,d.color,8);
  else rect(c,-154,-82,308,164,18,d.color);
}
function particles(c,w,h,p,f,d){
  for(let i=0;i<d.particleCount;i++){
    const z=(i%13+2)/15, t=(f*.007*z+i*2.399963),
      x=(.5+.49*Math.cos(t)) *w, y=(.5+.45*Math.sin(i*31.34+f*.013*z))*h;
    alpha(c,z*(.6+.33*Math.sin(t*5))*d.intensity,()=>{
      ellipse(c,x,y,1+4*z,1+4*z,null,d.color);
    });
  }
}

export const plates=Object.freeze({type,ui,science,cinema,text:kinetic,subtitle,shape,particles});
