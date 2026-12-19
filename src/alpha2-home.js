import './alpha2-home.css';
import {EDITOR_MODULES} from './editor-contract.mjs';

// Navigation only. Projects, Undo and the editor session belong to the host.
// Labels are compact variants of the shared editor contract, not new commands.
const groups = [
 ['内容与人物', 'portrait', ['character', 'writing', 'motion']],
 ['画面与科学', 'cube',     ['scene', 'electronics', 'three']],
 ['声音与剪辑', 'music',    ['voice', 'music', 'editing']],
 ['管理与交付', 'layers',   ['assets', 'render', 'project']]
];
const captions = {
 character:['Alan 3D 人物','表情、动作与换装'], writing:['文案文字','脚本、分镜与字幕'],
 motion:['动效编辑','动态图文与科技特效'], scene:['场景编辑','布景、灯光与镜头'],
 electronics:['电子仿真','器件拆解与工作原理'], three:['Three.js 编辑','三维对象与材质'],
 voice:['人声工作室','旁白、配音与口型'], music:['音乐工作室','配乐、试听与音量'],
 editing:['视频剪辑','多轨编排与裁剪'], assets:['素材管理','导入与复用素材'],
 render:['渲染导出','选择画质，生成视频'], project:['工程管理','保存、打开与备份']
};
const paths = {
 home:'M2 11 12 3l10 8m-17-2v12h5v-7h4v7h5V9',
 folder:'M3 7V5q0-1 1-1h6l2 2h8q1 0 1 1v12q0 1-1 1H4q-1 0-1-1zM3 9h18',
 projects:'M3 19V5q0-1 1-1h6l2 2h7q1 0 1 1v2M3 20l3-10h16l-3 10z',
 templates:'M3 4h18v16H3zM3 9h18M10 9v11',
 help:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9 9a3 3 0 1 1 4.3 2.7Q12 12.5 12 14m0 3h.01',
 settings:'M10 2h4l.6 2.6L17 6l2.6-.7 2 3.4-1.9 2v2.6l1.9 2-2 3.4-2.6-.7-2.4 1.4L14 22h-4l-.6-2.6L7 18l-2.6.7-2-3.4 1.9-2v-2.6l-1.9-2 2-3.4L7 6l2.4-1.4zM8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
 plus:'M4 12h16M12 4v16', play:'M6 3.5 20 12 6 20.5z', more:'M4 12h.1M12 12h.1M20 12h.1',
 portrait:'M4 3h16v18H4zM9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 18q0-3 5-3t5 3',
 cube:'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
 layers:'M12 2 22 7l-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
 character:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M3.5 21c0-5 3.4-7 8.5-7s8.5 2 8.5 7z',
 writing:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
 motion:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6M4 3v3M2.5 4.5h3',
 scene:'M2 20 9 8l4 6 3-4 6 10zM13 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 electronics:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
 voice:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 1 0 14 0M12 17v4m-4 0h8',
 music:'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 editing:'M3 9h18v12H3zM3 9 2 5l18-3 1 4zM7 4l3 3m3-4 3 3M10 12l5 3-5 3z',
 render:'M3 3h18v18H3zM7 3v18M17 3v18M3 7h4m-4 5h4m-4 5h4M17 7h4m-4 5h4m-4 5h4M10 9l4 3-4 3z'
};
function node(tag, cls, text){
 const n=document.createElement(tag); if(cls)n.className='ah-'+cls;
 if(text!=null)n.textContent=text; return n;
}
export function alpha2HomeIcon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',paths[{assets:'folder',project:'settings',three:'cube'}[key]||key]);
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width',key==='more'?'4':'1.65');
 svg.setAttribute('stroke-linejoin','round');svg.setAttribute('stroke-linecap','round');
 svg.setAttribute('fill','none');svg.append(path);return svg;
}
function command(cls,key,title,fn,brief){
 const b=node('button',cls);b.type='button';b.onclick=fn;
 if(key)b.append(alpha2HomeIcon(key));
 const words=node('span','words',title);
 if(brief)words.append(node('small','brief',brief));
 b.append(words);return b;
}
function localCover(value){
 if(typeof value!=='string'||!value||value.length>2_000_000)return null;
 if(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value))return value;
 try{
  const u=new URL(value,location.href);
  if(u.origin===location.origin&&/^(https?:|blob:)$/.test(u.protocol)&&!u.username&&!u.password)return u.href;
 }catch{}
 return null;
}
function cardDetail(item){
 const parts=[];
 if(Number.isFinite(item.duration))parts.push(Number(item.duration.toFixed(1))+' 秒');
 if(Number.isInteger(item.clips))parts.push(item.clips+' 个片段');
 const date=new Date(item.savedAt);
 if(item.savedAt&&Number.isFinite(+date))parts.push(date.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'}));
 return parts.join(' · ');
}
const tabs=[
 ['home','home','工作室首页'],['projects','projects','我的工程'],['assets','folder','素材资产'],
 ['templates','templates','模板中心'],['help','help','帮助与教程'],['settings','settings','设置']
];

export function mountAlpha2Home({root=document.body,actions,getRecent=()=>[],canResume=()=>false,getStatus=()=>({}),example}){
 const element=node('div');element.id='alpha2Home';element.hidden=true;
 const top=node('div','head'),brand=node('div','brand'),badges=node('div','status');
 const nav=node('nav','nav'),scroll=node('div','scroll'),page=node('div','page'),notice=node('div','notice');
 brand.innerHTML='<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="#ff525a" d="M1 30 13 2h6l12 28h-7l-2.5-6H10.4L8 30zM12.5 18h7L16 9Z" fill-rule="evenodd"/></svg>';
 brand.append(node('strong',null,'Alan Video Lab V2.0'),node('span','subtitle','大A科普视频工作室'));
 const headTools=node('div','header-tools');
 top.append(brand,badges);
 if(typeof actions.version==='function'){
  const version=node('button','version','版本');version.id='alpha2HomeVersion';version.type='button';
  version.setAttribute('aria-haspopup','dialog');version.setAttribute('aria-controls','buildVersionDialog');
  version.setAttribute('aria-label','查看版本、提交与构建时间');version.onclick=actions.version;headTools.append(version);
 }
 if(typeof actions.tasks==='function'){
  const tasks=command('version',null,'任务中心',()=>run('tasks'));tasks.id='uxHomeTasks';headTools.append(tasks);
 }
 if(headTools.childElementCount)top.append(headTools);
 nav.setAttribute('aria-label','工作室导航');page.tabIndex=-1;page.setAttribute('role','main');
 notice.setAttribute('role','alert');scroll.append(notice,page);element.append(top,nav,scroll);
 root.append(element);
 let section='home',busy=false;
 const navButtons=new Map(),catalog=new Map(EDITOR_MODULES.map(m=>[m.id,m]));
 function error(e){notice.textContent=e?.message||'操作失败，请重试。'}
 async function run(name,...args){
  if(busy)return;
  busy=true;notice.textContent='';
  try{
   if(typeof actions[name]!=='function')throw Error('此操作当前不可用。');
   await actions[name](...args);
  }catch(e){error(e)}
  finally{busy=false}
 }
 function go(id){
  if(id==='assets')return typeof actions.globalAssets==='function'?run('globalAssets'):run('module','assets');
  if(id==='templates'&&typeof actions.templates==='function')return run('templates');
  if(id==='settings')return run('settings');
  section=id;refresh();scroll.scrollTop=0;page.focus({preventScroll:true});
 }
 for(const [id,icon,label] of tabs){
  const b=command('nav-item',icon,label,()=>go(id));b.dataset.a2Section=id;
  navButtons.set(id,b);nav.append(b);
 }
 function action(id,icon,title,cls='action'){
  const b=command(cls,icon,title,()=>run(id));b.dataset.a2HomeAction=id;return b;
 }
 function header(title,hint){
  const hero=node('div','hero');
  const monitor=node('div','monitor');monitor.setAttribute('aria-hidden','true');
  monitor.append(brand.firstElementChild.cloneNode(true));
  hero.append(node('h1',null,title),node('p',null,hint),monitor);
  return hero;
 }
 function starters(){
  const row=node('div','actions');
  const resume=action('resume','play','继续上次创作');
  if(!canResume()){
   resume.disabled=true;
   resume.querySelector('.ah-words').append(node('small','brief','暂无本机记录'));
  }
  row.append(action('create','plus','新建科普视频'),action('open','folder','打开工程'),resume);
  return row;
 }
 function project(item,exampleCard=false){
  const b=command('card',null,item.title||'未命名工程',
   exampleCard?()=>run('example'):()=>run('resume',item.id),cardDetail(item));
  if(exampleCard)b.dataset.a2HomeAction='example';else b.dataset.a2Recent=String(item.id);
  const cover=node('span','cover'),source=localCover(item.thumbnail);
  cover.append(alpha2HomeIcon(exampleCard?'electronics':'editing'));
  if(source){
   const img=node('img');img.alt='';img.onerror=()=>img.remove();
   img.src=source;cover.append(img);
  }
  if(exampleCard)cover.append(node('span','tag',source?'可编辑示例':'电路示意 · 可编辑示例'));
  b.prepend(cover);return b;
 }
 function template(id,label,detail,photo){
  const b=command('card',null,label,()=>run('module',id),detail);
  const cover=node('span','cover');b.dataset.a2Template=id;
  if(photo){const img=node('img');img.src='./motion-scenes/'+photo+'.webp';img.alt='';cover.append(img)}
  else cover.append(alpha2HomeIcon(id));
  cover.append(node('span','tag','模板库'));b.prepend(cover);return b;
 }
 function gallery(records){
  const recent=section==='projects',templates=section==='templates',cards=node('div','cards');
  const sample=typeof example==='function'?example():example;
  const hasSample=sample!==null&&typeof actions.example==='function';
  if(!templates){
   if(!recent)page.append(node('h2',null,records.length?'最近工程':'从示例与模板开始'));
   for(const r of records.slice(0,recent?records.length:hasSample?2:3))cards.append(project(r));
  }
  if(hasSample&&!recent)cards.append(project(sample??{title:'功率管拆解与工作原理'},true));
  if(templates||(!records.length&&!recent)){
   cards.append(template('electronics','电子器件','拆解与科学演示','electronics'),template('scene','场景与动作','布置讲解环境','lab'));
   if(templates||!hasSample)cards.append(template('motion','原生动效','动态图文与片头','studio'));
  }
  if(!recent&&!templates)cards.append(command('more','more','更多工程',()=>go('projects')));
  if(recent&&!records.length)page.append(node('p','empty','这台设备还没有最近工程。可以新建视频，或打开已备份的工程文件。'));
  else page.append(cards);
 }
 function modules(){
  const title=node('h2',null,'功能模块');title.append(node('span','count','（'+catalog.size+'）'));
  const grid=node('div','groups');page.append(title,grid);
  for(const [group,key,ids] of groups){
   const row=node('section','group'),title=node('h3',null,group);
   title.prepend(alpha2HomeIcon(key));row.append(title);
   for(const id of ids){
    const entry=catalog.get(id);
    if(!entry)continue;
    const [name,hint]=captions[id];
    const b=command('module',id,name,()=>run('module',id),hint);
    b.dataset.a2Module=id;b.title=entry.description;row.append(b);
   }
   grid.append(row);
  }
 }
 function refresh(){
  notice.textContent='';page.replaceChildren();
  for(const [id,b] of navButtons){
   if(section===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  element.dataset.page=section;
  try{
   const status=getStatus()||{};
   badges.replaceChildren();
   for(const [label,value] of [['Mac 本地',status.local||'未验证'],['Dot 云端',status.cloud||'未连接']]){
    const pill=node('span','pill',label);pill.append(node('span',null,value));badges.append(pill);
   }
   const records=getRecent()||[];
   if(section==='home'){
    page.append(header('欢迎使用 Alan Video Lab V2.0','从创意到成片，七步制作科普视频。'),starters());
    gallery(records);modules();
   }else if(section==='projects'){
    page.append(header('我的工程','最近记录仅保存在此浏览器。更换设备前请备份工程和原始素材。'),starters());gallery(records);
   }else if(section==='templates'){
    page.append(header('模板中心','选择一种创作方式，进入对应工具后预览与编辑。'));gallery(records);
   }else{
    page.append(header('帮助与教程','不用连接 AI，也能从文案开始，手动完成一条科普视频。'));
    const tips=node('div','tips');
    for(const [label,tip,fn] of [
     ['新建科普视频','按文案、分镜、画面、动效、声音、剪辑、导出依次制作。',()=>run('create')],
     ['在时间轴上剪辑','选择片段，拖动调整位置；拖动片段边缘可改变时长。',()=>run('module','editing')],
     ['备份工程','导出工程文件时另存原始音视频。换电脑后打开工程并重连素材。',()=>run('module','project')],
     ['导出视频','先检查画面和音轨，再选择画质和格式。',()=>run('module','render')]
    ])tips.append(command('tip','play',label,fn,tip));
    page.append(tips);
   }
  }catch(e){error(e)}
 }
 element.addEventListener('keydown',event=>{
  event.stopPropagation();
  if(event.key==='Escape'&&section!=='home')go('home');
 });
 return {
  element,refresh,
  show(){element.hidden=false;go('home')},
  hide(){element.hidden=true},
  destroy(){element.remove()}
 };
}
