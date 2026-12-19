import {alpha3Href,alpha3View,alpha3Routes} from './alpha3-route.mjs';
import './alpha3-shell.css';
// Home is a navigation destination, not a thirteenth editor.
const all=new Set([...alpha3Routes,'home']);
const tabs=[['editing','剪辑','M4 7h16v13H4zM4 7l15-4M7 11h10'],['character','人物','M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21v-3a7 7 0 0 1 14 0v3z'],['motion','动效','M2 13h4l3-7 4 12 3-7h6'],['scene','场景','M3 4h18v16H3zM3 17l5-5 3 3 4-5 6 7M8 7h.01'],['voice','人声','M9 7a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 12a7 7 0 0 0 14 0m-7 7v3'], ['directory','全部工作台','M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],['templates','模板','M4 4h16v16H4zM4 9h16M10 9v11'],['tasks','任务中心','M5 4h14v16H5zM8 8h8M8 12h8M8 16h5']];
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
function tabIcon(d){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
 path.setAttribute('d',d);svg.append(path);return svg;
}
export function installAlpha3Navigation({app,home,pause,isBusy,mountMotion,openCharacter,makeCatalog,notice}) {
 let mode='editing',character=null,motion=null,showingDraft=false,editScroll=0;
 const catalog=makeCatalog(open);
 const rail=el('nav');rail.id='alpha3Rail';rail.setAttribute('aria-label','专属工作台');
 const buttons=new Map();
 const status=el('span');status.id='a3-status';status.setAttribute('role','status');
 for(const [id,label,d] of tabs){
  const b=el('button');b.type='button';b.dataset.a3Route=id;if(['scene','voice'].includes(id))b.classList.add('claude-nav-extra');b.append(tabIcon(d),el('span',label));
  b.onclick=()=>open(id);rail.append(b);buttons.set(id,b);
 }
 const header=app.querySelector('header');header.after(rail);
 rail.append(status);
 const workspace=el('section');workspace.id='a3Motion';workspace.hidden=true;workspace.setAttribute('aria-label','动效工作台');
 const motionBody=el('div');motionBody.className='a3-motion-body';
 const head=el('div');head.className='a3-workspace-head';
 const title=el('h1','动效工作台');title.tabIndex=-1;
 const back=el('button','返回剪辑');back.type='button';back.onclick=()=>open('editing');
 head.append(title,back);workspace.append(head,motionBody);rail.after(workspace);

 const warning=el('dialog');warning.id='a3-draft-confirm';warning.setAttribute('aria-labelledby','a3-draft-title');
 const form=el('form');form.method='dialog';
 const h=el('h2','有未应用的修改');h.id='a3-draft-title';
 const p=el('p','放弃本次试调不会改动已保存的工程。');
 const keep=el('button','继续编辑');keep.value='stay';keep.autofocus=true;
 const toss=el('button','放弃并离开');toss.value='discard';
 form.append(h,p,keep,toss);warning.append(form);document.body.append(warning);

 function setMode(id){
  mode=id;app.dataset.alpha3Workspace=id;document.body.dataset.alpha3Workspace=id;
  for(const [key,b] of buttons)b.setAttribute('aria-current',key===id||(key==='directory'&&!buttons.has(id))?'page':'false');
  if(id==='motion')back.id='a3-back';else back.removeAttribute('id');
 }
 function say(text){status.textContent=text;notice?.(text)}
 function sync(next,replace=false){
  const u=alpha3Href(location.href,next,home.privateActor);
  if(u.href!==location.href)window.history[replace?'replaceState':'pushState'](null,'',u);
 }
 function closeCurrent(){
  if(motion){motion.dispose();motion=null;motionBody.replaceChildren()}
  workspace.hidden=true;catalog.close();delete app.dataset.a3Special;
 }
 function switchTo(id,{fromPop=false}={}){
  const fromEditor=mode==='editing'&&!home.isHome();
  if(fromEditor&&id!=='editing')editScroll=window.scrollY;
  closeCurrent();status.textContent='';
  // Carry the intended destination through the existing async draft guards.
  // A cancelled dialog never reaches here; no pending callback can leak.
  if(id==='home'){
   setMode('editing');
   home.show();
   sync(home.isHome()?'home':'editing',fromPop);
   return true;
  }
  home.reveal();
  if(id==='character'){
   character=openCharacter({onExit(next,info){
    character=null;
    switchTo(all.has(next)?next:'editing',{fromPop:info?.fromPop===true});
   }});
   if(!character){id='editing';say('无法打开人物工作台，请先结束当前操作。')}
  }else if(id==='motion'){
   workspace.hidden=false;app.dataset.a3Special='motion';
   try{motion=mountMotion(motionBody)}catch(error){closeCurrent();id='editing';say(error.message)}
  }else if(id!=='editing'){
   const activated=catalog.open(id);
   if(activated===false){catalog.close();id='editing'}
   else app.dataset.a3Special='catalog';
  }
  setMode(id);sync(id,fromPop);
  window.scrollTo({top:id==='editing'?editScroll:0,behavior:'instant'});
  if(id==='editing'){
   home.ui.openEditing();
   buttons.get('editing').focus({preventScroll:true});
  }else if(id==='motion')title.focus({preventScroll:true});
  return true;
 }
 function open(id,opts={}){
  if(!all.has(id))return false;
  if(showingDraft){if(opts.fromPop)sync(mode,true);return false}
  if(isBusy()){say('请先结束当前录制或导出。');if(opts.fromPop)sync(mode,true);return false}
  if(home.isHome()?id==='home':id===mode)return true;
  pause();
  if(character){
   character.requestExit(id,opts);
   if(opts.fromPop)sync(mode,true);
   return true;
  }
  if(motion?.dirty()){
   const opener=document.activeElement;
   showingDraft=true;warning.returnValue='stay';
   warning.addEventListener('close',()=>{
    showingDraft=false;
    if(warning.returnValue==='discard')switchTo(id,opts);
    else{if(opts.fromPop)sync(mode,true);opener?.focus?.()}
   },{once:true});
   warning.showModal();return true;
  }
  if(mode!=='editing'&&mode!=='motion'&&catalog.canLeave?.()===false){
   if(opts.fromPop)sync(mode,true);return false;
  }
  return switchTo(id,opts);
 }
 header.querySelector('#oneModules')?.addEventListener('click',goModules,true);
 function goModules(e){e.preventDefault();e.stopImmediatePropagation();open('directory')}
 const initialHome=home.isHome()?location.href:null;
 function onPop(){open(location.href===initialHome?'home':alpha3View(location.search),{fromPop:true})}
 window.addEventListener('popstate',onPop);
 setMode('editing');
 const tool=alpha3View(location.search);
 if(!home.isHome()&&tool!=='editing')open(tool);
 return {open,refresh(){motion?.refresh();if(app.dataset.a3Special==='catalog')catalog.refresh?.()}};
}
