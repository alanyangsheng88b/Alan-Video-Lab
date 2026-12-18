import {version as studioVersion} from '../package.json';

export function installBuildVersionDialog() {
 const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const dialog=make('dialog');dialog.id='buildVersionDialog';dialog.setAttribute('aria-labelledby','buildVersionTitle');
 const title=make('h2','版本信息');title.id='buildVersionTitle';
 const info=make('p');info.id='buildVersionInfo';info.setAttribute('role','status');
 const link=make('a','GitHub 源码');link.target='_blank';link.rel='noopener noreferrer';link.hidden=true;
 const close=make('button','关闭');close.type='button';close.onclick=()=>dialog.close();
 dialog.append(title,info,link,close);document.body.append(dialog);
 let attempt=0,trigger=null;
 dialog.addEventListener('close',()=>{if(!dialog.open&&trigger?.isConnected)trigger.focus()});
 async function open(event){
  if(dialog.open)return;
  trigger=event?.currentTarget instanceof HTMLElement?event.currentTarget:document.activeElement;
  const current=++attempt;
  info.textContent='正在读取构建信息';link.hidden=true;link.removeAttribute('href');dialog.showModal();
  try{
   const response=await fetch('/build-info.json',{mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('not available');
   const stamp=await response.json();
   if(current!==attempt||!dialog.open)return;
   if(stamp?.name!=='alan-video-lab'||stamp.version!==studioVersion||typeof stamp.builtAt!=='string'||!Number.isFinite(Date.parse(stamp.builtAt)))throw Error('wrong build');
   const sha=/^[a-f0-9]{40}$/.test(stamp.commit??'')?stamp.commit:null;
   info.textContent='版本 '+stamp.version+'\nGit commit '+(sha??'本机未标注')+'\n构建时间 '+new Date(stamp.builtAt).toLocaleString('zh-CN',{timeZoneName:'short'});
   if(sha){link.href='https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/'+sha;link.hidden=false}
  }catch{if(current===attempt&&dialog.open)info.textContent='版本 '+studioVersion+' · 当前构建未提供有效的提交或时间。'}
 }
 return open;
}
