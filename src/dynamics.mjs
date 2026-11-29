const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const len=a=>Math.hypot(...a);
const norm=(a,f=[1,0,0])=>len(a)>1e-10?mul(a,1/len(a)):f.slice();
const dist=(a,b)=>len(sub(a,b));
const physicsCache=new WeakMap();
export function twoBone(root,target,pole,lengths){
 const [a,b]=lengths,diff=sub(target,root),axis=norm(diff),d=Math.max(Math.abs(a-b),Math.min(a+b,len(diff))),perp=sub(sub(pole,root),mul(axis,dot(sub(pole,root),axis)));
 const basis=Math.abs(axis[1])<.9?[0,1,0]:[0,0,1],bend=norm(perp,norm(sub(basis,mul(axis,dot(basis,axis)))));
 const x=d>1e-10?(a*a-b*b+d*d)/(2*d):0,h=Math.sqrt(Math.max(0,a*a-x*x));
 const points=[root.slice(),add(root,add(mul(axis,x),mul(bend,h))),add(root,mul(axis,d))];
 return {points,error:dist(points[2],target),iterations:1,reachable:len(diff)<=a+b+1e-8&&len(diff)>=Math.abs(a-b)-1e-8};
}
export function fabrik(initial,target,lengths,maxIterations=32,tolerance=1e-4){
 let p=initial.map(x=>x.slice()),root=p[0].slice(),n=lengths.length,total=lengths.reduce((a,b)=>a+b,0),d=dist(root,target),iterations=0;for(let i=0;i<n;i++)p[i+1]=add(p[i],mul(norm(sub(initial[i+1],initial[i])),lengths[i]));
 if(d>=total){const dir=norm(sub(target,root));for(let i=0;i<n;i++)p[i+1]=add(p[i],mul(dir,lengths[i]));}
 else {for(;iterations<maxIterations&&dist(p[n],target)>tolerance;iterations++){p[n]=target.slice();for(let i=n-1;i>=0;i--)p[i]=add(p[i+1],mul(norm(sub(p[i],p[i+1])),lengths[i]));p[0]=root.slice();for(let i=0;i<n;i++)p[i+1]=add(p[i],mul(norm(sub(p[i+1],p[i])),lengths[i]));}}
 const minReach=Math.max(0,2*Math.max(...lengths)-total);return {points:p,error:dist(p[n],target),iterations,reachable:d<=total+1e-8&&d>=minReach-1e-8};
}
export function validateDynamics(raw,objects){
 const fail=m=>{throw Error('Scene IR: '+m)}, check=(v,keys)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))fail('invalid dynamics fields');return v}, number=(v,a,b)=>{if(!Number.isFinite(v)||v<a||v>b)fail('dynamics number');return v}, vector=v=>{if(!Array.isArray(v)||v.length!==3)fail('dynamics vector');return v.map(n=>number(n,-30,30))}, roots=new Map(objects.filter(o=>!o.parent).map(o=>[o.id,o])), ids=(v,a,b)=>{if(!Array.isArray(v)||v.length<a||v.length>b||new Set(v).size!==v.length||v.some(id=>!roots.has(id)))fail('dynamics root IDs');return v.slice()};
 const used=new Set(),claim=id=>{if(used.has(id))fail('multiple dynamics drivers');used.add(id)}, result={};
 if(raw.ik!==undefined){const k=check(raw.ik,['solver','joints','target','pole','lengths','links']);if(!['two-bone','fabrik'].includes(k.solver))fail('IK solver');const joints=ids(k.joints,k.solver==='two-bone'?3:2,k.solver==='two-bone'?3:9);joints.forEach(claim);if(!roots.has(k.target)||joints.includes(k.target))fail('IK target');if(!Array.isArray(k.lengths)||k.lengths.length!==joints.length-1)fail('IK lengths');const lengths=k.lengths.map(x=>number(x,.05,8));const links=k.links===undefined||Array.isArray(k.links)&&k.links.length===0?[]:ids(k.links,lengths.length,lengths.length);links.forEach(claim);if(used.has(k.target))fail('IK target driven');if(links.some(id=>roots.get(id).shape!=='box'))fail('IK links must be boxes');result.ik={solver:k.solver,joints,target:k.target,pole:vector(k.pole),lengths,links};}
 if(raw.physics!==undefined){const p=check(raw.physics,['solver','particles','fixed','constraints','gravity','damping','compliance','bendCompliance','iterations','floor']);if(!['pbd','xpbd'].includes(p.solver))fail('physics solver');const particles=ids(p.particles,2,64);particles.forEach(claim);const fixed=ids(p.fixed,1,particles.length);if(fixed.some(id=>!particles.includes(id)))fail('fixed particle');if(!Array.isArray(p.constraints)||p.constraints.length<1||p.constraints.length>256)fail('constraint count');const seen=new Set();const constraints=p.constraints.map(c=>{check(c,['a','b','rest','kind']);if(!particles.includes(c.a)||!particles.includes(c.b)||c.a===c.b||!['distance','bend'].includes(c.kind))fail('constraint endpoint');const key=[c.a,c.b].sort().join(':');if(seen.has(key))fail('duplicate constraint');seen.add(key);return {a:c.a,b:c.b,rest:number(c.rest,.01,20),kind:c.kind}});const iterations=number(p.iterations,1,12);if(!Number.isInteger(iterations))fail('iterations');result.physics={solver:p.solver,particles,fixed,constraints,gravity:vector(p.gravity),damping:number(p.damping,0,.2),compliance:number(p.compliance,0,.1),bendCompliance:number(p.bendCompliance,0,.1),iterations,floor:number(p.floor,-30,30)};}
 if(result.ik&&result.physics?.particles.includes(result.ik.target))fail('IK target driven by physics');return result;
}
export function physicsAt(ir,t){
 const c=ir.physics,dt=1/60,frame=Math.round(Math.max(0,Math.min(ir.duration,t))*60),copy=s=>({p:s.p.map(v=>v.slice()),v:s.v.map(v=>v.slice())});let cache=physicsCache.get(ir);
 if(!cache){const map=new Map(ir.objects.map(o=>[o.id,o.position])),p=c.particles.map(id=>map.get(id).slice());cache=new Map([[0,{p,v:p.map(()=>[0,0,0])}]]);physicsCache.set(ir,cache);}
 let step=Math.floor(frame/60)*60;while(!cache.has(step))step-=60;const s=copy(cache.get(step)),index=new Map(c.particles.map((id,i)=>[id,i])),w=c.particles.map(id=>c.fixed.includes(id)?0:1);
 for(;step<frame;step++){const old=s.p.map(p=>p.slice()),lambda=c.constraints.map(()=>0);for(let i=0;i<s.p.length;i++)if(w[i]){s.v[i]=mul(add(s.v[i],mul(c.gravity,dt)),1-c.damping);s.p[i]=add(s.p[i],mul(s.v[i],dt));}
 for(let it=0;it<c.iterations;it++){for(let j=0;j<c.constraints.length;j++){const k=c.constraints[j],a=index.get(k.a),b=index.get(k.b),delta=sub(s.p[b],s.p[a]),d=len(delta),alpha=c.solver==='xpbd'?(k.kind==='bend'?c.bendCompliance:c.compliance)/(dt*dt):0,den=w[a]+w[b]+alpha;if(d<1e-10||den===0)continue;const dl=(-(d-k.rest)-alpha*lambda[j])/den;lambda[j]+=dl;const n=mul(delta,1/d);s.p[a]=sub(s.p[a],mul(n,w[a]*dl));s.p[b]=add(s.p[b],mul(n,w[b]*dl));}for(let i=0;i<s.p.length;i++)if(w[i])s.p[i][1]=Math.max(c.floor,s.p[i][1]);}
 for(let i=0;i<s.p.length;i++)s.v[i]=w[i]?mul(sub(s.p[i],old[i]),1/dt):[0,0,0];if((step+1)%60===0)cache.set(step+1,copy(s));}
 const errors=c.constraints.map(k=>Math.abs(dist(s.p[index.get(k.a)],s.p[index.get(k.b)])-k.rest));
 return {positions:s.p,diagnostics:{solver:c.solver,step:frame,dt,iterations:c.iterations,maxConstraintError:Math.max(...errors),kineticEnergy:s.v.reduce((n,v,i)=>n+w[i]*dot(v,v)/2,0),potentialEnergy:s.p.reduce((n,p,i)=>n-w[i]*dot(c.gravity,p),0)}};
}
export function applyDynamics(ir,t,poses){
 const diagnostics={};
 if(ir.ik){const k=ir.ik,initial=k.joints.map(id=>poses.get(id).position),target=poses.get(k.target).position,sol=k.solver==='two-bone'?twoBone(initial[0],target,k.pole,k.lengths):fabrik(initial,target,k.lengths);for(let i=0;i<k.joints.length;i++)poses.get(k.joints[i]).position=sol.points[i];
 for(let i=0;i<k.links.length;i++){const a=sol.points[i],b=sol.points[i+1],v=sub(b,a),p=poses.get(k.links[i]);p.position=mul(add(a,b),.5);p.scale[0]=k.lengths[i];p.rotation=[0,-Math.atan2(v[2],v[0]),Math.atan2(v[1],Math.hypot(v[0],v[2]))];}
 diagnostics.ik={solver:k.solver,error:sol.error,iterations:sol.iterations,reachable:sol.reachable,points:sol.points,target:target.slice()};}
 if(ir.physics){const s=physicsAt(ir,t);ir.physics.particles.forEach((id,i)=>poses.get(id).position=s.positions[i]);diagnostics.physics=s.diagnostics;}return diagnostics;
}
export function dynamicsScene(kind){
 const objects=[],o=(id,position,shape='sphere',scale=[.22,.22,.22],color='#55b8df')=>{objects.push({id,name:id,shape,position,scale,color,rotation:[0,0,0],opacity:1,metalness:.2,roughness:.45});return id};
 const common={version:2,title:'',duration:10,background:'#081326',camera:{position:[6,4,9],target:[0,1,0],fov:40},objects,tracks:[],labels:[],captions:[],signals:[],review:[]};
 if(kind==='two-bone'||kind==='fabrik'){const n=kind==='two-bone'?2:4,joints=[],links=[],lengths=[];for(let i=0;i<=n;i++){joints.push(o('joint'+i,[-2+i,1+(i%2)*.4,0],'sphere',[.28,.28,.28],'#f3c166'));if(i<n){links.push(o('link'+i,[-1.5+i,1.2,0],'box',[1,.16,.16]));lengths.push(Math.hypot(1,.4));}}const target=o('target',[0,2,0],'sphere',[.32,.32,.32],'#ff5577');common.ik={solver:kind,joints,links,lengths,target,pole:[-2,4,0]};common.tracks.push({object:target,property:'position',keys:[{time:0,value:[-1,2,0]},{time:3,value:[-.2,1.4,.4]},{time:6,value:[1,2,.6]},{time:10,value:[-1,2,0]}]});common.title='机械臂 '+kind+' · 实时 IK';common.labels.push({object:target,text:'IK 目标'});common.review.push('几何 IK 示意，不包含关节限位、负载或工业机器人动力学。');common.captions.push({start:0,end:10,text:'每帧重新求解 IK；选中 target 编辑位置关键帧。'});}
 else {const particles=[],constraints=[];for(let y=0;y<5;y++)for(let x=0;x<6;x++)particles.push(o('p'+y+'_'+x,[(x-2.5)*.55,3-y*.55,0]));for(let y=0;y<5;y++)for(let x=0;x<6;x++){const a='p'+y+'_'+x;for(const [dx,dy,kind] of [[1,0,'distance'],[0,1,'distance'],[2,0,'bend'],[0,2,'bend']])if(x+dx<6&&y+dy<5)constraints.push({a,b:'p'+(y+dy)+'_'+(x+dx),kind,rest:.55*(dx+dy)});}common.physics={solver:kind==='pbd'?'pbd':'xpbd',particles,fixed:['p0_0','p0_5'],constraints,gravity:[0,-9.81,.7],damping:.015,compliance:.00005,bendCompliance:.001,iterations:8,floor:-.5};o('floor',[0,-.56,0],'box',[5,.1,3],'#354758');common.title=common.physics.solver.toUpperCase()+' · 柔性网格实验';common.review.push('单位质量质点网格，弯曲使用跨两节点距离近似；非连续体材料仿真，无自碰撞。');common.captions.push({start:0,end:10,text:'固定时间步、距离及近似弯曲约束；Inspector 显示能量与误差。'});}
 return common;
}
