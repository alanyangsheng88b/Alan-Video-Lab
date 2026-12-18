/**
 * Offline, source-time pose filtering. No detectors, GL state or wall clock.
 * Coordinates remain in MediaPipe's image and hip-relative estimate spaces.
 * "Locked" here means a contact hypothesis for a static camera; actual IK
 * positions are projected by the bound rig, not measured by this module.
 */
const sides = ['left','right'];
const axes = ['x','y','z'];
const finite = Number.isFinite;
const clamp = (n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const lerp = (a,b,k)=>a+(b-a)*k;
const valid = p=>p && finite(p.x) && finite(p.y) && (p.z==null || finite(p.z));
const vector = a=>Array.isArray(a) && a.length===3 && a.every(finite);
const keys = Array.from({length:33},(_,i)=>i);
const part = i=>i<11?'head':i<13||i===23||i===24?'body':(i%2?'left':'right')+(i<23?'Arm':'Leg');
const limit = (v,def,a=0,b=1)=>finite(v)?clamp(v,a,b):def;
const aspectDistance = (p,q,aspect)=>Math.hypot((p.x-q.x)*aspect,p.y-q.y);
const vis = p=>valid(p)?Math.min(limit(p.visibility,0),p.presence===undefined?1:limit(p.presence,0)):0;
const norm = p=>valid(p) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1;
const blank = ()=>({locked:false,confidence:0,anchor:null,source:'not-observed'});
function strictlyTimed(frames) {
  if (!Array.isArray(frames)) throw TypeError('Capture frames must be an array');
  for (let i=0;i<frames.length;i++) {
    const t=frames[i]?.t;
    if (!finite(t)||t<0||(i && t<=frames[i-1].t)) throw RangeError('Expected increasing source timestamps (seconds)');
  }
}
function quantile(values,p) {
  if (!values.length) return null;
  values.sort((a,b)=>a-b);
  return values[Math.floor((values.length-1)*p)];
}
function copied(p,score) {
  return {...p,z:p.z??0,visibility:score};
}
function interpolate(p,q,ratio,score) {
  return {x:lerp(p.x,q.x,ratio),y:lerp(p.y,q.y,ratio),z:lerp(p.z??0,q.z??0,ratio),visibility:score};
}
function groupFlags(frames,partIds) {
  const ranges=[];
  for (let i=0;i<frames.length;i++) {
    const {quality,t}=frames[i];
    const missing=quality.occluded.some(j=>partIds.includes(j));
    const gap=quality.interpolated.some(j=>partIds.includes(j));
    if (!missing && !gap) continue;
    const reason=missing?'occluded':'interpolated';
    const last=ranges.at(-1);
    if (last?.reason===reason && last.end===frames[i-1]?.t && t-last.end<=.35) {
      last.end=t;last.count++;
    } else ranges.push({start:t,end:t,reason,count:1});
  }
  return ranges;
}

function copyFrame(frame, threshold) {
  const pose=frame.pose;
  const blocked = new Set(pose?.occluded??[]);
  const occluded=[],interpolated=[];
  const image=[],relative=[];
  for (const j of keys) {
    const p=pose?.landmarks?.[j], w=pose?.worldLandmarks?.[j];
    const score=vis(p);
    const missing=!norm(p)||score<threshold||blocked.has(j);
    if (missing) occluded.push(j);
    image.push(valid(p)?copied(p,missing?Math.min(.2,score):score):null);
    relative.push(valid(w)?copied(w,Math.min(image[j]?.visibility??0,vis(w.visibility===undefined?{...w,visibility:score}:w))):null);
  }
  return {...frame,pose:{...pose,landmarks:image,worldLandmarks:relative,occluded},
    quality:{occluded,interpolated,flags:[]},contacts:{left:blank(),right:blank()}};
}
function bridge(frames,maxGap,threshold,amount) {
  // End-to-end horizon, not N frames: a missing 200ms VFR span cannot turn
  // into a trustworthy short gap just because it contains only one sample.
  for (const j of keys) {
    if (!amount(j)) continue;
    let left=-1;
    for (let i=0;i<frames.length;i++) {
      if (vis(frames[i].pose.landmarks[j])<threshold) continue;
      if (left>=0 && i-left>1 && frames[i].t-frames[left].t<=maxGap+1e-9) {
        const p=frames[left],q=frames[i];
        for (let k=left+1;k<i;k++) {
          const f=frames[k],r=(f.t-p.t)/(q.t-p.t);
          for (const space of ['landmarks','worldLandmarks']) {
            const a=p.pose[space][j],b=q.pose[space][j];
            const v=Math.min(vis(a),vis(b));
            f.pose[space][j]=v>=threshold ? interpolate(a,b,r,Math.min(.45,v*.78)) : null;
          }
          f.quality.interpolated.push(j);
          f.quality.occluded.splice(f.quality.occluded.indexOf(j),1);
        }
      }
      left=i;
    }
  }
}
function smooth(frames,weight,aspect,amount) {
  // Symmetric interpolation across the actual sample times leaves uniform
  // velocity unchanged. Bound the displacement near real, rapid reversals.
  if (!weight) return;
  for (const space of ['landmarks','worldLandmarks']) {
    const image=space==='landmarks';
    for (const j of keys) {
      const blend=weight*amount(j);
      if (!blend) continue;
      let prev=frames[0]?.pose[space][j];
      for (let i=1;i<frames.length-1;i++) {
        const row=frames[i].pose[space],a=prev,p=row[j],b=frames[i+1].pose[space][j];
        prev=p;
        if (Math.min(vis(a),vis(p),vis(b))<.3) continue;
        const dt0=frames[i].t-frames[i-1].t,dt1=frames[i+1].t-frames[i].t;
        if (Math.max(dt0,dt1)>.16) continue;
        const pred=interpolate(a,b,dt0/(dt0+dt1),p.visibility);
        const residual=Math.hypot((pred.x-p.x)*(image?aspect:1),pred.y-p.y,(pred.z-p.z)*(image ? .3 : 1));
        const cap=(image ? .011 : .026)*(1+(1-vis(p))*.6);
        const gain=blend*Math.min(1,.070/Math.max(dt0,dt1),cap/Math.max(residual,1e-9));
        const out={...p};
        for (const axis of axes) out[axis]=lerp(p[axis],pred[axis],gain);
        row[j]=out;
      }
    }
  }
}
function contactHypotheses(frames,aspect,mode,amount) {
  const heights=[],floor=[],contacts={left:[],right:[]};
  for (const f of frames) {
    const a=f.pose?.landmarks;
    for (const offset of [0,1]) {
      if (vis(a?.[11+offset])>=.5&&vis(a?.[23+offset])>=.5)
        heights.push(aspectDistance(a[11+offset],a[23+offset],aspect)*3.1);
      const ankle=a?.[27+offset],heel=a?.[29+offset],toe=a?.[31+offset];
      const score=Math.min(vis(ankle),vis(heel),vis(toe));
      const sample=score>=.5 ? {x:(heel.x+toe.x)/2,y:(heel.y+toe.y)/2,z:(heel.z+toe.z)/2,
        ground:Math.max(heel.y,toe.y),score,heel,toe,t:f.t} : null;
      contacts[sides[offset]].push(sample);
      if (sample) floor.push(sample.ground);
    }
  }
  const scale=clamp(quantile(heights,.5)??.65,.15,1.5),ground=quantile(floor,.9);
  const report={source:'image-estimate',unit:'image-height',ground,scale,left:[],right:[]};
  if (!floor.length) return report;
  for (const side of sides) {
    const points=contacts[side],strength=mode==='faithful'?0:amount(side==='left'?27:28);
    let begin=-1;
    function finish(end) {
      const first=points[begin],last=points[end];
      if (begin>=0 && end>begin && last.t-first.t>=.06-1e-9) {
        const phase=report[side].length;
        const anchor={x:first.x,y:first.y,z:first.z};
        let drift=0;
        for(let k=begin;k<=end;k++) {
          const p=points[k];
          drift=Math.max(drift,aspectDistance(anchor,p,aspect));
          frames[k].contacts[side]={locked:strength>0,anchor:{...anchor},confidence:Math.min(.85,p.score*.92),
            source:'image-estimate',phase,strength};
        }
        report[side].push({start:first.t,end:last.t,drift,count:end-begin+1,locked:strength>0});
      }
      begin=-1;
    }
    for(let i=0;i<points.length;i++) {
      const p=points[i];
      if(!p || Math.abs(p.ground-ground)>.045*scale) { finish(i-1); continue; }
      if(begin>=0) {
        const prev=points[i-1],dt=p.t-prev.t;
        const d=Math.max(aspectDistance(prev.heel,p.heel,aspect),aspectDistance(prev.toe,p.toe,aspect));
        // Small subpixel instability is tolerated; motion lasting beyond a
        // bounded anchor distance is not silently considered a planted foot.
        if(dt>.25||d>scale*(.004+.135*dt)||aspectDistance(points[begin],p,aspect)>.035*scale)
          finish(i-1);
      }
      if(begin<0) begin=i;
    }
    finish(points.length-1);
  }
  return report;
}

/** Copy pose samples only. Face and hand data keep their source references,
 * and are not filtered/mutated by the body pass. Strength 0 disables edits. */
export function cleanCapture(frames,options={}) {
  strictlyTimed(frames);
  const {mode='natural',strengths={}}=options;
  const modeWeight={faithful:0,natural:.52,cartoon:.42};
  if (!Object.hasOwn(modeWeight,mode)) throw RangeError('Unknown capture mode');
  const strength=limit(options.strength,1),aspect=limit(options.aspect,1,.1,10);
  const threshold=limit(options.threshold,.5,.3,.95),maxGap=limit(options.maxGap,.18,0,.3);
  const amount=j=>strength*limit(strengths?.[part(j)],1);
  const output=frames.map(f=>copyFrame(f,threshold));
  bridge(output,maxGap,threshold,amount);
  smooth(output,modeWeight[mode],aspect,amount);
  let observed=0,interpolated=0,missing=0,detected=0;
  for (let i=0;i<output.length;i++) {
    const f=output[i],q=f.quality;
    if(frames[i].pose?.landmarks?.length===33) detected++;
    if(q.interpolated.length) q.flags.push('interpolated');
    if(q.occluded.length) q.flags.push('occluded');
    if(q.occluded.length===33) f.pose=null;
    else {
      const p=f.pose;
      if(!p.worldLandmarks.some(Boolean)) p.worldLandmarks=[];
      p.confidence=[11,12,23,24].reduce((n,j)=>n+vis(p.landmarks[j]),0)/4;
      if(!frames[i].pose) p.source='interpolated';
    }
    observed+=33-q.interpolated.length-q.occluded.length;
    interpolated+=q.interpolated.length;
    missing+=q.occluded.length;
  }
  const contacts=contactHypotheses(output,aspect,mode,amount);
  const partIds=options.upperBody ? [11,12,13,14,15,16] : [11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32];
  const report={mode,coverage:detected/Math.max(1,frames.length),detected,frameCount:frames.length,
    lowConfidence:groupFlags(output,partIds),contacts,metrics:{observed,interpolated,missing,
      landmarkCoverage:observed/Math.max(1,frames.length*33)}};
  return {frames:output,report};
}

/**
 * Plant in target WORLD coordinates after root motion; never use image units
 * as IK units. Report target-only drift, not mesh contact or floor clearance.
 * No pin survives a missing foot/detection, a new phase or a long interval.
 */
export function lockFootTargets(frames,{maxCorrection=.035,strength=1}={}) {
  strictlyTimed(frames);
  const cap=limit(maxCorrection,.035,0,.075);
  const output=frames.map(f=>({...f}));
  const report={unit:'m',space:'target-world',left:[],right:[],lockedSamples:0,limited:0,
    maxDriftBefore:0,maxDriftAfter:0,maxCorrection:0};
  for (const side of sides) {
    const name=side+'Foot',contact=i=>frames[i].contacts?.[side];
    const locked=i=>contact(i)?.locked && vector(frames[i][name]);
    for (let i=0;i<frames.length;) {
      if (!locked(i)) {i++;continue;}
      let end=i;
      while (end+1<frames.length && locked(end+1) && frames[end+1].t-frames[end].t<=.25
        && contact(i).phase===contact(end+1).phase) end++;
      if (end<=i) {i++;continue;}
      const base=frames[i][name];
      let before=0,after=0,limited=0;
      for(let j=i;j<=end;j++) {
        const pt=frames[j][name],c=contact(j);
        const delta=base.map((v,k)=>v-pt[k]);
        const magnitude=Math.hypot(...delta);
        const amount=limit(strength,1)*limit(c.strength,1);
        const mix=Math.min(amount,cap/Math.max(1e-9,magnitude),.012/Math.max(1e-9,Math.abs(delta[1])));
        if(mix<amount) limited++;
        const corrected=pt.map((x,k)=>x+delta[k]*mix);
        output[j][name]=corrected;
        const drift=q=>Math.hypot(q[0]-base[0],q[2]-base[2]);
        before=Math.max(before,drift(pt));after=Math.max(after,drift(corrected));
        report.maxCorrection=Math.max(report.maxCorrection,mix*magnitude);
        if(amount) report.lockedSamples++;
      }
      report[side].push({start:frames[i].t,end:frames[end].t,before,after,limited});
      report.maxDriftBefore=Math.max(before,report.maxDriftBefore);
      report.maxDriftAfter=Math.max(after,report.maxDriftAfter);
      report.limited+=limited;
      i=end+1;
    }
  }
  return {frames:output,report};
}
