import {scultaExampleCards,filterScultaExampleCards} from './sculta-example-shelf.mjs';
import {obtainResult,verifyBundle,decodeFile} from './sculta-access.mjs';
import './sculta-example-shelf.css';

const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
export function mountScultaExampleShelf(host,{insert,notice}){
 const shell=node('details');shell.id='scultaExampleShelf';shell.className='keyframe-panel';
 const cards=scultaExampleCards();
 const summary=node('summary','科学 CAD 模型库 · '+cards.length+' 项');
 const search=node('input');search.id='scultaExampleSearch';search.type='search';search.placeholder='搜索厚膜电阻、MOSFET、GaN…';search.setAttribute('aria-label','搜索科学 CAD 模型');
 const category=node('select');category.id='scultaExampleCategory';category.setAttribute('aria-label','筛选器件类型');
 category.append(new Option('全部器件',''));
 for(const name of new Set(cards.map(x=>x.category)))category.append(new Option(name,name));
 const description=node('small','本机预制教学模型 · 原几何渲染缩略图 · 不代表实测尺寸或电路仿真。插入会使用播放头之后首个空闲区间。');
 const status=node('p');status.id='scultaExampleStatus';status.setAttribute('role','status');
 const count=node('small');count.id='scultaExampleCount';
 const list=node('div');list.className='sculta-example-cards';
 shell.append(summary,description,search,category,count,status,list);host.append(shell);
 const rows=new Map();let inserting=false;
 function enabled(){for(const r of rows.values())r.add.disabled=!r.bundle||inserting}
 function show(text){status.textContent=text}
 for(const card of cards){
  const article=node('article');article.dataset.scultaExample=card.id;
  const image=node('img');image.alt=card.title+' · 原几何缩略图';image.hidden=true;image.loading='eager';
  const message=node('small','等待核验资产');const name=node('strong',card.title);
  const type=node('small',card.category);const about=node('small',card.description);
  const add=node('button','插入时间轴');add.type='button';add.disabled=true;
  const retry=node('button','重试读取');retry.type='button';retry.hidden=true;
  const row={article,image,message,add,retry,bundle:null,pending:false,card};rows.set(card.id,row);
  article.append(image,name,type,about,message,add,retry);list.append(article);
  retry.onclick=()=>void load(row);
  add.onclick=async()=>{
   if(!row.bundle||inserting)return;
   inserting=true;enabled();show('正在验证并插入 '+card.title+'…');
   try{
    const result=await insert(row.bundle);
    const text='已插入 '+card.title+' · '+result.start.toFixed(2)+' 秒 · '+result.duration+' 秒 · 可撤销';
    show(text);notice(text);
   }catch(error){show(error.message);notice(error.message)}finally{inserting=false;enabled()}
  };
 }
 async function load(row){
  if(row.pending||row.bundle)return;
  row.pending=true;row.retry.hidden=true;row.message.textContent='正在核验本机预制资产…';
  try{
   const {card}=row,signal=AbortSignal.timeout(20000);
   const bundle=await obtainResult({example:card.path,model:card.claim.model,signal});
   await verifyBundle(bundle,card.claim,signal);
   if(!bundle.files.png)throw Error('缺少原始几何缩略图');
   // VerifyBundle independently checks the PNG bytes, MIME and SHA-256.
   // Insertion additionally runs the native named-part/geometry validation.
   const url=URL.createObjectURL(new Blob([decodeFile(bundle.files.png)],{type:'image/png'}));
   row.image.src=url;row.image.hidden=false;
   // Eager is intentional: the user can change filters while this image is
   // hidden, and a lazy image might never settle the verification queue.
   let timeout;try{await Promise.race([row.image.decode(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('缩略图解码超时')),6000)})])}finally{clearTimeout(timeout)}
   row.message.textContent=card.claim.model.parts.length+' 个部件 · 资产文件已通过 SHA-256 校验';
   row.bundle=bundle;row.article.dataset.verified='true';
  }catch(error){row.bundle=null;row.image.hidden=true;if(row.image.src.startsWith('blob:'))URL.revokeObjectURL(row.image.src);row.image.removeAttribute('src');
   row.message.textContent='未通过核验：'+error.message;row.retry.hidden=false;row.article.dataset.verified='false';
  }finally{row.pending=false;enabled()}
 }
 let loading=false;
 async function loadVisible(){
  if(loading||!shell.open)return;loading=true;
  try{
   // Bounded sequential verification: do not decode unrelated categories on
   // a constrained phone or repeatedly fetch already verified bundles.
   for(const row of rows.values()){
    if(!shell.open)break;
    if(!row.article.hidden&&!row.bundle&&!row.pending&&row.retry.hidden)await load(row);
   }
  }finally{loading=false;if(shell.open&&[...rows.values()].some(r=>!r.article.hidden&&!r.bundle&&!r.pending&&r.retry.hidden))void loadVisible()}
 }
 function render(){
  const matching=new Set(filterScultaExampleCards(cards,search.value,category.value).map(x=>x.id));
  for(const [id,row] of rows)row.article.hidden=!matching.has(id);
  count.textContent=matching.size?matching.size+' / '+cards.length+' 项模型':'没有匹配的模型';
  void loadVisible();
 }
 search.addEventListener('input',render);category.addEventListener('change',render);
 shell.addEventListener('toggle',()=>{if(shell.open)render()});
 render();
 return shell;
}
