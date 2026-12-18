import {cueBlock,cueVoices,prepareCue,voiceStale,voiceRetained} from './production-cue.mjs';
import './production-cue.css';

// This is part of #properties, not another view. The timeline remains the
// only authority for the selected sentence, its duration and undo history.
export function mountCueVoice(host,c,{read,edit,commit,say}){
 const make=(tag,id,text='')=>{
  const n=document.createElement(tag);n.id=id;n.textContent=text;
  if(tag==='button')n.type='button';
  return n;
 };
 const input=host.querySelector('[data-param="text"]');
 const box=make('div','cueVoice'),status=make('span','cueStatus'),help=make('small','cueInfo');
 box.className='cue-voice';box.setAttribute('role','group');box.setAttribute('aria-label','本句旁白');
 status.setAttribute('role','status');help.setAttribute('aria-live','polite');
 const file=make('input','cueRecording');file.type='file';file.hidden=true;
 file.accept='audio/*,.wav,.m4a,.mp3';file.setAttribute('aria-label','导入本句录音');
 const choose=make('button','cueImport','导入本句录音'),stock=make('button','cueTemplate','模板配音');
 stock.title='用内置普通话替换本句，仅支持模板原文';
 const restore=make('button','cueRestore','恢复原文');
 const state=read(),reason=cueBlock(c,state),voiced=cueVoices(c,state.clips).length>0;
 const retained=voiceRetained(c,state),stale=voiceStale(c)&&!retained;box.dataset.stale=String(stale);
 status.textContent=retained?'已确认保留原旁白':stale?'旁白需更新'+(voiced?' · 原音已保留':''):voiced?'本句已有旁白':'本句还没有旁白';
 const helpText=reason||'仅'+(voiced?'替换':'添加')+'这 '+Number(c.duration.toFixed(2))+' 秒，支持撤销。';
 help.textContent=helpText;
 choose.disabled=stock.disabled=!!reason;restore.disabled=state.locked.has(4);
 box.append(status);if(stale||retained)box.append(restore);
 box.append(choose,file);
 if(document.querySelector('meta[name="alan-private-sample"]'))box.append(stock);
 else choose.classList.add('cue-wide');
 box.append(help);host.append(box);

 input.onchange=()=>{
  const now=read();
  if(now.selected===c&&!now.locked.has(4)&&c.text!==input.value)edit(input.value);
 };
 restore.onclick=()=>{if(read().selected===c&&!read().locked.has(4))edit(c.voiceBaseline)};
 choose.onclick=()=>file.click();
 file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)replace(f)};
 stock.onclick=()=>replace();
 // A blur-commit rebuilds the native inspector. On a direct tap, commit text
 // first, then hand the click to the newly bound control in this same gesture.
 for(const btn of [choose,stock,restore]){
  btn.onpointerdown=e=>{
   if(document.activeElement===input&&input.value!==c.text&&e.button===0)e.preventDefault();
  };
  btn.addEventListener('click',e=>{
   if(input.value===c.text||read().selected!==c)return;
   e.preventDefault();e.stopImmediatePropagation();input.onchange();
   const next=document.getElementById(btn.id);if(next&&next!==btn)next.click();
  },true);
 }
 async function replace(recording){
  const snapshot=read();
  choose.disabled=stock.disabled=true;
  help.textContent=recording?'正在读取本句录音…':'核对模板原文…';
  try{
   if(snapshot.selected!==c||snapshot.blocked)throw Error('请先暂停并选中本句字幕。');
   const draft=await prepareCue(c,snapshot,recording);
   const latest=read();
   if(latest.selected!==c||latest.revision!==snapshot.revision||latest.blocked||cueBlock(c,latest))
    throw Error('选择或工程已变更，原音未修改。');
   commit(draft);
   const info=draft.lipSync?(draft.alignment==='native'?' · 模板口型':' · 按音量估算口型'):'';
   const message='本句旁白已更新'+info+'，可撤销。';
   const live=document.getElementById('cueInfo');
   if(live)live.textContent=message;
   say(message);
  }catch(error){
   const detail=error.message.includes('不是模板原文')?'此句不是模板原文，请导入本句录音。':error.message;
   help.textContent=detail;say(detail);
  }finally{choose.disabled=stock.disabled=!!reason}
 }
}
