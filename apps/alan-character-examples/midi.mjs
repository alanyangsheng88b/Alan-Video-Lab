// Standard MIDI File format 0/1. No external feeds or executable content.
const MAX_BYTES=2*1024*1024, MAX_TICKS=0x7fffffff;
const fail=()=>{throw new Error('不是受支持的标准 MIDI 文件（格式 0/1、PPQ 时钟）')};
export function parseMIDI(data){
 if(!(data instanceof Uint8Array)||data.length<22||data.length>MAX_BYTES)fail();
 const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const tag=p=>String.fromCharCode(...data.subarray(p,p+4));
 if(tag(0)!=='MThd'||v.getUint32(4)!==6)fail();
 const format=v.getUint16(8), count=v.getUint16(10),ppq=v.getUint16(12);
 if(format>1||!count||count>64||(format===0&&count!==1)||!ppq||ppq>0x7fff)fail();
 const queue=[];
 let p=14,serial=0;
 for(let track=0;track<count;track++){
  if(p+8>data.length||tag(p)!=='MTrk')fail();
  const end=p+8+v.getUint32(p+4);p+=8;
  if(end>data.length)fail();
  let tick=0,last=0;
  const one=()=>{if(p>=end)fail();return data[p++]};
  const skip=(n)=>{if(n<0||p+n>end)fail();p+=n};
  const vlq=()=>{let n=0;for(let i=0;i<4;i++){const b=one();n=n*128+(b&127);if(b<128)return n}fail()};
  while(p<end){
   tick+=vlq();if(tick>MAX_TICKS||serial>300000)fail();
   let status=one(),first;
   if(status<128){if(!last)fail();first=status;status=last}
   if(status===255){
    const type=one(),n=vlq();
    if(n===3&&type===81){const tempo=(one()<<16)+(one()<<8)+one();if(!tempo)fail();queue.push({tick,serial:serial++,tempo})}
    else skip(n);
    if(type===47&&n!==0)fail();
   }else if(status===240||status===247){last=0;skip(vlq())}
   else if(status>=128&&status<240){
    last=status;
    const a=first??one(),op=status&240;
    const b=op===192||op===208?0:one();
    if(a>127||b>127)fail();
    if(op===128||op===144)queue.push({tick,serial:serial++,channel:status&15,note:a,velocity:op===144?b:0});
   }else fail();
  }
 }
 if(p!==data.length)fail();
 queue.sort((a,b)=>a.tick-b.tick||a.serial-b.serial);
 const events=[];
 let tempo=500000,tick=0,time=0;
 for(const e of queue){time+=(e.tick-tick)*tempo/(1e6*ppq);tick=e.tick;if(e.tempo){tempo=e.tempo;continue}if(time>600||events.length>=25000)fail();
  events.push({time,note:e.note,velocity:e.velocity,channel:e.channel});
 }
 if(!events.some(e=>e.velocity>0))throw Error('MIDI 没有可演奏的音符');
 return events;
}
export function decodeNote(data){
 if(!data||data.length!==3)return null;
 const [status,note,vel]=data,op=status&240;
 if((op!==128&&op!==144)||note>127||vel>127)return null;
 return {channel:status&15,note,velocity:op===144?vel:0};
}
const fingers=['Thumb','Index','Middle','Ring','Pinky'];
const MAX_KEYS=128;
export function createMidiPerformance(actor,clock){
 const notes=new Map();
 let previous=new Set(),last=null;
 function event(e){
  if(!e)return;
  const key=e.channel*MAX_KEYS+e.note;
  if(e.velocity){notes.set(key,{...e,start:clock(),release:0});last=e}
  else if(notes.has(key)) notes.get(key).release=clock();
 }
 function frame(){
  const now=clock(),spread={Left:0,Right:0},active=new Map();
  for(const [key,e] of notes){
   const age=now-e.start, fade=e.release?Math.max(0,1-(now-e.release)/.18):1;
   if(!fade||age>10){notes.delete(key);continue}
   const side=e.note<60?'Left':'Right',idx=(e.note+(side==='Left'?3:0))%5, finger=fingers[idx];
   const power=e.velocity/127*fade*(.30+.70*Math.max(0,1-age/.14));
   const id=side+finger, prior=active.get(id);
   if(!prior||power>prior.power)active.set(id,{side,finger,power,note:e.note});
   spread[side]=Math.max(spread[side],power);
  }
  const bones={};
  for(const id of previous){
   if(active.has(id))continue;
   for(let n=1;n<=3;n++){const side=id.startsWith('Left')?'Left':'Right'; bones[side+'Hand'+id.slice(side.length)+n]=null;}
  }
  for(const {side,finger,power} of active.values()){
   for(let n=1;n<=3;n++)bones[side+'Hand'+finger+n]=[(side==='Left'?1:-1)*(.17+n*.08)*power,0,.10*power];
  }
  for(const side of ['Left','Right'])if(spread[side]||previous.size)bones[side+'Hand']=[(side==='Left'?1:-1)*.30*spread[side],0,0];
  if(Object.keys(bones).length)actor.setBones(bones);
  previous=new Set(active.keys());
  return {active:active.size,last,left:spread.Left,right:spread.Right};
 }
 return {event,frame,reset(){notes.clear();frame();last=null},get active(){return notes.size>0||previous.size>0}};
}
// A literal SMF byte fixture (CF track), not injected synthetic browser events.
export const sampleMidi=Uint8Array.from([
 77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,0,0,0,30,
 0,144,52,96,0,144,64,84,129,112,128,52,0,0,128,64,0,
 120,144,67,112,129,112,128,67,0,0,255,47,0
]);
