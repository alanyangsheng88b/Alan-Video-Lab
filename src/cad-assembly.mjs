// Source assembly metadata: does not replace editable mesh transforms or invent CAD B-rep.
export function stepAssembly(root,count){
 if(!root||typeof root!=='object')return null;
 const nodes=[],seen=new Set();let malformed=false;
 function visit(n,parent,depth){
  if(!n||typeof n!=='object'||seen.has(n)||depth>15||nodes.length>=150){malformed=true;return}
  seen.add(n);const index=nodes.length,name=String(n.name??'').trim().slice(0,100)||'未命名源节点',parts=[];
  if(!Array.isArray(n.meshes)||!Array.isArray(n.children)){malformed=true;return}
  for(const i of n.meshes){if(!Number.isInteger(i)||i<0||i>=count){malformed=true;return}parts.push('cadPart'+i)}
  nodes.push({name,parent,parts:[...new Set(parts)]});for(const c of n.children)visit(c,index,depth+1);
 }
 visit(root,-1,0);return malformed||!nodes.length?null:nodes;
}
export function assemblyPartIds(nodes,index){
 const result=new Set(),visited=new Set();function walk(i){if(visited.has(i))return;visited.add(i);for(const p of nodes[i]?.parts??[])result.add(p);for(let j=i+1;j<nodes.length;j++)if(nodes[j].parent===i)walk(j)}walk(index);return [...result];
}
