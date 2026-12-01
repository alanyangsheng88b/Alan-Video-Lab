// Declarative, seekable contact attachment, not rigid-body dynamics.
export const COMPONENT_TYPES=['chip','resistor','capacitor','pcb'];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export function graspProfile(type,scale,height){
 const width=Math.max(...scale),normalized=clamp(width/Math.max(.001,height),.02,.3);
 const curl=clamp(.82-normalized*2.2,.18,.78);
 return {style:type==='chip'||type==='resistor'?'pinch':type==='capacitor'?'grip':'lift',digits:type==='chip'||type==='resistor'?null:type==='capacitor'?[.35,curl,curl,curl,curl]:[.12,.13,.13,.13,.13],radius:width/2};
}
export function graspState(events,t){
 const e=events?.find(x=>t>=x.start&&t<x.end);if(!e)return null;
 const span=e.end-e.start,edge=Math.min(.6,span*.24),elapsed=t-e.start,left=e.end-t;
 const attach=smooth(elapsed/edge)*smooth(left/edge);
 return {...e,attach,phase:elapsed<edge?'pickup':left<edge?'release':'hold'};
}
export function graspPlacement(events,id,t,original){
 const previous=events?.filter(e=>e.object===id&&e.end<=t).at(-1);
 return previous?previous.place.slice():original.slice();
}

// Surface vertex candidates, not force closure or verified physical grasp.
export function meshGraspCandidates(geometry,scale=[1,1,1]){
 const points=[];for(let i=0;i<geometry.positions.length;i+=3)points.push(geometry.positions.slice(i,i+3).map((v,k)=>v*scale[k]));
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const p of points)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
 const size=hi.map((v,k)=>v-lo[k]),center=hi.map((v,k)=>(v+lo[k])/2),span=Math.max(...size),out=[];
 if(!(span>1e-8))return out;
 for(const axis of [0,1,2].sort((a,b)=>size[a]-size[b])){if(size[axis]<span*1e-4)continue;const tol=Math.max(1e-8,size[axis]*.025),other=[0,1,2].filter(k=>k!==axis);
  const score=p=>other.reduce((n,k)=>n+(p[k]-center[k])**2,0);
  const lows=points.map((p,i)=>({p,i})).filter(v=>v.p[axis]-lo[axis]<=tol).sort((a,b)=>score(a.p)-score(b.p)).slice(0,32);
  const highs=points.map((p,i)=>({p,i})).filter(v=>hi[axis]-v.p[axis]<=tol).sort((a,b)=>score(a.p)-score(b.p)).slice(0,32);
  let best=null;for(const a of lows)for(const b of highs){const cost=other.reduce((n,k)=>n+(a.p[k]-b.p[k])**2,0)+.25*(score(a.p)+score(b.p));if(!best||cost<best.cost)best={a,b,cost}}
  if(best)out.push({axis,vertices:[best.a.i,best.b.i],gap:Math.hypot(...best.a.p.map((v,k)=>v-best.b.p[k]))});
 }
 return out;
}

// Preserve the component span rather than collapsing two fingertip proxies together.
export function pinchContactTarget(tip,other,gap,fallback=[1,0,0]){
 const d=tip.map((v,i)=>v-other[i]),length=Math.hypot(...d);
 const axis=length>1e-8?d:fallback,n=Math.hypot(...axis);
 if(!Number.isFinite(gap)||gap<0||!Number.isFinite(n)||n<1e-8)return null;
 return other.map((v,i)=>v+axis[i]*gap/n);
}

// Signed offsets along the contact chord are a diagnostic, not a mesh penetration test.
export function contactResiduals(tips,targets){
 if(!Array.isArray(tips)||!Array.isArray(targets)||tips.length!==2||targets.length!==2||![...tips,...targets].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))return null;
 const diff=(a,b)=>a.map((v,i)=>v-b[i]),axis=diff(targets[1],targets[0]),span=Math.hypot(...axis);
 const vectors=tips.map((p,i)=>diff(p,targets[i])),errors=vectors.map(v=>Math.hypot(...v));
 const inward=span>1e-8?vectors.map((v,i)=>Math.max(0,(i===0?1:-1)*v.reduce((s,x,j)=>s+x*axis[j],0)/span)):null;
 return {errors,total:errors[0]+errors[1],inwardAxisOffset:inward};
}
