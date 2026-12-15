// World metres. Input skin, motion and collider transforms are strictly read-only.
import {MATERIALS,QUALITY,materialSettings} from './materials.js'
export {MATERIALS,QUALITY}

function requireFinite(v,n,label) {
  if(!v || v.length!==n) throw new TypeError('Wrong dimension: '+label)
  for(let i=0;i<n;i++) if(!Number.isFinite(v[i]) || Math.abs(v[i])>1e6)
    throw new RangeError('Invalid coordinate: '+label)
}
function len(p,i,j) {
  const x=p[i]-p[j],y=p[i+1]-p[j+1],z=p[i+2]-p[j+2]
  return Math.sqrt(x*x+y*y+z*z)
}
const clamp01=x=>Math.min(1,Math.max(0,x))
const lerp=(a,b,s)=>a+(b-a)*s

// Each triangle contributes a rightmost angle for independently compliant shear.
// A two-face curvature stencil uses rest altitudes to avoid unequal-width bias.
function topology(rest,indices,area) {
  const edges=new Map(),stretch=[],shear=[],bend=[],n=area.length
  function edge(i,j,k) {
    if(i>j) [i,j]=[j,i]
    const key=i*n+j,other=edges.get(key)
    const a=i*3,b=j*3,c=k*3
    if(other===undefined) {
      edges.set(key,c)
      stretch.push({a,b,lambda:0,rest:len(rest,a,b)})
      return
    }
    const d=other
    if(d===c) return
    const size=len(rest,a,b)
    const t=v=>(len(rest,a,v)**2+size*size-len(rest,b,v)**2)/(2*size*size)
    const tc=t(c),td=t(d)
    const hc=Math.sqrt(Math.max(0,len(rest,a,c)**2-(tc*size)**2))
    const hd=Math.sqrt(Math.max(0,len(rest,a,d)**2-(td*size)**2))
    const wc=hd/(hc+hd || 1),wd=1-wc,wb=-(tc*wc+td*wd)
    if(!Number.isFinite(wb)||Math.abs(wb)>3) return
    bend.push({a,b,c,d,wa:-1-wb,wb,wc,wd,lambda:[0,0,0]})
  }
  for(let i=0;i<indices.length;i+=3) {
    const x=indices[i],y=indices[i+1],z=indices[i+2]
    if(![x,y,z].every(v=>Number.isInteger(v)&&v>=0&&v<n)) throw new RangeError('Invalid cloth index')
    const A=len(rest,3*y,3*z),B=len(rest,3*x,3*z),C=len(rest,3*x,3*y)
    const s=(A+B+C)/2,third=Math.sqrt(Math.max(0,s*(s-A)*(s-B)*(s-C)))/3
    if(third<=1e-14) continue
    area[x]+=third;area[y]+=third;area[z]+=third
    edge(x,y,z);edge(y,z,x);edge(z,x,y)
    const [a,b,c]=A>=B&&A>=C?[x,y,z]:B>=C?[y,z,x]:[z,x,y]
    shear.push({a:3*a,b:3*b,c:3*c,lambda:0})
  }
  if(!stretch.length) throw new TypeError('No non-degenerate cloth triangles')
  return {stretch,shear,bend,edges}
}

function solveStretch(p,w,edges,alpha) {
  for(const e of edges) {
    const {a,b}=e
    const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2]
    const d=Math.sqrt(x*x+y*y+z*z),wa=w[a/3],wb=w[b/3]
    if(d<1e-10 || ! (wa+wb)) continue
    const dl=(e.goal-d-alpha*e.lambda)/(wa+wb+alpha)
    e.lambda+=dl
    const ca=wa*dl/d,cb=wb*dl/d
    p[a]+=x*ca;p[a+1]+=y*ca;p[a+2]+=z*ca
    p[b]-=x*cb;p[b+1]-=y*cb;p[b+2]-=z*cb
  }
}

// C = (u·v - cos(restAngle)|u||v|)/L. C is zero on pure extension.
function solveShear(p,w,triangles,alpha) {
  for(const t of triangles) {
    const {a,b,c,cos,scale}=t
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2]
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2]
    const U=Math.sqrt(ux*ux+uy*uy+uz*uz),V=Math.sqrt(vx*vx+vy*vy+vz*vz)
    if(U<1e-9||V<1e-9) continue
    const q=cos*V/U,r=cos*U/V
    const bx=(vx-q*ux)*scale,by=(vy-q*uy)*scale,bz=(vz-q*uz)*scale
    const cx=(ux-r*vx)*scale,cy=(uy-r*vy)*scale,cz=(uz-r*vz)*scale
    const ax=-bx-cx,ay=-by-cy,az=-bz-cz
    const wa=w[a/3],wb=w[b/3],wc=w[c/3]
    const total=wa*(ax*ax+ay*ay+az*az)+wb*(bx*bx+by*by+bz*bz)+wc*(cx*cx+cy*cy+cz*cz)
    if(!total) continue
    const dl=(-(ux*vx+uy*vy+uz*vz-cos*U*V)*scale-alpha*t.lambda)/(total+alpha)
    t.lambda+=dl
    p[a]+=wa*dl*ax;p[a+1]+=wa*dl*ay;p[a+2]+=wa*dl*az
    p[b]+=wb*dl*bx;p[b+1]+=wb*dl*by;p[b+2]+=wb*dl*bz
    p[c]+=wc*dl*cx;p[c+1]+=wc*dl*cy;p[c+2]+=wc*dl*cz
  }
}

// Vector Laplacian bending relative to the rig-transported rest shape, not an
// extra edge spring. Exact for affine displacement of a flat panel.
function solveBend(p,skin,w,hinges,alpha) {
  for(const h of hinges) {
    const {a,b,c,d,wa,wb,wc,wd,lambda}=h
    const A=w[a/3]*wa,B=w[b/3]*wb,C=w[c/3]*wc,D=w[d/3]*wd
    const total=wa*A+wb*B+wc*C+wd*D
    if(!total) continue
    for(let k=0;k<3;k++) {
      const value=wa*(p[a+k]-skin[a+k])+wb*(p[b+k]-skin[b+k])+
        wc*(p[c+k]-skin[c+k])+wd*(p[d+k]-skin[d+k])
      const dl=(-value-alpha*lambda[k])/(total+alpha)
      lambda[k]+=dl
      p[a+k]+=dl*A;p[b+k]+=dl*B;p[c+k]+=dl*C;p[d+k]+=dl*D
    }
  }
}

function goals(graph,skin) {
  for(const e of graph.stretch) {
    e.goal=len(skin,e.a,e.b)
    e.lambda=0
  }
  for(const t of graph.shear) {
    const {a,b,c}=t,x=len(skin,a,b),y=len(skin,a,c),z=len(skin,b,c)
    t.cos=Math.min(1,Math.max(-1,(x*x+y*y-z*z)/Math.max(2*x*y,1e-14)))
    t.scale=1/Math.max(x,y,1e-6)
    t.lambda=0
  }
  for(const h of graph.bend) h.lambda.fill(0)
}

function frameColliders(input,previous,s,t) {
  return input.map((col,i)=>{
    const id=col.id??i
    const last=previous.get(id)??col
    const at=(first,second,u)=>[0,1,2].map(k=>lerp(first[k],second[k],u))
    const a=at(last.a,col.a,t),b=at(last.b,col.b,t)
    const a0=at(last.a,col.a,s),b0=at(last.b,col.b,s)
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    return {a,b,dx,dy,dz,a0,b0,id,radius:col.radius,radii:col.radii,inv:1/(dx*dx+dy*dy+dz*dz||1)}
  })
}

// Particle vs sphere/capsule. First pass uses a swept sphere at the closest
// capsule axis parameter. Exact for spheres, approximate for rotating capsules.
// The final read-only pass includes pins and conflicting contacts.
function collide(state,cols,friction,swept,audit) {
  const {positions:p,previous:prev,weight,material,contact,penetrationMm}=state
  for(const col of cols) {
    const {a,b,a0,b0,dx,dy,dz,inv,radii}=col
    const xmin=Math.min(a[0],b[0],a0[0],b0[0]),xmax=Math.max(a[0],b[0],a0[0],b0[0])
    const ymin=Math.min(a[1],b[1],a0[1],b0[1]),ymax=Math.max(a[1],b[1],a0[1],b0[1])
    const zmin=Math.min(a[2],b[2],a0[2],b0[2]),zmax=Math.max(a[2],b[2],a0[2],b0[2])
    for(let i=0;i<p.length;i+=3) {
      const j=i/3
      if(!audit&&!weight[j]) continue
      // Optional bind-fit radius field for a non-anatomical body proxy.
      // A −1 marks an internal closure, not a mask on any other collider.
      const radius=radii?radii[j]:col.radius
      if(radius<0) continue
      const R=radius+material.thickness*.5
      // Conservative broadphase: reject only when both endpoints remain
      // beyond the same expanded slab for the entire interpolated substep.
      const pad=R+1e-6
      if((p[i]<xmin-pad&&(!swept||prev[i]<xmin-pad))||
         (p[i]>xmax+pad&&(!swept||prev[i]>xmax+pad))||
         (p[i+1]<ymin-pad&&(!swept||prev[i+1]<ymin-pad))||
         (p[i+1]>ymax+pad&&(!swept||prev[i+1]>ymax+pad))||
         (p[i+2]<zmin-pad&&(!swept||prev[i+2]<zmin-pad))||
         (p[i+2]>zmax+pad&&(!swept||prev[i+2]>zmax+pad))) continue
      const u=clamp01(((p[i]-a[0])*dx+(p[i+1]-a[1])*dy+(p[i+2]-a[2])*dz)*inv)
      const x=p[i]-a[0]-u*dx,y=p[i+1]-a[1]-u*dy,z=p[i+2]-a[2]-u*dz
      const d2=x*x+y*y+z*z
      if(audit) {
        if(d2>(R+1e-6)**2) continue
        contact[j]=1
        penetrationMm[j]=Math.max(penetrationMm[j],(R-Math.sqrt(d2))*1000)
        continue
      }
      if(!swept&&d2>=R*R) continue
      const x0=prev[i]-lerp(a0[0],b0[0],u),y0=prev[i+1]-lerp(a0[1],b0[1],u)
      const z0=prev[i+2]-lerp(a0[2],b0[2],u)
      const vx=x-x0,vy=y-y0,vz=z-z0
      let nx=x,ny=y,nz=z
      if(swept) {
        const A=vx*vx+vy*vy+vz*vz,B=x0*vx+y0*vy+z0*vz,C=x0*x0+y0*y0+z0*z0-R*R
        const discr=B*B-A*C
        if(A>1e-14&&B<0&&C>=-1e-8&&discr>=0) {
          const hit=Math.max(0,(-B-Math.sqrt(discr))/A)
          if(hit>1) continue
          nx=x0+hit*vx;ny=y0+hit*vy;nz=z0+hit*vz
        } else if(d2>=R*R) continue
      }
      let norm=Math.sqrt(nx*nx+ny*ny+nz*nz)
      if(norm<1e-9) {
        nx=x0;ny=y0;nz=z0
        norm=Math.hypot(nx,ny,nz)
        if(norm<1e-9) { nx=0;ny=0;nz=1;norm=1 }
      }
      nx/=norm;ny/=norm;nz/=norm
      const depth=R-(x*nx+y*ny+z*nz)
      if(depth<=0) continue
      p[i]+=depth*nx;p[i+1]+=depth*ny;p[i+2]+=depth*nz
      if(friction>0) {
        const vn=vx*nx+vy*ny+vz*nz
        const tx=vx-vn*nx,ty=vy-vn*ny,tz=vz-vn*nz
        const f=Math.min(1,friction*depth/Math.max(1e-12,Math.sqrt(tx*tx+ty*ty+tz*tz)))
        p[i]-=f*tx;p[i+1]-=f*ty;p[i+2]-=f*tz
      }
    }
  }
}

// Particle-to-particle separation (not a triangle self-CCD claim).
// Adjacent edges and coincident rest seam duplicates are excluded.
function separate(state,other,self) {
  const {positions:p,weight:w,graph,rest,contact}=state,q=other.positions
  const gap=(state.material.thickness+other.thickness)*.5
  // Search the exact AABB of each interaction sphere. The larger cell width
  // keeps most particles to a handful of bucket reads instead of a 27-cell loop.
  const cell=gap*4, hash=new Map(),next=new Int32Array(q.length/3)
  const key=(x,y,z)=>x*73856093^y*19349663^z*83492791
  for(let j=0;j<q.length;j+=3) {
    const k=key(Math.floor(q[j]/cell),Math.floor(q[j+1]/cell),Math.floor(q[j+2]/cell))
    next[j/3]=hash.get(k)??-1
    hash.set(k,j)
  }
  let count=0
  for(let i=0;i<p.length;i+=3) {
    const a=Math.floor((p[i]-gap)/cell),b=Math.floor((p[i+1]-gap)/cell),c=Math.floor((p[i+2]-gap)/cell)
    const ex=Math.floor((p[i]+gap)/cell),ey=Math.floor((p[i+1]+gap)/cell),ez=Math.floor((p[i+2]+gap)/cell)
    for(let x=a;x<=ex;x++) for(let y=b;y<=ey;y++) for(let z=c;z<=ez;z++) {
      for(let j=hash.get(key(x,y,z))??-1;j>=0;j=next[j/3]) {
        if(self&&j<=i) continue
        const wi=w[i/3],wj=self?w[j/3]:0
        if(!(wi+wj)) continue
        let dx=p[i]-q[j],dy=p[i+1]-q[j+1],dz=p[i+2]-q[j+2]
        const d2=dx*dx+dy*dy+dz*dz
        if(d2>=gap*gap) continue
        if(self&&(graph.edges.has(i/3*w.length+j/3)||len(rest,i,j)<gap)) continue
        const d=Math.sqrt(d2)
        if(d<1e-9) {dx=0;dy=0;dz=1}
        else {dx/=d;dy/=d;dz/=d}
        const amount=(gap-d)/(wi+wj)
        p[i]+=dx*amount*wi;p[i+1]+=dy*amount*wi;p[i+2]+=dz*amount*wi
        contact[i/3]=1
        if(self) {
          q[j]-=dx*amount*wj;q[j+1]-=dy*amount*wj;q[j+2]-=dz*amount*wj
          contact[j/3]=1
        }
        count++
      }
    }
  }
  return count
}

function diagnostics(s,cols,metrics) {
  const {positions:p,skin,graph,strain,weight,contact,penetrationMm}=s
  collide(s,cols,0,false,true)
  strain.fill(0)
  let maxStrain=0,maxPenetrationMm=0,maxDisplacementMm=0,contacts=0,pinnedContacts=0
  for(const e of graph.stretch) {
    if(e.goal<1e-8) continue
    const v=Math.abs(len(p,e.a,e.b)/e.goal-1)
    strain[e.a/3]=Math.max(strain[e.a/3],v)
    strain[e.b/3]=Math.max(strain[e.b/3],v)
    maxStrain=Math.max(maxStrain,v)
  }
  for(let j=0,i=0;j<weight.length;j++,i+=3) {
    if(contact[j]) {
      contacts++
      if(!weight[j]) pinnedContacts++
    }
    maxPenetrationMm=Math.max(maxPenetrationMm,penetrationMm[j])
    maxDisplacementMm=Math.max(maxDisplacementMm,1000*Math.hypot(
      p[i]-skin[i],p[i+1]-skin[i+1],p[i+2]-skin[i+2]))
  }
  return {...metrics,maxStrain,maxDisplacementMm,maxPenetrationMm,contacts,pinnedContacts}
}

export function createCloth(options) {
  const {positions,indices,anchors=[],gravity=[0,-9.81,0]}=options
  const n=positions.length/3,size=3*n
  if(!Number.isInteger(n)||n<3||!indices.length||indices.length%3) throw new TypeError('Malformed cloth mesh')
  requireFinite(positions,size,'rest');requireFinite(gravity,3,'gravity')
  const rest=Float32Array.from(positions),p=rest.slice(),skin=rest.slice(),start=rest.slice()
  const previous=rest.slice(),v=new Float32Array(size),lambda=new Float32Array(size)
  const area=new Float32Array(n),weight=new Float32Array(n),fixed=new Uint8Array(n)
  const graph=topology(rest,indices,area)
  for(const j of anchors) {
    if(!Number.isInteger(j)||j<0||j>=n) throw new RangeError('Invalid anchor')
    fixed[j]=1
  }
  const contact=new Uint8Array(n),penetrationMm=new Float32Array(n),strain=new Float32Array(n)
  let history=new Map()
  const state={
    rest,positions:p,skin,previous,graph,contact,penetrationMm,strain,weight,
    constraints:{stretch:graph.stretch.length,shear:graph.shear.length,bend:graph.bend.length},
    setMaterial(name,overrides={}) {
      const m=materialSettings(name,overrides)
      state.material=m
      for(let i=0;i<n;i++) weight[i]=fixed[i]||!area[i]?0:1/(m.density*Math.max(area[i],1e-7))
    },
    setQuality(name) {
      if(!Object.hasOwn(QUALITY,name)) throw new RangeError('Unknown physics tier')
      state.quality=name
    },
    reset(targets=rest) {
      requireFinite(targets,size,'reset')
      p.set(targets);skin.set(targets);previous.set(targets);v.fill(0);history.clear()
      contact.fill(0);penetrationMm.fill(0);strain.fill(0);goals(graph,skin)
      state.metrics=diagnostics(state,[],{substeps:0,droppedSeconds:0,selfContacts:0,layerContacts:0})
      return state.metrics
    },
    step(dt,{targets=skin,colliders=[],layers=[],project}={}) {
      if(!Number.isFinite(dt)||dt<0) throw new RangeError('Invalid step duration')
      requireFinite(targets,size,'skin')
      const input=colliders.map((c,i)=>{
        requireFinite(c.a,3,'collider');requireFinite(c.b??c.a,3,'collider')
        if(!(c.radius>0&&Number.isFinite(c.radius))) throw new RangeError('Invalid radius')
        if(c.radii!=null) {
          requireFinite(c.radii,n,'bind radius field')
          for(let j=0;j<n;j++) if(c.radii[j]<0 && c.radii[j]!==-1)
            throw new RangeError('Invalid bind radius')
        }
        return {a:Array.from(c.a),b:Array.from(c.b??c.a),radius:c.radius,radii:c.radii,id:c.id??i}
      })
      for (const layer of layers) {
        if(!(layer.thickness>0&&Number.isFinite(layer.thickness))||layer.positions.length%3||layer.positions===p)
          throw new TypeError('Malformed cloth layer')
        requireFinite(layer.positions,layer.positions.length,'layer')
      }
      if(!dt) return state.metrics
      const budget=QUALITY[state.quality],high=state.quality==='high'
      const seconds=Math.min(dt,budget.maxSteps/budget.hz),steps=Math.max(1,Math.ceil(seconds*budget.hz))
      const h=seconds/steps,invH2=1/(h*h),m=state.material,drag=Math.exp(-m.damping*h)
      const alpha=invH2/(m.tether*m.tether)
      let cols,selfContacts=0,layerContacts=0
      start.set(skin)
      for(let s=0;s<steps;s++) {
        cols=frameColliders(input,history,s/steps,(s+1)/steps)
        previous.set(p);lambda.fill(0);contact.fill(0);penetrationMm.fill(0)
        for(let i=0;i<size;i++) {
          skin[i]=lerp(start[i],targets[i],(s+1)/steps)
          if(!weight[Math.floor(i/3)]) p[i]=skin[i]
          else p[i]+=h*(drag*v[i]+h*gravity[i%3])
        }
        goals(graph,skin)
        if(high) collide(state,cols,0,true,false)
        for(let iteration=0;iteration<budget.iterations;iteration++) {
          // Mass-scaled positional tether. Keep skin as the reference frame;
          // compliance leaves hands free to displace cloth without posing bones.
          for(let i=0;i<size;i++) if(weight[Math.floor(i/3)]) {
            const dl=(skin[i]-p[i]-alpha*lambda[i])/(1+alpha)
            lambda[i]+=dl;p[i]+=dl
          }
          solveStretch(p,weight,graph.stretch,m.stretch*invH2)
          if(state.quality!=='low') {
            solveShear(p,weight,graph.shear,m.shear*invH2)
            solveBend(p,skin,weight,graph.bend,m.bend*invH2)
          }
          collide(state,cols,iteration===0?m.friction:0,high,false)
        }
        if(high) {
          selfContacts+=separate(state,{positions:p,thickness:m.thickness},true)
          for(const layer of layers) layerContacts+=separate(state,layer,false)
        }
        for(let j=1;j<budget.contactPasses;j++) collide(state,cols,0,high,false)
        if(project) project(p,state,(s+1)/steps)
        for(let i=0;i<size;i++) v[i]=Math.max(-5,Math.min(5,(p[i]-previous[i])/h))
      }
      history=new Map(input.map(c=>[c.id,c]))
      state.metrics=diagnostics(state,cols,{substeps:steps,droppedSeconds:dt-seconds,selfContacts,layerContacts})
      return state.metrics
    }
  }
  state.setMaterial(options.material??'shirt',options.overrides)
  state.setQuality(options.quality??'medium')
  state.reset()
  return state
}
