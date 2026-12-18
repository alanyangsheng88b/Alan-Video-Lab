// Edits are local, data-only, reversible, and intentionally limited to this
// grammar. Unsupported prose must never become an implicit generation request.
export function parseStudioEdit(input) {
 const s=String(input??'').trim().replace(/[。！!]+$/u,'').replace(/\s+/gu,'');
 if(!s||s.length>72)throw Error('请输入一条简短的部件修改指令。');
 if(/^(锁定|解锁)(?:衣服|服装)$/u.test(s))return {channel:'outfitLock',value:s.startsWith('锁定')};
 if(/^(隐藏|显示)(?:橙色)?(?:斜挎包|挎包)$/u.test(s))return {channel:'visibility',part:'bag',value:s.startsWith('显示')};
 if(/^(移除|去掉)(?:橙色)?(?:斜挎包|挎包)$/u.test(s))return {channel:'outfit',part:'bag',value:'off'};
 if(/^(添加|恢复)(?:橙色)?(?:斜挎包|挎包)$/u.test(s))return {channel:'outfit',part:'bag',value:'on'};
 if(/^(隐藏|显示)(头发|帽子|鞋子|上衣|裤子)$/u.test(s)){
  const part={头发:'hair',帽子:'hat',鞋子:'shoes',上衣:'shirt',裤子:'pants'}[s.slice(2)];
  return {channel:'visibility',part,value:s.startsWith('显示')};
 }
 const outfit=s.match(/^(?:把)?(上衣|短袖|裤子|裤装)(?:换成|改成)(连帽卫衣|连帽衫|夹克|衬衫|T恤|短裤|长裤|牛仔裤|长牛仔裤|裙子)$/iu);
 if(outfit){
  const part=['上衣','短袖'].includes(outfit[1])?'top':'bottom';
  const val=({top:{连帽卫衣:'hoodie',连帽衫:'hoodie',夹克:'jacket',衬衫:'shirt',T恤:'tee'},bottom:{短裤:'shorts',长裤:'trousers',牛仔裤:'jeans',长牛仔裤:'jeans',裙子:'skirt'}}[part])[outfit[2].replace(/^t/u,'T')];
  if(val)return {channel:'outfit',part,value:val};
 }
 throw Error('这条指令还不支持。可试「上衣换成夹克」「恢复橙色斜挎包」「隐藏头发」或使用手动编辑。');
}
export function createStudioHistory(initial, limit=40) {
 let frames=[structuredClone(initial)],i=0;
 return {
  get current(){return structuredClone(frames[i])},get canUndo(){return i>0},get canRedo(){return i<frames.length-1},
  reset(s){frames=[structuredClone(s)];i=0},
  push(s){
   if(JSON.stringify(frames[i])===JSON.stringify(s))return false;
   frames=frames.slice(0,i+1);frames.push(structuredClone(s));if(frames.length>limit)frames.shift();i=frames.length-1;return true;
  },
  undo(){if(i>0)i--;return structuredClone(frames[i])},
  redo(){if(i<frames.length-1)i++;return structuredClone(frames[i])}
 };
}

const validOutfits=[
 ['auto','hoodie','shirt','tee','jacket','longSleeve'],
 ['auto','jeans','trousers','shorts','skirt'],
 ['auto','on','off']
];
const colorParts=new Set(['skin','hair','shirt','pants','bag']);
const visibleParts=new Set(['hat','hair','shirt','pants','shoes','bag']);
export function normalizeStudioRecipe(state) {
 if(!state||!Array.isArray(state.outfit)||state.outfit.length!==3||
     !state.outfit.every((v,i)=>validOutfits[i].includes(v)))throw Error('本地方案无效。');
 const filtered=(source,keys,isValid)=>Object.fromEntries(Object.entries(source??{}).filter(([k,v])=>keys.has(k)&&isValid(v)));
 return {outfit:[...state.outfit],locked:state.locked===true,edits:{
  colors:filtered(state.edits?.colors,colorParts,v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)),
  visibility:filtered(state.edits?.visibility,visibleParts,v=>typeof v==='boolean'),
 }};
}
