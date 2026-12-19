import './ux-project-overview.css';
import {projectEntry,overviewAccess} from './ux-project-entry.mjs';
import {projectId,projectTitle} from './alpha2-project-index.mjs';
import {loadProject} from './storage.js';

function el(tag,text,className){
 const n=document.createElement(tag);
 if(text!==undefined)n.textContent=text;
 if(className)n.className=className;
 return n;
}

export function mountProjectOverview({record,access,homeHref,studioHref,shortcuts=[]}){
 const view=el('main',undefined,'ux-overview');view.id='uxProjectOverview';view.setAttribute('aria-labelledby','uxOverviewTitle');
 const bar=el('nav',undefined,'ux-overview__bar');bar.setAttribute('aria-label','工程位置');
 const back=el('a','工作室首页');back.href=homeHref;
 const current=el('span','工程概览');current.setAttribute('aria-current','page');bar.append(back,current);
 const panel=el('section',undefined,'ux-overview__panel');
 const title=el('h1',access==='missing'?'未找到工程':access==='error'?'无法读取工程':record.title);title.id='uxOverviewTitle';title.tabIndex=-1;
 const hint={
  draft:'新建草稿 · 从文案开始，可随时返回剪辑。',
  saved:'此浏览器的工程。进入工作台后可继续编辑原时间轴。',
  sample:'独立示例 · 修改不会覆盖你的工程。',
  missing:'此浏览器没有该工程的可用记录。回到首页，可以打开备份或新建工程。',
  error:'无法读取本机工程。原存档没有被覆盖。请返回首页，或刷新后重试。'
 }[access];
 panel.append(el('p','工程概览','ux-overview__label'),title,el('p',hint,'ux-overview__hint'));
 if(studioHref){
  const meta=el('dl',undefined,'ux-overview__stats');
  const stats=[['位置',access==='sample'?'隔离示例':'本机浏览器']];
  if(record.count!==null)stats.unshift(['片段',String(record.count)],['时间轴时长',Number(record.duration.toFixed(1))+' 秒']);
  for(const [label,value] of stats){const item=el('div');item.append(el('dt',label),el('dd',value));meta.append(item)}
  const enter=el('a',access==='draft'?'进入工作台并开始文案':'进入工作台','ux-overview__enter');enter.href=studioHref;enter.id='uxEnterStudio';
  panel.append(meta,enter);
  if(shortcuts.length){
   const nav=el('nav',undefined,'ux-overview__shortcuts');nav.setAttribute('aria-label','工作台快捷入口');
   for(const {name,href} of shortcuts){const a=el('a',name);a.href=href;nav.append(a)}
   panel.append(nav);
  }
 }
 view.append(bar,panel);document.body.append(view);
 title.focus({preventScroll:true});
 return view;
}

export async function startProjectOverview(){
 const q=new URLSearchParams(location.search);
 const privateActor=!!document.querySelector('meta[name="alan-private-sample"]');
 const docId=projectId(q), sample=q.get('workspace')==='example';
 const project=sample&&privateActor?'example':docId??'current';
 let saved,readError=false;
 if(!sample){
  try{saved=await loadProject(docId?'alan-v2-project:'+docId:undefined)}catch{readError=true}
  if(saved!=null&&!Array.isArray(saved.clips))readError=true;
 }
 const clips=Array.isArray(saved?.clips)?saved.clips:[];
 const record={
  title:sample&&privateActor?'功率管拆解与工作原理':projectTitle(clips),
  count:sample?null:clips.length,
  duration:clips.reduce((end,c)=>c&&Number.isFinite(c.start)&&Number.isFinite(c.duration)?Math.max(end,c.start+c.duration):end,0)
 };
 const access=overviewAccess(q,{project,exists:!!saved,clipCount:record.count,readError});
 const href=(view,guide,moduleId)=>projectEntry(location.href,{id:project,view,guide,moduleId,privateActor}).href;
 const available=['saved','draft','sample'].includes(access);
 mountProjectOverview({record,access,homeHref:href('home'),studioHref:available?href('editor',access==='draft'):null,
  shortcuts:access==='saved'?[['M01','继续写文案'],['M05','人物与动作库'],['M08','电子原理与 CAD'],['M09','浏览模板']].map(([id,name])=>({name,href:href('editor',false,id)})):[]});
}
