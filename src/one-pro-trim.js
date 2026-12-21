const node=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};

export function installOneProTrim(command){
 const panel=node('section');panel.className='one-pro-trim';panel.setAttribute('aria-label','精确裁剪');
 const group=node('div'),note=node('small'),status=node('output');status.setAttribute('role','status');
 const edgeIn=node('button','裁去前段'),edgeOut=node('button','裁去后段');
 edgeIn.type=edgeOut.type='button';
 let snapshot=null,key=null;
 function refresh(){
  const next=command.read();
  const stateKey=JSON.stringify(next);
  if(stateKey===key)return;
  key=stateKey;snapshot=next;
  panel.hidden=!next;
  if(!next)return;
  note.textContent=next.reason||('裁切点：'+next.at.toFixed(3)+' 秒 · 对齐当前帧');
  edgeIn.disabled=!next.canIn;edgeOut.disabled=!next.canOut;
  edgeIn.title=next.inReason||'以播放头作为片段新起点。';
  edgeOut.title=next.outReason||'以播放头作为片段新终点。';
 }
 const apply=edge=>{
  if(!snapshot)return;
  try{command.apply({edge,...snapshot});status.textContent='已裁剪当前片段，可撤销。';}
  catch(e){status.textContent=e.message;}
  refresh();
 };
 edgeIn.onclick=()=>apply('in');edgeOut.onclick=()=>apply('out');
 group.append(edgeIn,edgeOut);
 panel.append(node('strong','精确裁剪到播放头'),note,group,status);
 panel.hidden=true;
 return {panel,refresh};
}
