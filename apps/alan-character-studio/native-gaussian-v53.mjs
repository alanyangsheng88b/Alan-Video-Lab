import './native-gaussian-v53.css';
import {mountGaussianGenerationV53} from './gaussian-generation-v53.mjs';

// The real renderer is the same first-party viewer as the standalone route.
// Keep the loaded document on studio changes, including a locally selected file.
export function mountNativeGaussianV53(root,{step}={}){
 const $=s=>root.querySelector(s);
 const board=$('.av-board'),material=$('#avatar-section-material'),input=$('#avatar-section-generate');
 const gaussTab=$('[data-workflow-step="material"]');
 const make=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e};
 const makeButton=text=>{const e=make('button',text);e.type='button';return e};
 const makeLink=text=>{
  const a=make('a',text);a.href='/gaussian/';a.target='_blank';a.rel='noopener noreferrer';
  return a;
 };
 const dock=make('section');dock.id='v53-gaussian-dock';dock.className='av-native-gaussian';dock.hidden=true;
 const bar=make('header');bar.className='av-native-gaussian-bar';
 const title=make('h2','原生 3DGS 视口');title.id='v53-gaussian-title';title.tabIndex=-1;
 const lane=make('small','静态资产 · 本机读取');bar.append(title,lane);
 dock.setAttribute('aria-labelledby',title.id);
 const back=makeButton('返回角色面板');back.id='v53-gaussian-dismiss';
 bar.append(makeLink('新标签页打开'),back);dock.append(bar);board.after(dock);
 const open=makeButton('在工作台打开高斯资产');open.id='v53-gaussian-open';
 const reopen=makeButton('回到原生 3DGS 视口');reopen.id='v53-gaussian-reopen';
 const updateAria=on=>{for(const e of [open,reopen])e.setAttribute('aria-expanded',String(on))};
 for(const e of [open,reopen])e.setAttribute('aria-controls',dock.id);
 updateAria(false);
 function signalVisibility(){
  // Parent and frame are our exact same-origin routes. Never send file bytes,
  // paths or camera data, and never post to cross-origin navigations.
  dock.querySelector('iframe')?.contentWindow?.postMessage({
   type:'alan-gaussian-visibility-v1',visible:!dock.hidden
  },location.origin);
 }

 let currentTransfer=null;
 function show(){
  if(root.dataset.stage!=='material')step?.('material',true);
  if(root.dataset.stage!=='material')return;
  if(!dock.querySelector('iframe')){
   const frame=make('iframe');
   frame.title='高斯资产浏览器';
   frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');
   frame.referrerPolicy='no-referrer';
   frame.addEventListener('load',signalVisibility);
   frame.src='/gaussian/?embedded=1';
   dock.append(frame);
  }
  root.dataset.gaussianDock='open';
  board.hidden=true;dock.hidden=false;updateAria(true);signalVisibility();
  title.focus({preventScroll:true});
  return dock.querySelector('iframe');
 }
 function close(focus=false){
  if(dock.hidden)return;
  delete root.dataset.gaussianDock;
  board.hidden=false;dock.hidden=true;updateAria(false);signalVisibility();
  if(focus){
   if(root.dataset.ready!=='true'){
    step?.('generate',true);
    open.focus({preventScroll:true});
   }else{
    reopen.focus({preventScroll:true});
    if(document.activeElement!==reopen)gaussTab.focus({preventScroll:true});
   }
  }
 }
 input.querySelector('.av-drop').before(open);
 mountGaussianGenerationV53(input,{openGenerated(file,{axis,signal}){
  const frame=show();if(!frame||signal.aborted)return Promise.resolve(false);
  currentTransfer?.finish(false);
  return new Promise(resolve=>{
   const id=crypto.randomUUID();let sent=false;
   const onAbort=()=>finish(false);
   const timer=setTimeout(()=>finish(false),75000);
   const timeoutPoke=setInterval(poke,250);
   function poke(){if(!sent)frame.contentWindow?.postMessage({type:'alan-gaussian-generation-ready-query-v1',id},location.origin);}
   function finish(ok){
    if(currentTransfer?.id!==id)return;
    clearInterval(timeoutPoke);clearTimeout(timer);signal.removeEventListener('abort',onAbort);
    if(!ok&&sent)frame.contentWindow?.postMessage({type:'alan-gaussian-generation-cancel-v1',id},location.origin);
    removeEventListener('message',received);currentTransfer=null;resolve(ok);
   }
   function received(e){
    if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.id!==id)return;
    if(!sent&&e.data.type==='alan-gaussian-generation-ready-v1'){
     sent=true;frame.contentWindow?.postMessage({type:'alan-gaussian-generation-load-v1',id,file,axis},location.origin);
    }else if(sent&&e.data.type==='alan-gaussian-generation-rendered-v1'&&typeof e.data.ok==='boolean')finish(e.data.ok);
   }
   currentTransfer={id,finish};signal.addEventListener('abort',onAbort,{once:true});addEventListener('message',received);poke();
  });
 }});
 // Native import never requires first creating a rig. Once a role is loaded,
 // the existing mesh-bound controls remain available behind 返回角色面板.
 material.querySelector('h2').after(reopen);
 const link=$('#v51-open-ply');
 if(link){link.href='/gaussian/';link.textContent='在新标签页打开本机高斯查看器';link.target='_blank';link.rel='noopener noreferrer'}
 open.addEventListener('click',show);reopen.addEventListener('click',show);
 back.addEventListener('click',()=>close(true));
 gaussTab.addEventListener('click',show);
 const observer=new MutationObserver(()=>{if(root.dataset.stage!=='material')close()});
 observer.observe(root,{attributes:true,attributeFilter:['data-stage']});
 addEventListener('pagehide',e=>{if(!e.persisted)observer.disconnect()});
}
