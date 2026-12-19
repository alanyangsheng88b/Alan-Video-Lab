import {mountAlpha2Home} from './alpha2-home.js';
import {projectEntry} from './ux-project-entry.mjs';
import {records} from './alpha2-project-index.mjs';
import {installAlpha3Navigation} from './alpha3-shell.js';
const icons={
 home:'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
 editing:'M3 8h18v13H3zM3 8l17-5m-13 1 3 3m4-5 3 3M9 13l6 2.5-6 2.5z',
 character:'M16 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21v-3a7 6 0 0 1 14 0v3z',
 writing:'M6 3h10l3 3v15H6zM9 10h7m-7 4h7m-7 4h4',
 motion:'m12 3 1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9zM20 4v4m-2-2h4',
 scene:'M3 4h18v16H3zM3 17l5-5 3 3 4-5 6 7M8 7h.01',
 electronics:'M6 6h12v12H6zM9 9h6v6H9zM9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
 three:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10',
 voice:'M9 7a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 12a7 7 0 0 0 14 0m-7 7v3m-3 0h6',
 music:'M9 18V6l11-3v13M9 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0Zm11-2a3 2 0 1 1-6 0 3 2 0 1 1 6 0Z',
 assets:'M3 7h7l2 2h9v11H3z',render:'M4 16v4h16v-4m-8-12v12m-4-4 4 4 4-4',
 project:'M4 4h16v16H4zM4 9h16m-12 4h8m-8 4h5'
};
const labels={editing:'剪辑',character:'人物',writing:'文案',scene:'场景',electronics:'电子仿真',three:'三维',
 motion:'动效',voice:'人声',music:'音乐',assets:'素材',render:'导出',project:'工程'};
function icon(id){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
 p.setAttribute('d',icons[id]);svg.append(p);return svg;
}
function button(id,label,fn){
 const b=document.createElement('button'),span=document.createElement('span');
 b.type='button';b.setAttribute('aria-label',label);span.textContent=label;b.append(icon(id),span);b.onclick=fn;
 return b;
}

export function installAlpha2Shell({openBuildVersion,app,ui,initialHome,read,pause,persist,getProject,openProjectFile,example,privateActor,alpha3}) {
 const lookup=id=>document.getElementById(id);
 let home,visible=false,workspaces=null;
 const tabs=new Map(),name=document.createElement('strong');name.id='alpha2ProjectName';
 const rail=document.createElement('nav');rail.id='alpha2ModuleRail';rail.setAttribute('aria-label','切换制作模块');
 function openModule(id) {
  if(workspaces)return workspaces.open(id);
  unshow();
  for(const [key,tab] of tabs)tab.setAttribute('aria-pressed',String(id===key));
  if(id==='editing'){
   app.querySelector('.library')?.classList.remove('drawer-open');
   app.querySelector('.assistant')?.classList.remove('drawer-open');
   const timeline=lookup('timelineToggle');
   if(timeline?.getAttribute('aria-expanded')==='false')timeline.click();
  }else ui.openModule(id);
 }
 for(const [id,label] of Object.entries(labels)){
  const b=button(id,label,()=>openModule(id));b.setAttribute('aria-label','模块：'+label);b.dataset.alpha2Module=id;b.setAttribute('aria-pressed',String(id==='editing'));
  tabs.set(id,b);rail.append(b);
 }
 const header=app.querySelector('header'),back=button('home','首页',()=>requestHome());back.id='alpha2HomeButton';
 header.prepend(back);header.querySelector('.brand').after(name);header.after(rail);
 function refresh(){
  const r=read();
  if(name.textContent!==r.title)name.textContent=r.title;
  name.title=r.title;
 }
 function requestHome(){if(workspaces)workspaces.open('home');else show()}
 function show(){
  if(read().busy)return;
  if(getProject()==='example'){
   pause();const u=route('current');u.searchParams.set('studio','home');
   persist().then(()=>location.assign(u.href)).catch(error=>{lookup('notice').textContent='无法返回首页：'+error.message});return;
  }
  pause();refresh();visible=true;app.hidden=true;
  home.show();
 }
 function unshow({routed=false}={}){
  if(!visible)return;
  visible=false;home.hide();app.hidden=false;
  const u=new URL(location.href);
  if(!routed&&u.searchParams.get('studio')==='home'){
   u.searchParams.set('studio','editor');
   if(privateActor)u.searchParams.set('workspace','actor');
   window.history.replaceState(null,'',u);
  }
  refresh();back.focus({preventScroll:true});
 }
 function route(id,guide=false){
  const u=new URL(location.href);
  u.searchParams.set('studio','editor');
  if(alpha3){u.searchParams.set('layout','alpha3');u.searchParams.delete('tool')}
  u.searchParams.delete('workspace');u.searchParams.delete('project');u.searchParams.delete('flow');
  if(id==='example')u.searchParams.set('workspace','example');
  else if(privateActor)u.searchParams.set('workspace','actor');
  if(id!=='current'&&id!=='example')u.searchParams.set('project',id);
  if(guide)u.searchParams.set('flow','guide');
  return u;
 }
 function projects(){
  const project=getProject();let rows=[];try{rows=records(localStorage)}catch{}
  if(!rows.some(x=>x.id===project)&&read().count>0&&project!=='example'){
   const r=read();rows.unshift({id:project,title:r.title,duration:r.duration,clips:r.count});
  }
  return rows.filter(r=>r.id!=='example'&&r.clips>0);
 }
 async function navigate(id,guide){
  try{
   // Opening the overview is not a mutation, and must not discard an editor save.
   if(read().count)await persist();
   location.assign(projectEntry(location.href,{id,privateActor,guide}).href);
  }catch(error){throw Error('工程未切换：'+error.message)}
 }
 function openGlobal(tool){
  if(workspaces)return workspaces.open(tool);
  const id=getProject(),href=projectEntry(location.href,{id,view:'editor',privateActor});
  href.searchParams.set('tool',tool);
  return location.assign(href.href);
 }
 home=mountAlpha2Home({root:document.body,actions:{
  version:openBuildVersion,
  create:()=>navigate(crypto.randomUUID().replaceAll('-',''),true),
  open:()=>{unshow();openProjectFile()},
  resume:(id)=>navigate(id??projects()[0]?.id??getProject()),
  example:example?()=>navigate('example'):undefined,
  module:openModule,templates:()=>openGlobal('templates'),tasks:()=>openGlobal('tasks'),globalAssets:()=>openGlobal('assets'),settings:()=>ui.openRuntime()
 },getRecent:projects,canResume:()=>projects().length>0,
 getStatus:()=>({local:'未连接',cloud:'未连接'}),
 example:example?{title:'功率管拆解与工作原理',duration:30,clips:22}:null});
 document.addEventListener('alan:home',requestHome);
 document.addEventListener('alan:editor',unshow);
 // A dedicated entry keeps explicit legacy/editor URLs backwards compatible.
 if(initialHome&&!app.inert)show();
 if(alpha3)workspaces=installAlpha3Navigation({app,home:{show,privateActor,reveal:()=>unshow({routed:true}),isHome:()=>visible,ui:{openEditing:()=>{
   app.querySelector('.library')?.classList.remove('drawer-open');
   app.querySelector('.assistant')?.classList.remove('drawer-open');
   if(lookup('timelineToggle')?.getAttribute('aria-expanded')==='false')lookup('timelineToggle').click();
 }}},...alpha3});
 refresh();
 return {refresh(){refresh();workspaces?.refresh()},openModule,isHome:()=>visible,activateGuide:()=>document.dispatchEvent(new CustomEvent('alan:guide',{detail:read().count?{}:{step:1}}))};
}
