import * as T from 'three';
import {rcCharge} from './core';
export const names={mosfet:'N 沟道 MOSFET',capacitor:'RC 电容充电',inductor:'电感磁场储能',buck:'Buck 降压示意'};
const colors={blue:0x38bdf8,green:0x34d399,gold:0xfbbf24,pink:0xf472b6};
export function makeRuntime(){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false});
 renderer.setPixelRatio(1);renderer.setSize(1280,720);renderer.setClearColor(0x081326);
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(40,16/9,.1,100);
 scene.add(new T.HemisphereLight(0xddeeff,0x19253b,2.4));
 const light=new T.DirectionalLight(0xffffff,3);light.position.set(4,8,6);scene.add(light);
 const root=new T.Group();scene.add(root);
 let last='', update=()=>{};
 function box(w,h,d,x,y,z,color,opacity=1){const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.45,metalness:.25,transparent:opacity<1,opacity}));m.position.set(x,y,z);root.add(m);return m}
 function ball(color){const m=new T.Mesh(new T.SphereGeometry(.065,12,10),new T.MeshBasicMaterial({color}));root.add(m);return m}
 function wire(points,color,r=.045){const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));const m=new T.Mesh(new T.TubeGeometry(curve,100,r,8,false),new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.15}));root.add(m);return curve}
 function clear(){root.traverse(o=>{o.geometry?.dispose();if(o.material){const a=Array.isArray(o.material)?o.material:[o.material];a.forEach(m=>m.dispose())}});root.clear()}
 function build(k){clear();
  const dots=Array.from({length:36},()=>ball(colors.blue));
  if(k==='mosfet'){
   box(6,1.3,3,0,-.75,0,0x455a78);box(1.5,.42,2.8,-2,-.02,0,colors.green);box(1.5,.42,2.8,2,-.02,0,colors.green);
   box(2.8,.12,2.8,0,.27,0,0xdbeafe,.6);const gate=box(2.8,.45,2.8,0,.57,0,colors.gold);
   const channel=box(2.5,.10,2.5,0,.13,0,colors.blue,.55);
   box(.8,.6,1,-2,.53,0,0xb8c9d9);box(.8,.6,1,2,.53,0,0xb8c9d9);
   update=(t,p)=>{const v=(p.voltage??5)*(.5-.5*Math.cos(t*1.2));const on=v>2.5;channel.visible=on;gate.material.opacity=p.opacity??1;gate.material.transparent=gate.material.opacity<1;dots.forEach((d,i)=>{d.visible=on;d.position.set(-2.5+5*((i/36+t*.36)%1),.18,((i%6)-2.5)*.39)})};
  }else if(k==='capacitor'){
   box(.2,3,3,-.7,0,0,colors.gold);box(.2,3,3,.7,0,0,colors.gold);box(1.2,3,3,0,0,0,0x74b9ff,.13);
   update=(t,p)=>{const q=rcCharge(t%8,1000,.002,p.voltage??5)/(p.voltage||1);dots.forEach((d,i)=>{d.visible=i<36*q;d.position.set(i%2?-.55:.55,Math.floor(i/6)%6*.45-1.12,(i%6)*.45-1.12);d.material.color.setHex(i%2?colors.blue:colors.pink)})};
  }else if(k==='inductor'){
   const pts=Array.from({length:161},(_,i)=>{const a=i/160*Math.PI*16;return [i/160*5-2.5,Math.cos(a)*.85,Math.sin(a)*.85]});const coil=wire(pts,colors.gold,.085);
   const loops=[];for(let j=0;j<5;j++){const r=1.1+j*.22;const a=Array.from({length:65},(_,i)=>[2.5*Math.cos(i/64*2*Math.PI),r*Math.sin(i/64*2*Math.PI),j*.22-.44]);wire(a,colors.blue,.018);loops.push(root.children.at(-1))}
   update=(t,p)=>{const a=.5-.5*Math.cos(t);loops.forEach(m=>{m.visible=a>.12;m.material.emissiveIntensity=a});dots.forEach((d,i)=>{d.position.copy(coil.getPointAt((i/36+t*.18)%1));d.visible=a>.1})};
  }else{
   box(.9,.5,1,-2,0,0,colors.green);box(.7,.5,1,0,0,-1.5,colors.pink);box(.7,1.3,1,2,0,0,colors.gold);
   const top=wire([[-3,0,0],[-2,0,0],[0,0,0],[2,0,0],[3,0,0]],colors.blue);
   const bottom=wire([[0,0,0],[0,0,-1.5],[0,0,-2],[3,0,-2],[3,0,0]],colors.green);
   update=(t,p)=>{const duty=Math.min(.9,Math.max(.1,(p.voltage??5)/10)),on=t%2<2*duty;dots.forEach((d,i)=>{d.position.copy((on?top:bottom).getPointAt((i/36+t*.28)%1));d.visible=true;d.material.color.setHex(on?colors.blue:colors.green)})};
  }
 }
 function render(kind,t,p,w,h){if(last!==kind){build(kind);last=kind}if(renderer.domElement.width!==w||renderer.domElement.height!==h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
  const a=.24*Math.sin(t*.16);camera.position.set(7*Math.sin(a)+4,4.5,8.8);camera.lookAt(0,0,0);update(t*(p.speed??1),p);renderer.render(scene,camera);return renderer.domElement;
 }
 return {render,dispose(){clear();renderer.dispose()}};
}
export function overlay(ctx,c,t,w,h){const p=t*(c.speed??1);const v=c.voltage??5;const mos=c.scene==='mosfet';const cap=c.scene==='capacitor';const buck=c.scene==='buck';const text=mos?'左：源极 S   中：栅极 G / 氧化层   右：漏极 D':cap?'蓝色负电荷 / 粉色正电荷 · τ = RC = 2 s':buck?'绿色：开关 · 粉色：续流支路 · 金色：输出电容':'金色：线圈 · 蓝色：磁场示意';
 ctx.save();ctx.fillStyle='#e6f2ff';ctx.font=Math.round(w*.032)+'px sans-serif';ctx.fillText(names[c.scene],w*.045,h*.09);ctx.font=Math.round(w*.018)+'px sans-serif';ctx.fillStyle='#a5bad5';ctx.fillText(text,w*.045,h*.15);ctx.fillText('理想化示意 · 非器件级物理仿真',w*.045,h*.94);
 const x=w*.06,y=h*.72,ww=w*.35,hh=h*.15;ctx.fillStyle='#081326cc';ctx.fillRect(x-10,y-12,ww+20,hh+24);ctx.strokeStyle='#526980';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+hh);ctx.lineTo(x+ww,y+hh);ctx.stroke();ctx.strokeStyle='#38bdf8';ctx.lineWidth=3;ctx.beginPath();
 for(let i=0;i<=100;i++){const z=i/100*8;const q=mos?.5-.5*Math.cos(z*1.2):cap?rcCharge(z,1000,.002,1):buck?(z%2<2*Math.min(.9,Math.max(.1,v/10))?1:0):.5-.5*Math.cos(z);const xx=x+i/100*ww,yy=y+hh*(1-q);i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)}ctx.stroke();ctx.fillStyle='#fbbf24';ctx.fillRect(x+(p%8)/8*ww,y,2,hh);ctx.restore();
}