// A local acting phrase for the pose director. All results are ordinary,
// individually editable authoring keys, not imperative access to a rig.
const groups={all:/./,brows:/^brow/,eyes:/^eye/,cheeks:/^cheek/,mouth:/^(mouth|jaw)/};
const range=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const vector=v=>Array.isArray(v)&&v.length===2&&range(v[0],-1,1)&&range(v[1],-1,1);
const pair=(base,left,right=left)=>({[base+'Left']:left,[base+'Right']:right});
const clean=n=>Math.round(n*1e6)/1e6;
const bound=n=>Math.max(-1,Math.min(1,n));

/** Shift from visual inspection to insight, then let the smile settle.
 * The eyes lead the small nod. An authored blink hides the large saccade;
 * the brow releases first, cheeks rise before the corners peak. */
export function revelationKeys({start=0,end=4,intensity=1,holdSeconds,
  from=[-.16,-.3],to=[0,0],region='all',includeGaze=true}={}){
  const span=end-start;
  if(!range(start,0,30)||!range(end,0,30)||span<.1||!range(intensity,0,1)||
    !vector(from)||!vector(to)||typeof includeGaze!=='boolean'||
    typeof region!=='string'||!Object.hasOwn(groups,region)||
    (holdSeconds!==undefined&&!range(holdSeconds,0,span)))throw RangeError('Alan: invalid acting range, gaze or region');

  // Keep closure physiologically short even in a long take. Very short
  // fragments omit the blink rather than collapsing several keys in one frame.
  const hold=Math.max(.18*span,Math.min(holdSeconds??span*.36,span*.68));
  const rest=span-hold, blink=Math.min(.075,rest*.085), full=region==='all';
  const at=t=>Math.min(end,Math.max(start,clean(start+t)));
  const keys=[];
  const put=(t,lane,value)=>keys.push({op:'motion.key',lane,time:at(t),value,ease:'smooth'});
  function beat(t,preset,strength,inner,outer,furrow,aperture,cheek,smile,jaw,closure=0){
    const [l,r]=aperture;
    const controls={browInnerUp:inner,...pair('browOuterUp',...outer),...pair('browDown',...furrow),
      ...pair('eyeWide',Math.max(0,l),Math.max(0,r)),...pair('eyeSquint',Math.max(0,-l),Math.max(0,-r)),
      ...pair('eyeBlink',closure,closure*.994),...pair('cheekSquint',cheek,cheek*.95),
      ...pair('mouthSmile',...smile),...pair('mouthFrown',0,Math.max(0,furrow[1]-.15)*.48),
      ...pair('mouthUpperUp',cheek*.46,cheek*.42),...pair('mouthLowerDown',jaw*.49),
      mouthFunnel:Math.max(0,inner-cheek)*.25,jawOpen:jaw};
    const faceControls=Object.fromEntries(Object.entries(controls).filter(([k])=>groups[region].test(k))
      .map(([k,v])=>[k,clean(/^eyeBlink/.test(k)?v:v*intensity)]));
    put(t,'face',full?{expression:preset,intensity:clean(strength*intensity),faceControls}:{faceControls});
  }
  beat(0,'curious',.18,.12,[.15,.08],[.06,.16],[.04,-.08],.03,[.02,.01],.05);
  beat(hold*.49,'curious',.58,.32,[.67,.05],[.11,.53],[.19,-.31],.08,[0,0],.12);
  beat(hold,'curious',.65,.28,[.57,.04],[.18,.62],[.08,-.33],.11,[0,0],.08);
  if(span>=.9)beat(hold+blink,'curious',.33,.26,[.42,.15],[.11,.24],[0,0],.07,[0,0],.07,1);
  const rise=hold+Math.min(rest*.27,blink*2.9);
  beat(rise,'surprised',.38,.83,[.79,.74],[0,0],[.46,.41],.08,[.06,.04],.23);
  beat(rise+(end-start-rise)*.12,'surprised',.46,.71,[.69,.62],[0,0],[.31,.29],.17,[.14,.1],.49);
  beat(rise+(end-start-rise)*.32,'smile',.64,.47,[.49,.47],[0,0],[.05,.02],.47,[.46,.38],.24);
  beat(rise+(end-start-rise)*.59,'happy',.8,.39,[.41,.37],[0,0],[-.29,-.26],.76,[.81,.76],.18);
  beat(rise+(end-start-rise)*.81,'happy',.73,.32,[.35,.3],[0,0],[-.23,-.22],.68,[.76,.7],.13);
  beat(span,'smile',.59,.26,[.31,.28],[0,0],[-.15,-.12],.49,[.66,.61],.06);

  if(includeGaze&&(full||region==='eyes')){
    const shift=(x,y)=>[bound(from[0]+x),bound(from[1]+y)];
    const eye=(time,gaze,Head)=>put(time,'gaze',{gaze:[...gaze],...(full?{bones:{Head:Head.map(n=>clean(n*intensity))}}:{})});
    eye(0,from,[.04,0,0]);
    eye(hold,shift(-.045,.025),[.086,.008,.046]);
    eye(rise,shift(.083,.102),[-.029,.01,-.008]);
    eye(rise+(span-rise)*.44,to,[.028,-.006,-.02]);
    eye(span,to,[0,0,0]);
  }
  return keys.sort((a,b)=>a.time-b.time);
}
