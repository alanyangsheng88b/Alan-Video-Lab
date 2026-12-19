import {TRACK_VIEW} from './semantic-timeline.js';
import './claude-timeline.css';

const enabled=app=>app.hasAttribute('data-claude-editor')&&app.dataset.alpha3Workspace==='editing';
const rowsById=new Map(TRACK_VIEW.map(row=>[row[0],row]));
const candidateOrder=[4,3,2,7,1,0,null,5,6].map(id=>id===null?[null,'background','背景']:rowsById.get(id));
export function candidateTrackView(app){return enabled(app)?candidateOrder:null}

export function installCandidateTimeline(app,render){
 const timeline=app.querySelector('.timeline'),lanes=timeline.querySelector('#lanes');
 const divider=document.createElement('div');
 divider.id='claudeTimelineResize';divider.tabIndex=0;divider.setAttribute('role','separator');
 divider.setAttribute('aria-orientation','horizontal');divider.setAttribute('aria-label','调整时间轴高度');divider.setAttribute('aria-controls','lanes');
 divider.title='拖动调整时间轴高度 · ↑ 增高 / ↓ 降低 · Home 最低 / End 最高';
 timeline.prepend(divider);
 const desktop=matchMedia('(min-width:1025px) and (min-height:501px) and (pointer:fine)');
 const range=()=>[180,Math.max(180,Math.min(innerHeight-320,Math.floor(innerHeight*.6)))];
 let drag=null,lastEnabled=false,legacyShowAll=false,manual=null;
 const measure=()=>Math.round(timeline.getBoundingClientRect().height);
 const limit=h=>{const [min,max]=range();return Math.max(min,Math.min(max,h))};
 const syncRange=()=>{
  const [min,max]=range(),h=limit(measure());
  divider.setAttribute('aria-valuemin',String(min));divider.setAttribute('aria-valuemax',String(max));
  divider.setAttribute('aria-valuenow',String(h));divider.setAttribute('aria-valuetext',h+' 像素');
 };
 const resize=h=>{manual=limit(h);app.style.setProperty('--claude-timeline-height',manual+'px');syncRange()};
 const active=()=>enabled(app)&&desktop.matches&&!timeline.classList.contains('timeline-collapsed')&&!timeline.classList.contains('timeline-full');
 const sync=()=>{
  const next=enabled(app);
  if(next!==lastEnabled){
   const all=app.querySelector('#oneAllTracks');
   if(next)legacyShowAll=lanes.classList.contains('show-all-tracks');
   // Reuse the existing companion control so text and pressed state stay true.
   const showAll=next||legacyShowAll;
   if(all&&lanes.classList.contains('show-all-tracks')!==showAll)all.click();
   lastEnabled=next;
   render();
  }
  if(manual!==null&&desktop.matches&&active())resize(manual);
  else syncRange();
 };
 new MutationObserver(sync).observe(app,{attributes:true,attributeFilter:['data-claude-editor','data-alpha3-workspace']});
 new MutationObserver(sync).observe(timeline,{attributes:true,attributeFilter:['class']});
 desktop.addEventListener('change',sync);
 window.addEventListener('resize',sync,{passive:true});
 divider.addEventListener('pointerdown',e=>{
  if(!active()||!e.isPrimary||e.button!==0)return;
  e.preventDefault();divider.focus({preventScroll:true});
  drag={id:e.pointerId,y:e.clientY,height:measure(),before:manual};
  divider.setPointerCapture(e.pointerId);
 });
 divider.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId&&active())resize(drag.height+drag.y-e.clientY)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])divider.addEventListener(type,e=>{
  if(drag?.id!==e.pointerId)return;
  const state=drag;drag=null;
  if(type==='pointerup')return;
  if(state.before===null){manual=null;app.style.removeProperty('--claude-timeline-height');syncRange()}
  else resize(state.before);
 });
 divider.addEventListener('keydown',e=>{
  if(!active()||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const [min,max]=range();
  resize(e.key==='Home'?min:e.key==='End'?max:measure()+(e.key==='ArrowUp'?16:-16));
 });
 sync();
}
