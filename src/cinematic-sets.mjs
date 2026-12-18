// An authored environment is ordinary Scene IR, not an image over the camera.
// Native primitives deliberately stay out of the CAD mesh/measurement pass.
import {validateScene} from './scene-ir.mjs';

export const cinematicSets=Object.freeze({lab:'科技实验室',studio:'专业摄影棚',classroom:'教学讲堂',electronics:'芯片实验室',backdrop:'自定义背景幕',solid:'纯色背景'});
const marker='布景 · ';
const zero=[0,0,0];
const round=n=>Math.round(n*10000)/10000||0;

// Small, local radiance fields model spill on the adjacent wall and floor.
// Generated here from analytic falloff only: no photographs, camera images,
// external textures, network fetches or additional Three.js lights per frame.
function spill(w,h,source) {
 let rgba='';
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgb=source((x+.5)/w,(y+.5)/h);
  rgba+=String.fromCharCode(...rgb.map(v=>Math.max(0,Math.min(255,Math.round(v)))),255);
 }
 return {maps:{emissive:{width:w,height:h,rgba:btoa(rgba)}}};
}
const spot=(x,y)=>Math.exp(-x*x-y*y);
const blue=v=>[v*.055,v*.54,v];
function buildSet(kind,featured=false) {
 const parts=[];
 function prop(id,name,position,scale,color,metalness=.15,roughness=.48,extra={}) {
  parts.push({id:'cineSet_'+kind+'_'+id,name:marker+name,shape:'box',position,scale,
   rotation:zero,color,opacity:1,metalness,roughness,...extra});
 }
 function led(id,name,position,scale,color,extra) {
  prop(id,name,position,scale,color,0,.45,{material:'emissive',...extra});
 }
 if(kind==='lab'){
  // Leave open sight lines in the central band of all five lesson cameras.
  prop('wall','消光背墙',[-1,3,-6.65],[20,10,.25],'#051630',.72,.69,
   spill(32,20,(u,v)=>blue(32*spot((u-.455)/.19,(v-.67)/.29))));
  prop('floor','蓝钢地坪',[0,-.24,.8],[20,.16,15],'#071c3d',.84,.27,
   spill(64,48,(u,v)=>{
    const x=Math.abs(u-.5)*20,z=(v-.5)*15+.8;
    const bench=102*spot((x-5)/1.55,(z+2.95)/.66);
    const glint=54*spot((x-5)/.56,(z+1.22)/2.34);
    const stage=80*spot(x/3.25,z/2.53);
    return blue(bench+glint+stage);
   }));
  prop('recess','中景嵌板',[1.66,2.25,-6.42],[4.66,4.34,.15],'#061b3d',.73,.57,
   spill(16,32,(u,v)=>blue(spot((u-.5)/.66,0)*(165*Math.exp(-v*18)+31*v))));
  prop('reveal','嵌板压边',[1.66,4.48,-6.35],[4.82,.14,.35],'#223e64',.45,.44);
  led('rim','嵌板轮廓灯',[1.66,4.45,-6.16],[4.37,.066,.06],'#138bfa');
  for(const s of [-1,1]){
   const side=s<0?'left':'right',label=s<0?'左':'右';
   prop(side+'Bay',label+'侧壁板',[5.97*s,2.9,-6.14],[3.5,6.3,.21],'#051631',.64,.59,
    spill(16,32,(u,v)=>blue(110*spot((u-.5+s*.123)/.42,(v-.446)/.051)+
     29*spot((u-.5)/.48,(v-.6)/.29))));
   prop(side+'Rib',label+'侧立柱',[4.17*s,2.9,-5.94],[.25,6.3,.32],'#06142a',.71,.68);
   prop(side+'Post',label+'外立柱',[6.95*s,2.9,-5.88],[.19,6.3,.28],'#142746',.63,.48);
   led(side+'Rim',label+'侧壁灯',[5.54*s,3.24,-5.99],[1.81,.069,.07],'#106bb6');

   const x=5.03*s;
   prop(side+'Bench',label+'仪器台',[x,.69,-3.56],[3.06,.15,1.05],'#173556',.59,.36);
   led(side+'Trim',label+'台面灯',[x,.69,-3.02],[2.98,.057,.044],'#0a83d7');
   for(const i of [-1,1]){
    const foot=x+i*1.09;
    prop(side+(i<0?'A':'B'),label+'台支架'+(i<0?' A':' B'),[foot,.235,-3.56],[.24,.79,.78],'#244674',.69,.35);
   }
   prop(side+'Line',label+'地坪接缝',[s*4.34,-.154,.8],[.021,.02,14.9],'#143c72',.45,.4);
   prop(side+'Joint',label+'横向接缝',[0,-.153,s*2.15],[19.97,.02,.024],'#153e71',.45,.4);
  }
  // Scope with a physical trace in front of the display: x/y positions are
  // local to the tube, so it can be edited independently or keyframed.
  prop('scope','示波器机壳',[-4.98,1.377,-3.59],[2.22,1.22,.86],'#365373',.54,.4);
  prop('screen','示波器屏幕',[-5.18,1.39,-3.146],[1.62,.99,.05],'#021322',.4,.38,
   spill(32,24,(u,v)=>{
    const grid=Math.floor(u*32)%4===0||Math.floor(v*24)%4===0;
    const g=(grid?20:0)+30*spot((u-.5)*2,(v-.5)*2);
    return [0,g,g];
   }));
  const trace=Array.from({length:31},(_,i)=>[round((i-15)*.048),round(.28*Math.sin(i*Math.PI/5)),0]);
  led('trace','示波器波形',[-5.18,1.39,-3.097],[1,1,1],'#048c9e',
   {shape:'tube',geometry:{points:trace,radius:.021,segments:64}});
  for(const [i,color] of ['#267caf','#239092','#aa713a'].entries())
   led('dial'+i,'示波器旋钮 '+(i+1),[-4.117,1.69-i*.285,-3.126],[.138,.12,.138],color,
    {shape:'cylinder',rotation:[Math.PI/2,0,0]});
  prop('supply','直流电源',[5.28,1.184,-3.54],[1.87,.83,.83],'#233a58',.49,.4);
  prop('meter','电源表头',[5.13,1.25,-3.115],[1.16,.42,.053],'#05172e',.1,.28);
  led('meterLed','电源负载条',[5.04,1.26,-3.077],[.71,.052,.044],'#177993');
  led('power','电源指示',[5.96,1.24,-3.10],[.12,.13,.08],'#cc8733');

  // The ellipse is an inlaid strip, not a torus at foot height. Minimise
  // its vertical radius to leave the presenter's contact patch untouched.
  const ellipse=Array.from({length:29},(_,i)=>{
   const a=2*Math.PI*i/28;
   return [round(2.94*Math.cos(a)),0,round(1.235*Math.sin(a))];
  });
  led('ring','讲解台灯环',[0,.51875,0],[1/6.25,.19/.16,1/2.82],'#0c9ce2',
   {shape:'tube',parent:'lessonStage',geometry:{points:ellipse,radius:.029,segments:96}});
 }else if(kind==='studio'){
  // Tangential strips form an infinity sweep from the floor to the wall.
  const color='#0a1a33',r=.9,step=Math.PI/12;
  prop('floor','摄影棚地面',[0,-.24,2.75],[20,.16,14.5],color,.65,.79);
  prop('wall','无缝背景',[0,4.74,-5.48],[20,8,.16],color,.65,.79,
   spill(40,16,(u,v)=>{
    const glow=spot((u-.55)/.17,(v-.865)/.35);
    return [10*glow,37*glow,64*glow];
   }));
  for(let i=0;i<6;i++){
   const a=(i+.5)*step,y=r-.16-(r+.08)*Math.cos(a),z=-4.5-(r+.08)*Math.sin(a);
   prop('sweep'+i,'弧形过渡 '+(i+1),[0,y,z],[20,.16,2*r*Math.tan(step/2)+.009],
    color,.65,.79,{rotation:[a,0,0]});
  }
  for(const s of [-1,1]){
   const side=s<0?'left':'right',label=s<0?'左':'右';
   const angle=-s*.57,rotation=[0,angle,0],x=s*5.98;
   prop(side+'Hood',label+'柔光箱',[x,2.3,-3.8],[.86,4.11,.28],'#0c141f',.36,.45,{rotation});
   led(side+'Soft',label+'柔光布',[x+.15*Math.sin(angle),2.3,-3.8+.15*Math.cos(angle)],
    [.68,3.91,.03],s<0?'#7ba2ce':'#ccbaa2',{rotation});
  }
 }else if(kind==='classroom'){
  // Warm birch, a real chalkboard and desks. Keep the central aisle open
  // for the travelling presenter, even when the camera is turned slightly.
  prop('floor','木质地面',[0,-.24,.8],[20,.16,15],'#946342',.07,.68,
   spill(32,28,(u,v)=>[1,.69,.29].map(c=>c*spot((u-.28)/.24,(v-.47)/.23)*108)));
  prop('wall','教室墙面',[0,3,-5.14],[20,8.5,.18],'#c8bda8',.02,.85);
  prop('wainscot','墙面护板',[0,.36,-5.02],[20,1.04,.11],'#825136',.07,.54);
  prop('trim','实木边框',[0,2.24,-4.94],[6.45,2.94,.16],'#734830',.08,.52);
  prop('board','黑板',[0,2.24,-4.84],[6.22,2.72,.09],'#113831',.1,.81,
   spill(112,44,(u,v)=>{
    const x=u*112,y=v*44;
    const grid=u>.56&&u<.94&&v>.18&&v<.85;
    const line=(x>8&&x<48&&Math.abs(y-22)<.56)||(y>7&&y<37&&Math.abs(x-10)<.52);
    const trace=x>10&&x<48&&Math.abs(y-22+9*Math.sin((x-10)*Math.PI/12))<1.45;
    const residual=grid&&(Math.floor(y)%4===0||Math.floor(x)%5===0);
    const square=grid&&x<100&&Math.min(Math.abs(y-15),Math.abs(y-29))<.66;
    const pulse=square&&((y<22)===((Math.floor((x-63)/9)%2)===0))
     ||grid&&y>=15&&y<=29&&x<100&&Math.floor(x-63)%9===0;
    const wash=18*spot((u-.45)/.55,(v-.12)/.38);
    const c=(line?100:0)+(trace||pulse?142:0)+(residual?22:0)+wash;
    return [c*.8,c,c*.93];
   }));
  prop('shelf','粉笔槽',[0,.84,-4.75],[6.36,.075,.32],'#cea675',.14,.46);
  prop('eraser','黑板擦',[1.89,.962,-4.71],[.48,.16,.2],'#be7952',.02,.79);
  prop('rail','顶灯支架',[0,3.96,-4.62],[5.89,.16,.45],'#efe8cb',.18,.41);
  led('lamp','黑板灯',[0,3.89,-4.37],[5.7,.066,.048],'#fedfab');
  prop('clock','时钟边框',[3.81,3.22,-4.83],[.94,.11,.94],'#563e2a',.15,.45,{shape:'cylinder',rotation:[Math.PI/2,0,0]});
  prop('face','钟面',[3.81,3.22,-4.75],[.82,.06,.82],'#f3ecd9',.1,.69,{shape:'cylinder',rotation:[Math.PI/2,0,0]});
  prop('minute','分针',[3.91,3.32,-4.69],[.048,.35,.026],'#221c16',.1,.54,{rotation:[0,0,-.79]});
  prop('hour','时针',[3.71,3.26,-4.67],[.065,.24,.025],'#342617',.1,.54,{rotation:[0,0,1.15]});
  led('window','采光窗',[-4.67,2.44,-4.9],[2.15,3.03,.08],'#9cbfd0');
  prop('mullion','窗棂',[-4.67,2.44,-4.79],[.085,3.03,.13],'#ece5d9',.14,.57);
  prop('railWindow','窗框',[-4.67,2.65,-4.78],[2.15,.085,.13],'#ece5d9',.14,.57);
  prop('lectern','讲台',[-1.7,.37,-3.19],[1.4,1.06,.65],'#99502b',.09,.55);
  prop('top','讲台桌面',[-1.7,.96,-3.19],[1.63,.14,.86],'#d3a56f',.12,.47);
  for(const s of [-1,1]){
   const side=s<0?'left':'right',label=s<0?'左':'右',x=3.18*s;
   prop(side+'Desk',label+'侧课桌',[x,.74,-2.46],[1.93,.135,1.12],'#d0a366',.06,.61);
   prop(side+'Shelf',label+'侧桌斗',[x,.535,-2.45],[1.79,.28,.88],'#976038',.16,.65);
   for(const i of [-1,1])
    prop(side+(i<0?'LegA':'LegB'),label+'侧课桌支架',[x+i*.72,.214,-2.45],[.09,.75,.65],'#5d6365',.64,.4);
   prop(side+'Chair',label+'侧椅背',[x,.79,-1.59],[.89,.48,.115],'#a06239',.08,.61);
   prop(side+'Seat',label+'侧椅面',[x,.35,-1.71],[.93,.1,.72],'#b97945',.1,.61);
   prop(side+'Stand',label+'侧椅架',[x,.345,-1.59],[.45,.98,.09],'#585960',.67,.47);
  }
 }else if(kind==='electronics'){
  // A display installation, not part of any CAD assembly. The teaching chip
  // and PCB paths are independent native primitives, no measurement meshes.
  prop('floor','导电地坪',[0,-.24,.8],[20,.16,15],'#090e28',.65,.34,
   spill(32,22,(u,v)=>[95,48,195].map(c=>c*spot((u-.57)/.28,(v-.33)/.18))));
  prop('panel','布线展示板',[0,2.18,-4.98],[19,9,.22],'#062139',.56,.55,
   spill(80,44,(u,v)=>{
    const x=u*96,y=v*48;
    const cell=Math.floor(x/6)+Math.floor(y/6)*7;
    const trace=(Math.floor(y)%6===0&&cell%3!==0)||(Math.floor(x)%6===0&&cell%2===0);
    const halo=spot((x-55)/12,(y-24)/15);
    const c=halo*115+(trace?22:4);
    return [c*.3,c*(x<53?.7:.29),c];
   }));
  const cx=1.48,cy=2.23;
  prop('substrate','芯片载板',[cx,cy,-4.65],[2.82,2.82,.28],'#125461',.44,.38,{material:'pcb'});
  prop('socket','镀金插座',[cx,cy,-4.45],[2.43,2.43,.17],'#ffaf4b',.72,.33,{material:'gold'});
  prop('package','芯片外框',[cx,cy,-4.27],[2.24,2.24,.25],'#0d132b',.48,.38);
  prop('die','硅片展示面',[cx,cy,-4.09],[1.83,1.83,.14],'#426bac',.56,.25,
   {material:'silicon',...spill(40,40,(u,v)=>{
    const i=Math.floor(u*5),j=Math.floor(v*5),grid=Math.floor(u*40)%8===0||Math.floor(v*40)%8===0;
    const c=grid?178:40+((i*3+j*7)%8)*9;
    return [c*(.15+.7*v),c*(1-v*.6),c*1.25];
   })});
  for(const s of [-1,1]){
   const side=s<0?'left':'right',hue=s<0?'#04aab8':'#6b39e7';
   for(let row=0;row<5;row++){
    const y=cy+(row-2)*.48;
    const x=cx+1.5*s;
    prop(side+'Pin'+row,'芯片引脚 '+side+' '+(row+1),[x,y,-4.54],[.49,.21,.12],'#ffbd6b',.69,.31);
    const reach=1.4+Math.abs(row-2)*.53;
    const points=[[0,0,0],[.42*s,0,0],[reach*s,(row-2)*.56,0],
     [(reach+1.1)*s,(row-2)*.56,0],[6.8*s,(row-2)*.56,0]];
    led(side+'Trace'+row,'布线 '+side+' '+(row+1),[x+.22*s,y,-4.66],[1,1,1],hue,
     {shape:'tube',geometry:{points,radius:.026,segments:28}});
   }
  }
  for(let i=0;i<5;i++)led('via'+i,'通孔灯 '+(i+1),[-2.88,cy+(i-2)*1.04,-4.6],
   [.17,.12,.17],i%2?'#9450ed':'#13bdde',{shape:'cylinder',rotation:[Math.PI/2,0,0]});
  led('strip','展示板灯带',[0,.094,-4.6],[17,.054,.058],'#7c42ed');
 }else if(kind==='backdrop'){
  prop('screen','自定义背景幕',[0,1.47,-4.65],[12,6.75,.045],'#223456',0,1);
 }
 if(featured&&kind==='lab'){
  // The library camera is at waist height and much closer than the film's
  // wides. Pull both workstations into the shot, keep the middle aisle free.
  for(const o of parts){
   const [x,,z]=o.position;
   if(z>-4&&z< -2&&Math.abs(x)>3)o.position[0]-=Math.sign(x)*2.28;
  }
  for(const s of [-1,1]){
   const side=s<0?'left':'right',label=s<0?'左':'右';
   const x=2.28*s;
   // Backlit lab readouts with a signal analyser and semiconductor section.
   // Drawn from math into the same small, editable emissive maps used by the set.
   prop(side+'Frame',label+'侧仪器屏边框',[x,2.84,-4.8],[3.22,1.97,.23],'#163858',.64,.32);
   prop(side+'Display',label+'侧仪器屏',[x,2.84,-4.665],[3.07,1.82,.05],'#031025',.16,.65,
    spill(88,52,(u,v)=>{
     const x=u*88,y=v*52,r=Math.hypot(x-45,y-26);
     const a=Math.atan2(y-26,x-45);
     const grid=Math.floor(x)%8===0||Math.floor(y)%8===0;
     const tick=(Math.floor(x)%6<3&&Math.abs(y-47)<.6)||(x<16&&Math.abs(y-4)<1);
     const glow=spot((x-44)/36,(y-27)/23);
     let value=14+glow*68+(grid?26:0)+(tick?135:0);
     if(s<0){
      const rings=[0,Math.PI/3,-Math.PI/3].some(t=>Math.abs(Math.hypot(r*Math.cos(a+t),r*2.75*Math.sin(a+t))-22)<1.3);
      value+=125*Number(rings)+156*spot(r/5,0)+(Math.abs(r-17)<.65?55:0);
     }else{
      const wave=25+Math.sin(x*.155)*7+Math.sin(x*.36)*4;
      value+=142*spot(0,(y-wave)/1.35)+86*spot(0,(y-wave)/3.2);
      const bars=43-y>0&&43-y<4+14*spot((x-54)/7,0)+9*spot((x-33)/6,0);
      if(bars&&Math.floor(x)%4!==0)value+=77;
     }
     return [value*.15,value*(.52+.41*glow),value*1.6];
    }));
   led(side+'Beam',label+'侧线性灯',[s*4.18,2.52,-4.48],[.05,4.72,.07],'#396db2');
   led(side+'Skirting',label+'侧嵌灯',[s*2.25,.24,-4.6],[4.31,.045,.1],'#1f87c8');
   led(side+'Light',label+'侧顶灯',[s*2.52,4.27,-3.2],[3.29,.066,.16],'#4ab3ff');
  }
  prop('centerColumn','中央设备立柱',[0,2.33,-4.95],[.42,4.98,.16],'#0e2441',.52,.46);
  led('link','设备总线',[0,2.92,-4.82],[.045,2.11,.045],'#0879bd');
 }
 if(featured&&kind==='studio'){
  const arc=(id,name,position,radius,width,color,tilt=0)=>{
   const points=Array.from({length:29},(_,i)=>{
    const a=i*Math.PI/14;
    return [round(radius*Math.cos(a)),0,round(radius*Math.sin(a))];
   });
   led(id,name,position,[1,1,1],color,{shape:'tube',rotation:[tilt,0,0],geometry:{points,radius:width,segments:96}});
  };
  for(const o of parts)if(/(Hood|Soft)$/.test(o.id))o.position[0]-=Math.sign(o.position[0])*2.68;
  // Dimensional display riser and floating concentric ceiling softboxes.
  prop('dais','演播台底座',[0,-.09,-.1],[5.7,.13,5.7],'#344d82',.66,.25,{shape:'cylinder'});
  arc('daisRing','圆台灯环',[0,.014,-.1],2.63,.035,'#329dda');
  arc('keyRing','柔光环',[0,3.99,-2.54],2.22,.077,'#7ca1fa',.29);
  arc('keyInner','内柔光环',[0,4.12,-2.54],1.7,.029,'#cb8de4',.29);
  prop('videoWall','演播屏边框',[0,2.09,-5.21],[5.7,3.22,.14],'#111524',.32,.57);
  prop('videoPanel','数字演播屏',[0,2.09,-5.1],[5.47,3.04,.11],'#10172c',.11,.55,
   spill(112,62,(u,v)=>{
    const x=u*112,y=v*62,dx=x-56,dy=y-30;
    const r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
    const halo=spot(dx/32,dy/27);
    const wire=Math.abs(r-21)<.58||Math.abs(r-18)<.5||
     (Math.abs(r-24)<1.1&&Math.cos(a*32)>.35);
    const edge=Math.abs(x-56)>47&&Math.floor(y)%4===0;
    const glow=halo*(85+37*Math.sin(a*3+r*.33))+(wire?84:0)+(edge?66:0);
    return [glow*.29+10,glow*.58+18,glow*1.4+38];
   }));
  for(const s of [-1,1]){
   const id=s<0?'left':'right';
   led(id+'Rail','演播台侧灯',[4.72*s,2.36,-4.04],[.075,4.54,.08],'#543bba');
   led(id+'Side','侧墙饰带',[4.24*s,.48,-3.8],[1.88,.035,.08],'#237ad7');
  }
 }
 return parts;
}
const sets=Object.fromEntries(Object.keys(cinematicSets).map(id=>[id,buildSet(id)]));
const closeups={lab:buildSet('lab',true),studio:buildSet('studio',true)};
const known=new Map(Object.entries({...sets,...closeups}).flatMap(([kind,parts])=>parts.map(o=>[o.id,kind])));

export function cinematicSetOf(ir) {
 const found=ir.objects.find(o=>known.has(o.id)&&o.name.startsWith(marker));
 return found?known.get(found.id):'solid';
}

// A set is authored once, never regenerated at playback. Reapplying the
// selected template leaves edited transforms and materials intact. The editor
// owns the history transaction and can undo a full set change in one step.
function setBackdrop(ir,image){
 if(image===undefined)return ir;
 const screen=ir.objects.find(o=>o.id==='cineSet_backdrop_screen'&&o.name.startsWith(marker));
 if(!screen||!image||typeof image!=='object'||Array.isArray(image))throw Error('自定义背景图片无效');
 // Embed only Scene IR-validated bytes; preserve the image aspect ratio.
 const aspect=image.width/image.height;
 screen.scale=[Math.min(20,6.75*aspect),Math.min(6.75,20/aspect),.045];
 screen.color='#010101';
 screen.maps={emissive:image};
 return validateScene(ir);
}

export function applyCinematicSet(ir,kind,{color,image,featured=false}={}) {
 if(typeof kind!=='string'||!Object.hasOwn(cinematicSets,kind))throw Error('未知的布景模板');
 const copy=validateScene(ir);
 if(color!==undefined)copy.background=color;
 if(cinematicSetOf(copy)===kind)return setBackdrop(validateScene(copy),image);
 const source=copy.objects.filter(o=>!known.has(o.id)||!o.name.startsWith(marker));
 const stage=source.find(o=>o.id==='lessonStage'&&o.shape==='box');
 const floor=source.find(o=>o.id==='floor'&&o.shape==='box');
 const support=stage??floor;
 // For free-floating CAD projects the target lies at the part's centre,
 // not the presenter's chest. Keep the ground under the exploded assembly.
 const base=support?support.position[1]+support.scale[1]/2:
  copy.presenter?.position[1]??Math.min(0,copy.camera.target[1]-2.6);
 const template=featured&&Object.hasOwn(closeups,kind)?closeups[kind]:sets[kind];
 const added=template.filter(o=>
  !(o.id.endsWith('_ring')&&!stage)&&!(/_(floor|leftLine|rightLine|leftJoint|rightJoint)$/.test(o.id)&&floor));
 if(source.length+added.length>100)throw Error('布景超出场景的 100 个对象上限，请先减少对象或选择纯色背景');
 const ids=new Set(source.map(o=>o.id));
 for(const part of added){
  if(ids.has(part.id))throw Error('布景 ID 已被占用：'+part.id);
  const o=structuredClone(part);
  if(!o.parent)o.position[1]+=base;
  source.push(o);
 }
 // Old set objects referenced by user keyframes/labels may not be silently
 // removed: Scene IR validation rejects dangling references atomically.
 return setBackdrop(validateScene({...copy,version:added.length?2:copy.version,objects:source}),image);
}
