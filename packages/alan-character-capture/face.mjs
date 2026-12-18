// One-way conversion: caller retains the original per-PTS detector records.
// No identity descriptor, calibrated landmarks or media leave the host here.
import {Euler,Quaternion} from 'three';
import {clampRotation} from '../alan-character-rig/solver.mjs';
import {FACE_CONTROLS} from '../alan-character-core/catalog.mjs';
import {speechChannel} from '../alan-character-timeline/schema.mjs';

// The pinned Face Landmarker emits 52 labels INCLUDING _neutral. The rig
// has 52 anatomical axes instead: tongueOut is editable, never observed.
export const CAPTURED_FACE_NAMES=Object.freeze(FACE_CONTROLS.map(x=>x.id).filter(x=>x!=='tongueOut'));
const scoreNames=new Map(CAPTURED_FACE_NAMES.map(x=>[x.toLowerCase(),x]));
const flip=name=>name.replace(/(Left|Right)$/,side=>side==='Left'?'Right':'Left');
const limit=(n,min,max)=>Math.max(min,Math.min(max,n));
const unit=n=>limit(n,0,1);
const rounded=n=>Math.round(n*1e5)/1e5;
const median=a=>{
  if(!a.length)return 0;
  const sorted=a.slice().sort((x,y)=>x-y);
  return (sorted[(a.length-1)>>1]+sorted[a.length>>1])*.5;
};

function readScores(face,mirror) {
  if(!face?.blendshapes || typeof face.blendshapes!=='object')return null;
  const scores={};
  for(const [key,value] of Object.entries(face.blendshapes)){
    if(key.length>64||!Number.isFinite(value))continue;
    const name=scoreNames.get(key.replace(/[ _.-]/g,'').toLowerCase());
    if(name)scores[mirror?flip(name):name]=unit(value);
  }
  return Object.keys(scores).length?scores:null;
}

// MediaPipe's canonical face -> camera matrix, column-major, y up; remove
// column scale and translation. Never turn its translation into metric depth.
// XYZ Euler is restricted to the frontal hemisphere to avoid singular flips.
export function faceAngles(matrix,mirror=false){
  if(!matrix||matrix.length!==16||!Array.from(matrix).every(Number.isFinite))return null;
  const axis=i=>{
    const a=[matrix[i],matrix[i+1],matrix[i+2]],n=Math.hypot(...a);
    return n<1e-6?null:a.map(v=>v/n);
  };
  const u=axis(0),v=axis(4),w=axis(8);
  if(!u||!v||!w||w[2]<=.05)return null;
  const det=u[0]*(v[1]*w[2]-v[2]*w[1])+u[1]*(v[2]*w[0]-v[0]*w[2])+u[2]*(v[0]*w[1]-v[1]*w[0]);
  if(det<.95)return null;
  const sign=mirror?-1:1;
  return [Math.atan2(-w[1],w[2]),sign*Math.asin(limit(w[0],-1,1)),sign*Math.atan2(-v[0],u[0])];
}

// Blendshapes can miss a subtle smile under a beard or a blink on a
// narrow lid. When the user declares a neutral interval, measure changes
// in the roll-corrected image plane, in units of projected intercanthal
// span. These are local, temporary ratios, never an identity descriptor.
// Do not infer from this projection in profile or a partial face.
function measureFace({width,height,face},angles,mirror){
  const m=face?.landmarks;
  if(!m||m.length<468||!(width>0&&height>0)||!Number.isFinite(width+height)||
    (angles&&(Math.abs(angles[0])>.52||Math.abs(angles[1])>.58)))return null;
  const indices=[33,263,159,145,386,374,117,346,105,334,61,291,13,14];
  if(indices.some(i=>!m[i]||![m[i].x,m[i].y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))return null;
  const ratio=height/width;
  const dx=m[263].x-m[33].x,dy=(m[263].y-m[33].y)*ratio;
  const span=Math.hypot(dx,dy);
  if(dx<=0||span*width<35)return null;
  const vertical=(i,j)=>((m[i].y-m[j].y)*ratio*dx-(m[i].x-m[j].x)*dy)/(span*span);
  const measures={width:Math.hypot(m[291].x-m[61].x,(m[291].y-m[61].y)*ratio)/span,open:vertical(14,13)};
  for(const [side,outer,lower,upper,lip,cheek,brow] of [['Right',33,145,159,61,117,105],['Left',263,374,386,291,346,334]]){
    const name=mirror?flip(side):side;
    measures['lid'+name]=vertical(lower,upper);
    measures['corner'+name]=vertical(13,lip);
    measures['cheek'+name]=vertical(outer,cheek);
    measures['brow'+name]=vertical(outer,brow);
  }
  return measures;
}
function motionEvidence(row,base){
  const m=row.measures,ref=base.measures;
  if(!m||!ref)return {};
  const floor={};
  for(const side of ['Left','Right']){
    const delta=key=>m[key+side]-ref[key+side];
    const opening=ref['lid'+side];
    if(opening>.028){
      const ratio=m['lid'+side]/opening;
      floor['eyeBlink'+side]=unit((.69-ratio)/.49);
      floor['eyeWide'+side]=unit((ratio-1.09)/.96)*.94;
    }
    floor['browOuterUp'+side]=unit((delta('brow')-.008)/.118);
    // Require horizontal spread AND corner lift, so speech and an isolated
    // blink do not trigger a smile. Corroborate cheek lift separately.
    const smile=unit(Math.min((delta('corner')-.006)/.085,(m.width-ref.width-.012)/.137));
    floor['mouthSmile'+side]=smile;
    floor['cheekSquint'+side]=Math.min(smile*.81,unit((delta('cheek')-.004)/.054));
  }
  floor.jawOpen=unit((m.open-ref.open-.011)/.29);
  return floor;
}
function observation(frame,mirror){
  const scores=readScores(frame.face,mirror);
  if(!scores)return null;
  const angles=faceAngles(frame.face.matrix,mirror);
  // This reliability indicator is a coverage/obliquity estimate, not
  // a recognition probability or an invented score for each landmark.
  const coverage=Object.keys(scores).length/CAPTURED_FACE_NAMES.length;
  const view=angles?Math.max(.3,Math.cos(angles[1])):.75;
  const quality=Number.isFinite(frame.face.confidence)?unit(frame.face.confidence):1;
  return {t:frame.t,scores,angles,measures:measureFace(frame,angles,mirror),confidence:rounded(Math.min(coverage,view,quality)),occluded:false};
}

function readFrames(frames,mirror){
  let last=-Infinity;
  return frames.map(f=>{
    if(!Number.isFinite(f?.t)||f.t<=last)throw RangeError('面部捕捉需要严格递增的视频时间戳');
    last=f.t;
    return observation(f,mirror);
  });
}

function baseline(observations,neutral){
  const first=observations.find(Boolean)?.t??0;
  const t0=neutral===true?first:neutral?.t0;
  const t1=neutral===true?first+.4:neutral?.t1;
  if(neutral&&(!Number.isFinite(t0)||!Number.isFinite(t1)||t0>t1))throw RangeError('无效的面部校准区间');
  const rows=neutral?observations.filter(f=>f&&f.t>=t0&&f.t<=t1):[];
  // Never subtract a blink, a fully opened jaw, or a large pre-existing
  // smile as rest. Genuine still expressions survive imperfect calibration.
  const offsets=Object.fromEntries(CAPTURED_FACE_NAMES.map(name=>{
    const rest=median(rows.map(f=>f.scores[name]).filter(Number.isFinite));
    const cap=/^eyeBlink|jawOpen/.test(name)?.18:/^eyeLook/.test(name)?.45:.33;
    return [name,Math.min(cap,rest)];
  }));
  const angles=[0,1,2].map(i=>median(rows.filter(f=>f.angles).map(f=>f.angles[i])));
  const geometry=rows.map(f=>f.measures).filter(Boolean);
  const measures=geometry.length?Object.fromEntries(Object.keys(geometry[0]).map(k=>[k,median(geometry.map(f=>f[k]))])):null;
  return {samples:rows.length,offsets,angles,measures};
}

// A neutral interval uses absolute reference times. Caller can persist this
// compact calibration instead of the source recording or facial landmarks.
export function calibrateFace(frames,{neutral=true,mirror=false}={}){
  const {measures,...profile}=baseline(readFrames(frames,mirror),neutral);
  return {...profile,landmarkCalibration:!!measures};
}

function mix(a,b,f){return a+(b-a)*f;}
function bridge(frames,rows){
  let last=-1;
  for(let i=0;i<rows.length;i++){
    const b=rows[i];if(!b)continue;
    const a=rows[last];last=i;
    if(!a||b.t-a.t>.18)continue;
    for(let j=i-1;j>=0&&!rows[j];j--){
      const t=frames[j].t,u=(t-a.t)/(b.t-a.t);
      const scores={};
      for(const name of CAPTURED_FACE_NAMES)if(Object.hasOwn(a.scores,name)&&Object.hasOwn(b.scores,name))
        scores[name]=mix(a.scores[name],b.scores[name],u);
      rows[j]={t,scores,angles:a.angles&&b.angles?a.angles.map((x,k)=>mix(x,b.angles[k],u)):null,
        confidence:Math.min(.4,a.confidence*.5,b.confidence*.5),occluded:true};
    }
  }
}

function suppressOpposition(weights,left,right){
  const val=weights[left]-weights[right];
  weights[left]=Math.max(0,val);weights[right]=Math.max(0,-val);
}
function constrain(weights){
  for(const axis of ['mouth','jaw'])suppressOpposition(weights,axis+'Left',axis+'Right');
  for(const side of ['Left','Right']){
    for(const [a,b] of [['eyeLookIn','eyeLookOut'],['eyeLookUp','eyeLookDown'],['mouthSmile','mouthFrown'],
      ['eyeWide','eyeSquint'],['browDown','browOuterUp']])suppressOpposition(weights,a+side,b+side);
    const blink=weights['eyeBlink'+side];
    for(const action of ['eyeWide','eyeSquint'])weights[action+side]=Math.min(1-blink,weights[action+side]);
  }
  // Share the close-up G4 silhouette budget with the jaw. V11's actual rig
  // also applies the measured lip seal, press and antagonist corrections.
  const corners=Math.max(weights.mouthSmileLeft,weights.mouthSmileRight,weights.mouthFrownLeft,weights.mouthFrownRight);
  const d=Math.max(1,weights.jawOpen+corners);
  for(const key of ['jawOpen','mouthSmileLeft','mouthSmileRight','mouthFrownLeft','mouthFrownRight'])weights[key]/=d;
  for(const key of CAPTURED_FACE_NAMES)weights[key]=rounded(unit(weights[key]));
}

// Bind around the measured V11.3 G4 attention orientation, not stage XYZ.
// localOffset = inverse(Qworld) * cameraDelta^weight * Qworld.
// Without this transform the rig's ~90 degree heading turns pitch into roll.
// Re-measure if the canonical rig or the neutral pose changes.
const carrier={
  Head:new Quaternion(.05706594,-.76023186,-.06934345,.64341471).normalize(),
  Neck:new Quaternion(.05754262,-.76464951,-.06894839,.63815837).normalize()
};
export function faceBones(angles){
  if(!angles)return {};
  const delta=new Quaternion().setFromEuler(new Euler(...angles,'XYZ'));
  function local(name,amount){
    const q=carrier[name];
    const offset=q.clone().invert().multiply(new Quaternion().slerp(delta,amount)).multiply(q);
    const xyz=new Euler().setFromQuaternion(offset,'XYZ').toArray().slice(0,3).map(rounded);
    return clampRotation(name,xyz);
  }
  return {Head:local('Head',.74),Neck:local('Neck',.26)};
}

function convert(row,rows,i,base,opts){
  if(!row)return null;
  const {mode,strength,gains}=opts;
  // Centered kernel tied to presentation timestamps. No causal phase lag,
  // and no smoothing across a long dropout or a cut. Keep blink peaks.
  const neighbours=mode==='faithful'||row.occluded?[]:[rows[i-1],rows[i+1]].filter(
    f=>f&&!f.occluded&&Math.abs(row.t-f.t)<.16);
  function smooth(v,get,tau){
    let sum=v,total=1;
    for(const f of neighbours){
      const n=get(f);
      if(!Number.isFinite(n))continue;
      const weight=.54*Math.exp(-Math.abs(f.t-row.t)/tau);
      sum+=weight*n;total+=weight;
    }
    return sum/total;
  }
  const controls={};
  const observed=mode==='faithful'?{}:motionEvidence(row,base);
  for(const name of CAPTURED_FACE_NAMES){
    const sample=row.scores[name]??0;
    const blink=name.startsWith('eyeBlink');
    const processed=blink?sample:smooth(sample,f=>f.scores[name],speechChannel(name)?.034:.08);
    const rest=base.offsets[name];
    const x=unit((processed-rest)/(1-rest));
    const gain=Number.isFinite(gains?.[name])?limit(gains[name],0,2):1;
    const cleaned=mode==='faithful'?x:blink?unit((x-.035)*1.15):x*(1+.095*(1-x));
    const measured=Math.max(cleaned,observed[name]??0);
    const shaped=mode==='cartoon'&&!blink?1-(1-measured)**1.25:measured;
    controls[name]=unit(shaped*strength*gain);
  }
  controls.tongueOut=0;
  constrain(controls);
  // Preserve the four original paired axes in .controls. The public lane
  // uses a signed binocular gaze so manual edits aren't masked by explicit
  // eyeLook overrides at the lower-level presenter.
  const c=controls;
  const gaze=[(c.eyeLookOutLeft-c.eyeLookInLeft+c.eyeLookInRight-c.eyeLookOutRight)*.5,
    (c.eyeLookUpLeft-c.eyeLookDownLeft+c.eyeLookUpRight-c.eyeLookDownRight)*.5].map(rounded);
  const mouth={},eyebrowsAndFace={};
  for(const name of CAPTURED_FACE_NAMES){
    if(name.startsWith('eyeLook'))continue;
    (speechChannel(name)?mouth:eyebrowsAndFace)[name]=controls[name];
  }
  const angles=row.angles?row.angles.map((value,k)=>{
    const a=smooth(value,f=>f.angles?.[k],.09)-base.angles[k];
    const limitRad=[.64,.95,.59][k];
    return rounded(limit(a*(mode==='cartoon'?1.09:1),-limitRad,limitRad));
  }):null;
  const bones=faceBones(angles);
  return {t:row.t,occluded:row.occluded,confidence:row.confidence,controls,angles,
    face:{faceControls:eyebrowsAndFace,expression:'neutral',intensity:1},
    speech:{faceControls:mouth,intensity:1},gaze:{bones,gaze}};
}

/**
 * Return samples on the same clock and with exactly the same indices.
 * null = no usable observation; short gaps are explicitly low-confidence.
 * Raw source scores stay immutable in the input records. The speech lane is
 * visible lip/jaw movement only: no syllable, phoneme or audio attribution.
 */
export function retargetFaces(frames,{mode='natural',strength=1,gains={},mirror=false,neutral=false}={}){
  if(!['faithful','natural','cartoon'].includes(mode)||!Number.isFinite(strength)||strength<0||strength>2)
    throw RangeError('无效的面部处理模式或表情强度');
  const rows=readFrames(frames,mirror),base=baseline(rows,neutral);
  bridge(frames,rows);
  return rows.map((row,i)=>convert(row,rows,i,base,{mode,strength,gains}));
}
