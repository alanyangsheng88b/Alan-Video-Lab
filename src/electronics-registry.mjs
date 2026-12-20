// Read-only part index shared by asset metadata and the native CAD inspector.
// IDs are local to a single asset; no change to persisted project IDs or CAD.
const idPattern=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
function records(value,kind){
 if(!Array.isArray(value)||value.length>4096)throw Error(kind+'数量无效');
 const seen=new Set();
 for(const item of value){
  if(!item||typeof item.id!=='string'||!idPattern.test(item.id)||seen.has(item.id))throw Error(kind+'标识无效或重复');
  seen.add(item.id);
 }
 return value;
}
export function partTree({parts,ports=[],knowledge=[]}){
 const index=new Map(records(parts,'部件').map(p=>[p.id,{part:structuredClone(p),children:[],ports:[],knowledge:[]}]));
 const roots=[];
 for(const {part:{id,parentId}} of index.values()){
  if(parentId==null){roots.push(id);continue}
  if(!index.has(parentId))throw Error('引用了不存在的父部件');
  index.get(parentId).children.push(id);
 }
 // Validate the entire parent graph, including unreachable cycles.
 const validated=new Set(), visiting=new Set();
 for(const id of index.keys()){
  let next=id;
  while(next!=null&&!validated.has(next)){
   if(visiting.has(next))throw Error('部件层级存在循环');
   visiting.add(next);next=index.get(next).part.parentId;
  }
  for(const item of visiting)validated.add(item);
  visiting.clear();
 }
 for(const port of records(ports,'端口')){
  if(!index.has(port.partId))throw Error('端口未指向有效部件');
  index.get(port.partId).ports.push(structuredClone(port));
 }
 for(const item of records(knowledge,'知识')){
  if(item.subjectPartId==null)continue;
  if(!index.has(item.subjectPartId))throw Error('知识未指向有效部件');
  index.get(item.subjectPartId).knowledge.push(structuredClone(item));
 }
 return {roots,get:id=>index.get(id)};
}
const to220=[
 ['body','环氧塑封体','Mold compound','保护芯片与内部连线。具体塑封材料和配方随器件而异。'],
 ['tab','金属散热片','Heat spreader','为芯片提供散热路径。本模型不用于判断实际器件的外露散热片是否绝缘。'],
 ['die','硅芯片','Silicon die','此处仅表示封装中的硅芯片，不代表实际沟槽、掺杂分布或工艺尺寸。'],
 ['gate','栅极','Gate','对增强型 N 沟道器件，足够的栅源电压可形成反型沟道。','G','in'],
 ['drain','漏极','Drain','功率通路的端子。模型不替代具体器件的数据手册和引脚表。','D','inout'],
 ['source','源极','Source','栅源电压以源极为参考；功率端子的实际连接须核对型号。','S','inout'],
];
export const nativeMosfetStructureSource='https://www.infineon.com/technology/mosfets';
export function nativeMosfetPartTree(parts){
 const byRole=new Map(to220.map(row=>[row[0],row]));
 const known=parts.filter(p=>byRole.has(p.id)).map(p=>byRole.get(p.id));
 return partTree({
  parts:known.map(([id,zh,en])=>({id,parentId:null,names:{zh,en}})),
  ports:known.flatMap(([id,,,,symbol,direction])=>symbol?[{id:'port.'+id,partId:id,symbol,direction,number:null}]:[]),
  knowledge:known.map(([id,,,body])=>({id:'knowledge.'+id,subjectPartId:id,body,evidence:'teaching',sourceUrl:id==='body'||id==='tab'?null:nativeMosfetStructureSource})),
 });
}
