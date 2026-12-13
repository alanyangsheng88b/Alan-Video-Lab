import {mountMotionLibraryUI} from './motion-library-ui.js';
import {createMotionPreview} from './motion-library-preview.js';
import {MOTION_SCENES} from './motion-library-scenes.mjs';
import {motionLibraryActions} from './motion-library-take.mjs';
import {createMotionLibraryCommands,motionPoses,motionProjectParts,motionStart} from './motion-library-commands.mjs';
import {importTexture} from './texture-pro.js';

const initial={scene:'lab',motion:'explain',duration:4,speed:1,loop:true,startPose:'idle',endPose:'hold',color:'#122641'};
const $=key=>document.getElementById(key);
export function installMotionLibraryWorkspace({host,openGuard,pause,read,insert,showInsertion,notice,shortcuts,modelName}){
 let ui,preview,image,seq=[],epoch=0,visibleIds=null,animationRequest=0,pickerTurn=0,lastMotion=initial.motion,auditionCandidate=false;
 const commands=createMotionLibraryCommands({
  read:()=>{const s=read();return {...s,epoch:[s.epoch,epoch]}},
  commit:insert,shift:op=>$(op).click(),makeParts:s=>motionProjectParts(s,image)
 });
 const choose=document.createElement('input');choose.type='file';choose.className='motion-photo-picker';choose.accept='image/png,image/jpeg,image/webp';choose.hidden=true;
 choose.onchange=async()=>{
  const f=choose.files?.[0];choose.value='';if(!f)return;
  const turn=++pickerTurn;
  try{
   const pixels=await importTexture(f,512);
   if(turn!==pickerTurn||!ui?.el.open)return;
   image=pixels;epoch++;ui.setBackgroundImage?.(f.name);requestFrame();
  }catch(e){if(turn===pickerTurn)ui?.status(e.message)}
 };
 const snapshot=()=>({...ui.getState(),sequence:[...seq]});
 function open(){
  if(!openGuard())return notice('请先结束录制、生成或导出');
  pause();
  ui??=mountMotionLibraryUI({host,scenes:MOTION_SCENES.map(s=>({...s,group:s.category})),motions:motionLibraryActions,poses:motionPoses,initial,onAction:action});
  if(!choose.isConnected)ui.el.append(choose);
  ui.setModel?.(modelName());
  ui.open();
  ui.status('预览不会改变工程。完成后点「添加到时间轴」。');
  if(!preview){
   preview=createMotionPreview({
    canvas:ui.canvas,mobile:matchMedia('(max-width: 760px)').matches,
    onFrame:values=>ui.setPlayback(values),onError:e=>ui.status('3D 预览暂不可用：'+(e?.message??String(e)))
   });
   setCards();
  }
  requestFrame(false);
 }
 function setCards(){
  if(!preview)return;
  const ids=visibleIds?new Set(visibleIds):null;
  preview.setCards([...ui.motionCanvases].filter(([id])=>!ids||ids.has(id)).map(([id,canvas])=>({id,canvas})));
 }
 function requestFrame(play=preview?.playing??false){
  try{
   const st=read(),seconds=ui.getState().duration;
   const frame=motionStart(st.clips,st.frame,st.fps,seconds);
   const mm=String(Math.floor(frame/st.fps/60)).padStart(2,'0');
   const ss=(frame/st.fps%60).toFixed(2).padStart(5,'0');
   ui.setDestination?.('将添加到 '+mm+':'+ss+(frame!==st.frame?' 的空档':''));
  }catch{
   ui.setDestination?.('请检查时长和播放位置');
  }
  cancelAnimationFrame(animationRequest);
  animationRequest=requestAnimationFrame(()=>{
   if(!ui?.el.open||!preview)return;
   try{
    const a=snapshot();if(auditionCandidate)a.sequence=[];
    const {preview:ir}=motionProjectParts(a,image);
    preview.setClip(ir,{autoplay:play,loop:a.loop});
   }catch(e){ui.status(e.message)}
  });
 }
 function close(){
  ++pickerTurn;
  cancelAnimationFrame(animationRequest);
  preview?.dispose();preview=null;
  ui?.close();
 }
 function action(name,data){
  if(!ui)return;
  try{
   switch(name){
    case 'change':{const now=ui.getState().motion;const changed=now!==lastMotion;if(changed)auditionCandidate=true;lastMotion=now;requestFrame(changed||preview?.playing);break}
    case 'play':if(preview?.playing)preview.pause();else preview?.play();break;
    case 'seek':preview?.seek(data.time);break;
    case 'orbit':preview?.orbitBy(data);break;
    case 'zoom':preview?.zoomBy(data.delta>0?.86:1.16);break;
    case 'resetView':preview?.resetView();break;
    case 'close':close();break;
    case 'visibleMotions':visibleIds=data.ids;setCards();break;
    case 'backgroundImage':choose.click();break;
    case 'clearBackgroundImage':++pickerTurn;image=undefined;epoch++;ui.setBackgroundImage?.('');requestFrame();break;
    case 'combine':{
     if(seq.length>=5)throw Error('最多组合五个动作，可先清空组合');
     seq=[...seq,ui.getState().motion];auditionCandidate=false;
     if(ui.getState().duration<seq.length)ui.setState({duration:seq.length});
     ui.setQueue?.(seq);
     ui.status('已将「'+motionLibraryActions.find(x=>x.id===seq.at(-1)).label+'」加入组合；选下个动作后继续添加。');
     requestFrame(true);break;
    }
    case 'playSequence':auditionCandidate=false;requestFrame(true);break;
    case 'clearSequence':seq=[];auditionCandidate=false;ui.setQueue?.(seq);requestFrame();break;
    case 'insert':{
     const plan=commands.plan({revision:commands.describe().revision,op:'insert',settings:snapshot()});
     const r=commands.apply(plan.token);close();showInsertion?.(r);
     notice((plan.moved?'为保留原片段，已添加到 '+r.start.toFixed(2)+' 秒的空档':'已添加到时间轴')+' · 场景与角色两轨，一次撤销');
     break;
    }
    case 'undo':case 'redo':
     $(name).click();ui.status(name==='undo'?'已请求撤销，时间轴保持可编辑。':'已请求重做，时间轴保持可编辑。');break;
    default:{
     const run=shortcuts[name];
     if(run){close();run()}
    }
   }
  }catch(error){ui.status(error?.message??String(error))}
 }
 return {open,commands};
}
