/**
 * V11 face authoring kernel, in metres (+X = subject left, +Y up, +Z front).
 * No GLB bytes, artwork or network access. Rest mesh only: NEVER use posed
 * world-space coordinates as an atlas mask, or touch the welded lip banks.
 */
const ensure = (value, msg) => { if (!value) throw new Error(msg); };
const sat = x => Math.max(0, Math.min(1, x));
const smooth = (a,b,x) => { const u = sat((x-a)/(b-a)); return u*u*(3-2*u); };
const bell = (x, y) => Math.exp(-x*x-y*y);
const sub = (a,b) => a.map((v,i) => v-b[i]);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit = a => { const n = Math.hypot(...a); return n>1e-15?a.map(v=>v/n):[0,0,0]; };
const vec = (a,i) => [a[3*i],a[3*i+1],a[3*i+2]];
const at = (a,b,c) => cross(sub(b,a),sub(c,a));
const key = (a,i) => vec(a,i).map(v=>Math.round(v*1e6)).join(':');

export function faceComponents(P, T) {
  ensure(P.length%3===0 && T.length%3===0 && P.length>0,'Malformed facial chart');
  const paired = new Map(), count=P.length/3;
  const parent = Int32Array.from({length:count},(_,i)=>i), rep=parent.slice();
  function find(i) {
    while(parent[i]!==i){ parent[i]=parent[parent[i]]; i=parent[i]; }
    return i;
  }
  for(let i=0;i<count;i++){
    const k=key(P,i);
    if(paired.has(k))parent[i]=rep[i]=paired.get(k);
    else paired.set(k,i);
  }
  for(let i=0;i<T.length;i+=3){
    const [a,b,c]=vec(T,i/3);
    ensure([a,b,c].every(q=>q>=0&&Number.isSafeInteger(q)&&q<count),'Invalid index');
    const r=find(a);parent[find(b)]=r;parent[find(c)]=r;
  }
  const groups=new Map();
  for(const i of new Set(T)){
    const r=find(i);
    if(!groups.has(r))groups.set(r,{vertices:[],min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
    const g=groups.get(r);g.vertices.push(i);
    vec(P,i).forEach((v,k)=>{g.min[k]=Math.min(g.min[k],v);g.max[k]=Math.max(g.max[k],v)});
  }
  // Identify anatomy by measured support volumes, not fragile vertex numbers.
  // Matching a shirt or the skull cap must fail closed.
  const matched={};
  for(const g of groups.values()){
    const [l,lo,back]=g.min,[r,hi,front]=g.max;
    let name;
    if(l<-.09&&r>.09&&lo>.59&&lo<.66&&hi>.83&&front>.098&&front<.135&&back<-.11)name='head';
    if(l>-.03&&r<.03&&lo>.70&&lo<.75&&hi<.80&&front>.113&&front<.154)name='nose';
    if((l>.075||r<-.075)&&lo>.663&&hi<.797&&front<.01&&back>-.105&&r-l>.025)
      name=l>0?'earLeft':'earRight';
    if(name){
      ensure(!matched[name],'Ambiguous facial contour: '+name);matched[name]=g;
    }
  }
  ensure(matched.head && matched.nose,'Unrecognised Alan rest shape');
  return {matched,rep};
}

// Shape in the subject's frame, shared at each UV duplicate. The cheek pad
// and the hollows under it oppose one another. Raise the helix and concha
// separately; form the two alar wings and paired inferior nostril dimples.
function sculpt(name,x,y,z,g) {
  const X=Math.abs(x), sign=Math.sign(x), k=0.001;
  if(name==='head'){
    const gate=smooth(.036,.079,z)*(1-smooth(.730,.748,y));
    const oral=smooth(.032,.058,X)+(1-smooth(.032,.058,X))*(1-smooth(.019,.034,Math.abs(y-.687)));
    // Neither a contact vertex nor any speaker-specific rim is displaced.
    const keep=1-(1-smooth(.041,.063,X))*(1-smooth(.016,.029,Math.abs(y-.687)));
    const pad=gate*keep*bell((X-.082)/.032,(y-.706)/.024);
    const hollow=gate*keep*bell((X-.077)/.037,(y-.667)/.022);
    const chin=smooth(-.026,.068,z)*keep*bell(x/.046,(y-.645)/.020);
    const gonion=smooth(-.067,.050,z)*bell((X-.099)/.038,(y-.667)/.032)*keep;
    return [k*sign*(1.16*pad-.94*gonion), k*(.50*pad-.65*chin), k*(1.42*pad-.51*hollow+1.04*chin-.19*gonion*oral)];
  }
  if(name==='nose'){
    const cx=.5*(g.max[0]+g.min[0]), a=x-cx;
    const u=a/(.5*(g.max[0]-g.min[0])), v=(y-g.min[1])/(g.max[1]-g.min[1]);
    const tip=smooth(.098,.118,z)*bell(u/.66,(v-.25)/.31);
    const wing=bell((Math.abs(u)-.72)/.28,(v-.208)/.18)*smooth(.096,.107,z);
    const pit=bell((Math.abs(u)-.534)/.145,(v-.094)/.106)*smooth(.098,.111,z);
    const camber=smooth(.103,.116,z)*bell(u/.32,(v-.56)/.20);
    return [k*(.93*u*wing+.33*u*tip),k*(.72*pit-.46*tip),k*(.71*wing-1.04*pit+.44*tip-.61*camber)];
  }
  const u=(X-Math.min(Math.abs(g.min[0]),Math.abs(g.max[0])))/(g.max[0]-g.min[0]);
  const v=(y-g.min[1])/(g.max[1]-g.min[1]);
  const r=Math.hypot((u-.68)/.29,(v-.51)/.417);
  const active=smooth(g.min[2]+.004,g.max[2]-.004,z)*smooth(.2,.52,u);
  const helix=active*Math.exp(-(((r-.84)/.215)**2));
  const bowl=active*bell((u-.65)/.206,(v-.49)/.255);
  const tragus=active*bell((u-.478)/.121,(v-.395)/.155);
  return [k*sign*(.37*helix-.41*bowl),k*(.34*helix*(v-.35)),k*(.88*helix-1.29*bowl+.92*tragus)];
}

export function sculptAlanContours(P,N,T) {
  ensure(P.length===N.length && [...P,...N].every(Number.isFinite),'Invalid rest attributes');
  const {matched,rep}=faceComponents(P,T);
  const D=new Float64Array(P.length), counts={}, active=new Uint8Array(P.length/3);
  for(const [name,g] of Object.entries(matched)){
    let count=0, max=0;
    for(const i of g.vertices){
      const delta=sculpt(name,...vec(P,rep[i]),g);
      const d=Math.hypot(...delta);
      if(d>1e-7){D.set(delta,3*i);active[i]=1;count++;max=Math.max(max,d)}
    }
    counts[name]={count,max};
  }
  const R=new Float32Array(P), normals=new Float32Array(N);
  const faces=[];
  for(let i=0;i<T.length;i+=3){
    const f=vec(T,i/3);
    if(f.some(q=>active[q]))faces.push([f,at(...f.map(q=>vec(P,q)))]);
  }
  // Clamp the whole continuous field if any existing thin triangle would
  // reverse. Do not selectively move one UV duplicate or drop a failed face.
  let scale=1,minProjection=1;
  for(;;){
    for(let i=0;i<P.length;i++)R[i]=P[i]+D[i]*scale;
    minProjection=1;
    for(const [f,n] of faces){
      const a=dot(n,n);
      if(a>1e-24)minProjection=Math.min(minProjection,dot(at(...f.map(q=>vec(R,q))),n)/a);
    }
    if(minProjection>.56) break;
    scale*=.72;
    ensure(scale>.05,'Rest sculpt lost signed area');
  }
  // Transport authored smooth normals by the local change in tangent frame.
  const before=new Float64Array(P.length),after=new Float64Array(P.length);
  for(const [f,n] of faces){
    const nn=at(...f.map(q=>vec(R,q)));
    for(const i of f)for(let k=0;k<3;k++){
      before[3*rep[i]+k]+=n[k];after[3*rep[i]+k]+=nn[k];
    }
  }
  for(let i=0;i<active.length;i++)if(active[i]){
    const b=unit(vec(before,rep[i])),a=unit(vec(after,rep[i])),delta=sub(a,b);
    normals.set(unit(vec(N,i).map((v,k)=>v+delta[k])),i*3);
  }
  return {positions:R,normals,counts,scale,minProjection};
}
