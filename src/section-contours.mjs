// Conservative local-space triangle section; rejects ambiguous topology rather than inventing caps.
export function sectionTopology(positions,indices){
 const fail=reason=>({ok:false,reason});
 if(!positions.length||positions.length%3||indices.length%3||indices.length>180000)return fail('invalid mesh or topology budget');
 const vertices=[],map=new Map(),ids=[],edges=new Map(),triangles=[];
 for(let i=0;i<positions.length;i+=3){const p=Array.from(positions.slice(i,i+3));if(!p.every(Number.isFinite))return fail('invalid vertex');const key=p.map(v=>Math.round(v/1e-6)).join(',');if(!map.has(key)){map.set(key,vertices.length);vertices.push(p)}ids.push(map.get(key))}
 const key=(a,b)=>a<b?a+':'+b:b+':'+a;
 for(let i=0;i<indices.length;i+=3){const raw=Array.from(indices.slice(i,i+3));if(raw.some(j=>!Number.isInteger(j)||j<0||j>=ids.length))return fail('invalid index');const t=raw.map(j=>ids[j]);if(new Set(t).size!==3)return fail('degenerate face');const [a,b,c]=t.map(j=>vertices[j]),u=b.map((v,k)=>v-a[k]),v=c.map((x,k)=>x-a[k]);if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1e-12)return fail('degenerate face');triangles.push(t);for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],k=key(a,b),e=edges.get(k)??[0,0];e[0]++;e[1]+=a<b?1:-1;edges.set(k,e)}}
 if([...edges.values()].some(e=>e[0]!==2||e[1]!==0))return fail('open, non-manifold or inconsistent winding');
 return {ok:true,vertices,triangles};
}
export function sectionContours(top,axis,depth){
 const fail=reason=>({ok:false,reason});if(!top.ok)return top;if(![0,1,2].includes(axis)||!Number.isFinite(depth))return fail('invalid plane');
 const {vertices,triangles}=top,other=[0,1,2].filter(i=>i!==axis),d=vertices.map(p=>p[axis]-depth),nodes=new Map(),adj=new Map(),outgoing=new Map(),incoming=new Map();
 if(d.some(v=>Math.abs(v)<1e-8))return fail('plane intersects a mesh vertex; adjust depth');
 const edge=(a,b)=>{const key=a<b?a+':'+b:b+':'+a;if(!nodes.has(key)){const t=d[a]/(d[a]-d[b]);nodes.set(key,other.map(k=>vertices[a][k]+t*(vertices[b][k]-vertices[a][k])));adj.set(key,[])}return key};
 for(const t of triangles){const hits=[];for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3];if((d[a]>0)!==(d[b]>0)){const k=edge(a,b);if(d[a]>0)hits.unshift(k);else hits.push(k)}}if(hits.length===2){const [a,b]=hits;if(adj.get(a).includes(b))return fail('duplicate contour edge');adj.get(a).push(b);adj.get(b).push(a);if(outgoing.has(a)||incoming.has(b))return fail('inconsistent contour winding');outgoing.set(a,b);incoming.set(b,a)}else if(hits.length)return fail('ambiguous intersection')}
 if([...adj.values()].some(a=>a.length!==2))return fail('open or branching contour');
 const loops=[],seen=new Set();for(const start of nodes.keys()){if(seen.has(start))continue;const loop=[];let cur=start;do{if(seen.has(cur))return fail('invalid contour');seen.add(cur);loop.push(nodes.get(cur));const next=outgoing.get(cur);if(!next)return fail('open oriented contour');cur=next}while(cur!==start);if(loop.length<3)return fail('short contour');loops.push(loop)}
 const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const area=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0)/2;
 const on=(a,b,p)=>Math.abs(orient(a,b,p))<1e-10&&p.every((x,k)=>x>=Math.min(a[k],b[k])-1e-8&&x<=Math.max(a[k],b[k])+1e-8);
 const crosses=(a,b,c,d)=>on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0);
 const segs=[];for(let l=0;l<loops.length;l++){const p=loops[l];if(Math.abs(area(p))<1e-10)return fail('zero area contour');for(let i=0;i<p.length;i++)segs.push({l,i,a:p[i],b:p[(i+1)%p.length]})}
 if(segs.length>2000)return fail('contour budget exceeded');
 for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){const a=segs[i],b=segs[j];if(a.l===b.l&&(Math.abs(a.i-b.i)===1||Math.abs(a.i-b.i)===loops[a.l].length-1))continue;if(crosses(a.a,a.b,b.a,b.b))return fail('self-intersecting or touching contours')}
 const inside=(p,poly)=>{let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit};
 const parents=loops.map((p,i)=>{const candidates=loops.map((q,j)=>j!==i&&inside(p[0],q)?j:-1).filter(j=>j>=0).sort((a,b)=>Math.abs(area(loops[a]))-Math.abs(area(loops[b])));return candidates[0]??-1});
 const level=i=>{let n=0;while(parents[i]>=0){i=parents[i];if(++n>loops.length)return -1}return n};
 if(loops.some((_,i)=>level(i)<0))return fail('invalid nesting');
 if(loops.some((p,i)=>parents[i]>=0&&Math.sign(area(p))===Math.sign(area(loops[parents[i]]))))return fail('overlapping nested solids or inconsistent cavity winding');
 const groups=loops.flatMap((p,i)=>level(i)%2===0?[{outer:p,holes:loops.filter((_,j)=>parents[j]===i)}]:[]);
 return {ok:true,groups,loops:loops.length};
}
