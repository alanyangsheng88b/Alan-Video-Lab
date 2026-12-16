/** Alan Motion Engine. A closed SceneIR v2 extension; no assets, clock, DOM or eval. */
import { plates } from './motion-plates.mjs';
export { rcPoint } from './motion-plates.mjs';

// Authored intervals in 1/30 s units of each 6s Toolkit v2.4 plate, not project time.
// Project seconds are always supplied by Video Lab. Stretching a clip retimes the cues too.
const defaults = {
  type: {"title":"信号正在成形","subtitle":"SIGNAL / TAKES FORM","reveal":[10,50],"characterGap":4,"clipExit":[145,175],"audioCues":[18,62,124],"color":"#ffae63","labels":["逐字节奏","遮罩显影","色彩层级"]},
  ui: {"title":"一眼看懂","subtitle":"LIVE SIGNAL WORKBENCH","expand":[29,57],"switch":[88,115],"audioCues":[29,88,126],"color":"#69e8dc","station":"SIGNAL STATION","labels":["信号概览","采样校准"],"sampleRate":48,"buffer":256},
  science: {"title":"边沿不是瞬间","subtitle":"RC STEP RESPONSE","charge":[29,123],"audioCues":[29,60,120],"color":"#ffce73","resistance":1000,"capacitance":1,"voltage":5,"windowMs":3},
  cinema: {"title":"捕捉不可见","subtitle":"THE SIGNAL OBSERVATORY","approach":[0,126],"iris":[158,179],"audioCues":[16,76,145],"color":"#f8cd90","particleCount":90},
  text: {"title":"输入标题","subtitle":"ALAN / MOTION"},
  subtitle: {"title":"这是一行动态字幕"},
  shape: {"title":"图形","shape":"circle"},
  particles: {"title":"粒子","particleCount":100},
  group: {"title":"组合"},
};
const tones={type:110,ui:98,science:130.81,cinema:73.42};
const propertyRanges = {x:[-2,2],y:[-2,2],scale:[.02,5],opacity:[0,1],rotation:[-3600,3600],intensity:[0,2]};
const transforms=Object.keys(propertyRanges);
const common=['id','kind','title','subtitle','start','end','color','font','speed','volume','blend','mask','hidden','parent','path','keys',...transforms];
const limit=(v,lo=0,hi=1)=> Math.min(hi,Math.max(lo,v));
function reject(label){throw Error('Scene IR motion: invalid '+label)}
function pick(k,values){if(!values.includes(k))reject('option');return k}
function number(v,lo,hi){if(!Number.isFinite(v)||v<lo||v>hi)reject('number');return v}
function list(a,min,max){if(!Array.isArray(a)||a.length<min||a.length>max)reject('array length');return a}
function id(s){if(typeof s!=='string'||!/^[A-Za-z][\w-]{0,39}$/.test(s))reject('layer id');return s}
function string(s,len){if(typeof s!=='string'||s.length>len)reject('text');return s}
function record(v,keys){
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype||Object.keys(v).some(k=>!keys.includes(k)))reject('field');
}
const layerKind=k=>pick(k,Object.keys(defaults));

export function motionLayer(kind,idValue,duration=6) {
  layerKind(kind);
  const plate=Object.hasOwn(tones,kind);
  return {
    id:id(idValue),kind,title:'',subtitle:'',start:0,end:number(duration,.001,60),
    x:0,y:0,scale:1,rotation:0,opacity:1,color:'#8cebee',font:'sans',
    intensity:1,speed:1,volume:plate ? .85 : 1,blend:'source-over',mask:'none',
    hidden:false,keys:[],...structuredClone(defaults[kind])
  };
}
export function motionTemplate(kind,orientation='landscape',duration=6) {
  pick(orientation,['portrait','landscape']);
  return {version:1,orientation,safeArea:.06,transparent:false,layers:kind==='blank'?[]:[motionLayer(kind,'mg1',duration)]};
}
function interval(v,n=2){
  let prior=-1;
  return list(v,n,n).map(value=>{
    if(number(value,0,180)<=prior)reject('cue order');
    return prior=value;
  });
}
function validateKeys(keys,duration) {
  let last=-1;
  return list(keys,0,120).map(k=>{
    record(k,['time','ease','bezier',...transforms]);
    const time=number(k.time,0,duration);
    if(time<=last)reject('key order');
    last=time;
    const key={time};
    if(k.ease!==undefined)key.ease=pick(k.ease,['linear','smooth','hold','bezier','elastic']);
    if(k.bezier!==undefined){
      const b=list(k.bezier,4,4).map((v,i)=>i%2?number(v,-2,3):number(v,0,1));
      if(b[0]>b[2])reject('bezier order');
      key.bezier=b;
    }
    if(!transforms.some(k0=>k[k0]!==undefined))reject('empty key');
    for(const name of transforms)if(k[name]!==undefined)key[name]=number(k[name],...propertyRanges[name]);
    return key;
  });
}
function validateLayer(raw,duration){
  const kind=layerKind(raw?.kind);
  record(raw,[...common,...Object.keys(defaults[kind]),...(kind==='text'?['backdrop']:[])]);
  if(raw.backdrop!==undefined)pick(raw.backdrop,['scrim']);
  const l={...motionLayer(kind,raw.id,duration),...raw};
  if(number(l.end,0,duration)<=number(l.start,0,duration))reject('clip interval');
  string(l.title,100);string(l.subtitle,120);
  if(typeof l.hidden!=='boolean')reject('hidden');
  if(typeof l.color!=='string'||!/^#[0-9a-f]{6}$/i.test(l.color))reject('color');
  pick(l.font,['sans','mono','serif']); pick(l.blend,['source-over','screen','multiply','lighter','overlay']); pick(l.mask,['none','circle','wipe']);
  for(const name of transforms)number(l[name],...propertyRanges[name]);
  number(l.speed,.1,4); number(l.volume,0,1);
  if(l.parent!==undefined)id(l.parent);
  if(l.path!==undefined)l.path=list(l.path,2,32).map(xy=>list(xy,2,2).map(v=>number(v,-2,2)));
  l.keys=validateKeys(l.keys,duration);
  if(Object.hasOwn(tones,kind))l.audioCues=interval(l.audioCues,3);
  for (const name of ['reveal','clipExit','switch','expand','charge','approach','iris']) {
    if(l[name]!==undefined)l[name]=interval(l[name]);
  }
  if(kind==='type'||kind==='ui'){
    const n=kind==='type'?3:2;
    l.labels=list(l.labels,n,n).map(v=>string(v,kind==='type'?30:12));
  }
  switch(kind){
    case 'type': number(l.characterGap,0,20); break;
    case 'ui':
      string(l.station,60); number(l.sampleRate,1,768); number(l.buffer,1,65536); break;
    case 'science':
      number(l.resistance,.001,1e8);number(l.capacitance,.000001,1e6);number(l.voltage,.001,1e4);number(l.windowMs,.000001,1e8);break;
    case 'cinema': case 'particles':
      if(!Number.isInteger(number(l.particleCount,1,500)))reject('integer count');break;
    case 'shape': pick(l.shape,['rect','circle','line']);break;
  }
  return l;
}
export function validateMotion(m,duration){
  number(duration,.001,60);
  record(m,['version','orientation','safeArea','transparent','layers']);
  if(m.version!==1||typeof m.transparent!=='boolean')reject('version/transparent');
  const orientation=pick(m.orientation,['portrait','landscape']),safeArea=number(m.safeArea,0,.25);
  const layers=list(m.layers,0,32).map(l=>validateLayer(l,duration)),byId=new Map(layers.map(l=>[l.id,l]));
  if(byId.size!==layers.length)reject('duplicate id');
  for(let l of layers) {
    let depth=0;
    while(l.parent!==undefined){
      l=byId.get(l.parent);
      if(l?.kind!=='group'||++depth>4)reject('group chain');
    }
  }
  return {version:1,orientation,safeArea,transparent:m.transparent,layers};
}

// Match SceneIR's outgoing easing semantics. No scene-ir import: worker remains DOM-free.
function ease(t,key) {
  if(t<=0||t>=1)return t;
  switch(key.ease) {
    case 'hold':return 0;
    case 'smooth':return t*t*(3-2*t);
    case 'elastic':return 1-2**(-8*t)*Math.cos(t*Math.PI*4.5);
    case 'bezier':{
      const [x1,y1,x2,y2]=key.bezier??[.25,.1,.25,1];
      const cube=(s,a,b)=>3*(1-s)**2*s*a+3*(1-s)*s*s*b+s**3;
      let lo=0,hi=1;
      for(let i=0;i<24;i++){
        const mid=(lo+hi)/2;
        if(cube(mid,x1,x2)<t)lo=mid;else hi=mid;
      }
      return cube((lo+hi)/2,y1,y2);
    }
    default:return t;
  }
}
function travel(path,p,axis) {
  const u=limit(p)*(path.length-1),i=Math.min(path.length-2,Math.floor(u)),x=u-i;
  const at=j=>path[limit(i+j,0,path.length-1)][axis],a=at(-1),b=at(0),c=at(1),d=at(2);
  return b+.5*x*((c-a)+x*((2*a-5*b+4*c-d)+x*(-a+3*b-3*c+d)));
}
export function sampleMotionLayer(layer,time){
  const out={...layer};
  for(const prop of transforms){
    let prev,next;
    for(const k of layer.keys) {
      if(k[prop]===undefined)continue;
      if(k.time>time){next=k;break}
      prev=k;
    }
    if(prev&&next) {
      out[prop]=limit(prev[prop]+(next[prop]-prev[prop])*ease((time-prev.time)/(next.time-prev.time),prev),...propertyRanges[prop]);
    } else out[prop]=prev?.[prop]??next?.[prop]??layer[prop];
  }
  if(layer.path){
    const progress=(time-layer.start)*layer.speed/(layer.end-layer.start);
    out.x+=travel(layer.path,progress,0);
    out.y+=travel(layer.path,progress,1);
  }
  return out;
}

// Flatten once per composition (never cache mutable SceneIR). Order remains array order;
// grouping inherits transform, opacity, blend, mask, interval and audio gain.
function stack(layers) {
  const byId=new Map(layers.map(l=>[l.id,l]));
  return layers.filter(l=>l.kind!=='group').map(l=>{
    const chain=[l];
    while(l.parent!==undefined){
      l=byId.get(l.parent);
      if(l?.kind!=='group'||chain.length>4)reject('group chain');
      chain.unshift(l);
    }
    return chain;
  });
}
function progress(d,t){return limit((t-d.start)*d.speed/(d.end-d.start))}
function apply(c,d,t,w,h){
  c.globalAlpha*=d.opacity;
  if(d.blend!=='source-over')c.globalCompositeOperation=d.blend;
  c.translate(w*(.5+d.x),h*(.5+d.y));
  c.rotate(d.rotation*Math.PI/180); c.scale(d.scale,d.scale); c.translate(-w*.5,-h*.5);
  if(d.mask!=='none'){
    c.beginPath();
    if(d.mask==='circle')c.arc(w/2,h/2,Math.min(w,h)*.455,0,2*Math.PI);
    else c.rect(0,0,w*ease(limit(progress(d,t)*3),{ease:'smooth'}),h);
    c.clip();
  }
}
/** Draw over the current stage; caller clears the stage before each frame. */
export function drawMotion(ctx,motion,time,width=ctx.canvas.width,height=ctx.canvas.height) {
  if(!motion)return;
  const portrait=motion.orientation==='portrait', w=portrait?900:1600,h=portrait?1600:900;
  // Preserve aspect even when the editor has not resized its canvas yet.
  const size=Math.min(width/w,height/h);
  for(const chain of stack(motion.layers)){
    if(chain.some(d=>d.hidden||time<d.start||time>=d.end))continue;
    ctx.save();
    try{
      ctx.translate((width-size*w)*.5,(height-size*h)*.5);
      ctx.scale(size,size);
      // Only explicit scrim titles enforce the composition safe zone. Legacy
      // layers retain their original rendered canvas and transform semantics.
      const safe=chain.at(-1).backdrop==='scrim'?motion.safeArea:0;
      ctx.beginPath();ctx.rect(w*safe,h*safe,w*(1-2*safe),h*(1-2*safe));ctx.clip();
      let d;
      for(const node of chain) {
        d=sampleMotionLayer(node,time);
        apply(ctx,d,time,w,h);
      }
      d.transparent=motion.transparent;
      const frame=Math.min(179,Math.floor(progress(d,time)*180+1e-8));
      plates[d.kind](ctx,w,h,portrait,frame,d);
    } finally {ctx.restore()}
  }
}

/** Local synthesis, no recorded media. Sample positions use the same clip-local cue map. */
export function motionAudio(motion,duration,rate=48000) {
  number(duration,.001,60);number(rate,8000,96000);
  const output=new Float32Array(Math.round(duration*rate));
  for(const chain of stack(motion?.layers??[])){
    const d=chain.at(-1), root=tones[d.kind];
    if(!root||chain.some(layer=>layer.hidden||!layer.volume))continue;
    const start=Math.max(...chain.map(l=>l.start)), end=Math.min(duration,...chain.map(l=>l.end));
    const gain=chain.reduce((a,l)=>a*l.volume,1),length=d.end-d.start;
    const cues=d.audioCues.map(f=>f/180*length/d.speed);
    const pi=Math.PI*2;
    for(let i=Math.max(0,Math.ceil(start*rate));i<end*rate&&i<output.length;i++){
      const t=i/rate-d.start,fade=Math.min(1,(i/rate-start)/.18,(end-i/rate)/.24);
      let a=fade*(.047*Math.sin(pi*root*t)+.022*Math.sin(pi*root*1.5*t)+.012*Math.sin(pi*root*2.01*t));
      for(let j=0;j<cues.length;j++){
        const dt=t-cues[j];
        if(dt>=0&&dt<.21) a+=.105*Math.min(1,dt/.009)*Math.exp(-dt*27)*Math.sin(pi*(j===0?540:j===1?720:880)*dt);
      }
      output[i]+=gain*a;
    }
  }
  for(let i=0;i<output.length;i++)output[i]=limit(output[i],-1,1);
  return output;
}
