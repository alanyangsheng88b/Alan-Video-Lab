// Gestures update only the temporary, validated mesh preview. At most one
// draw and one queued request are alive, even on high-frequency pointer input.
export function previewCamera({by,canMove,render,home}){
 const viewport=by('Viewport');
 let pos=home(),pointer=null,queued=0,busy=false,serial=0;
 const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
 async function flush(){
  queued=0;
  if(!canMove())return;
  const snapshot=serial;
  busy=true;
  try{await render()}finally{busy=false}
  if(snapshot!==serial)enqueue();
 }
 const enqueue=()=>{if(!busy&&!queued)queued=requestAnimationFrame(flush)};
 function move(yaw,pitch,zoom){
  if(!canMove())return;
  serial++;pos={yaw:clamp(yaw,-Math.PI,Math.PI),pitch:clamp(pitch,-1.3,1.3),zoom:clamp(zoom,.5,2)};
  enqueue();
 }
 const zoom=factor=>move(pos.yaw,pos.pitch,pos.zoom*factor);
 by('ResetView').onclick=()=>{const {yaw,pitch,zoom}=home();move(yaw,pitch,zoom)};
 by('In').onclick=()=>zoom(1.2);
 by('Out').onclick=()=>zoom(1/1.2);
 viewport.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!canMove())return;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,...pos};
  viewport.setPointerCapture(e.pointerId);
 };
 viewport.onpointermove=e=>{
  if(e.pointerId!==pointer?.id)return;
  move(pointer.yaw+(e.clientX-pointer.x)*.012,pointer.pitch+(e.clientY-pointer.y)*.012,pos.zoom);
 };
 viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=()=>{pointer=null};
 viewport.onkeydown=e=>{
  const moveKey={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowDown:[0,.15],ArrowUp:[0,-.15]}[e.key];
  if(!moveKey)return;
  e.preventDefault();move(pos.yaw+moveKey[0],pos.pitch+moveKey[1],pos.zoom);
 };
 return {read:()=>pos,reset:(camera=home())=>{
  pointer=null;cancelAnimationFrame(queued);queued=0;pos=camera;
 }};
}
