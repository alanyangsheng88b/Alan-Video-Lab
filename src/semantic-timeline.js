import './semantic-timeline.css';

// Presentation order only. SceneIR, export compositing and persisted track IDs are untouched.
export const TRACK_VIEW=[
 [1,'picture','3D 画面'],[0,'picture','实拍 / 视频素材'],[7,'alan','Alan'],
 [6,'music','音乐'],[5,'voice','人声'],[2,'text-motion','文字 / 动效'],
 [3,'text-motion','科普标注'],[4,'captions','字幕']
];

export function installTimelineMenu({lanes,more,resolve,selected}){
 const panel=document.createElement('div');
 panel.id='timelineContextMenu';panel.setAttribute('role','menu');panel.setAttribute('aria-label','时间轴操作');panel.hidden=true;
 document.body.append(panel);
 let anchor=null;
 function close(focus=false){
  if(panel.hidden)return;
  panel.hidden=true;
  anchor?.removeAttribute('data-menu-target');
  if(focus&&anchor?.isConnected)anchor.focus({preventScroll:true});
  anchor=null;
 }
 function open(spec,el,event){
  if(!spec?.items.length)return;
  event.preventDefault();event.stopPropagation();
  close();
  anchor=el;el.dataset.menuTarget='true';
  panel.replaceChildren();
  const title=document.createElement('div');title.className='timeline-menu-title';title.textContent=spec.title;panel.append(title);
  for(const [name,action,why] of spec.items){
   const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.tabIndex=-1;b.textContent=name;
   if(why){b.setAttribute('aria-disabled','true');const reason=document.createElement('small');reason.textContent=why;b.append(reason)}
   b.onclick=()=>{if(why)return;close(true);action()};
   panel.append(b);
  }
  panel.hidden=false;
  const box=el.getBoundingClientRect(), visual=window.visualViewport,w=visual?.width??innerWidth,h=visual?.height??innerHeight;
  const pointer=event.type==='contextmenu'&&event.clientX!==0;
  panel.style.left=Math.max(8,Math.min(pointer?event.clientX:box.left,w-panel.offsetWidth-8))+'px';
  panel.style.top=Math.max(8,Math.min(pointer?event.clientY:box.bottom,h-panel.offsetHeight-8))+'px';
  panel.querySelector('button')?.focus({preventScroll:true});
 }
 function inLane(e){
  const el=e.target.closest?.('[data-background-clip],.clip,.tracklabel,.trackbody');
  if(!el||!lanes.contains(el))return;
  const focus=el.querySelector?.('.track-name')??el;
  open(resolve(el,e),focus,e);
 }
 lanes.addEventListener('contextmenu',inLane);
 lanes.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))inLane(e)});
 more.addEventListener('click',e=>{
  const clip=selected(),found=clip&&[...lanes.querySelectorAll('.clip')].find(x=>x.dataset.clipId===clip.id);
  if(found)open(resolve(found,e),more,e);
 });
 panel.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
  if(e.key==='Tab'){close(true);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const items=[...panel.querySelectorAll('button')],i=items.indexOf(document.activeElement);
  items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowUp'?-1:1)+items.length)%items.length]?.focus();
 });
 document.addEventListener('pointerdown',e=>{if(!panel.contains(e.target))close()});
 window.addEventListener('resize',()=>close(true));
 return {close};
}
