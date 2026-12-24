import './export-controls.css';
import {exportReceipt} from './export-outcome.mjs';

export function installExportControls(run){
  const mp4=document.getElementById('export'),cancel=document.getElementById('cancel');
  const webm=document.createElement('button');
  webm.id='exportWebM';
  webm.textContent='导出 WebM';
  webm.title='兼容格式：VP9 或 VP8 视频，独立音轨使用 Opus';
  document.getElementById('quality').after(webm);
  const dialog=document.createElement('dialog');
  dialog.id='exportFallback';
  dialog.setAttribute('aria-labelledby','exportFallbackTitle');
  dialog.innerHTML=`
    <strong id="exportFallbackTitle">改为导出 WebM？</strong>
    <p id="exportReason"></p>
    <p id="exportChoice"></p>
    <p>WebM 不是 MP4，部分设备和剪辑软件无法打开。启用原声的视频片段将参与浏览器混音。</p>
    <div><button id="declineWebM" autofocus>取消</button>
      <button class="primary" id="acceptWebM">改用 WebM 导出</button></div>`;
  document.body.append(dialog);
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  document.getElementById('declineWebM').onclick=()=>dialog.close();
  document.getElementById('acceptWebM').onclick=()=>{dialog.close();run('webm')};
  mp4.onclick=()=>run('mp4');
  webm.onclick=()=>run('webm');
  let outcome=Object.freeze({stage:'idle'});
  function notify(next){
    outcome=Object.freeze(next);
    document.dispatchEvent(new CustomEvent('alan:export-outcome',{detail:outcome}));
  }
  return {
    get outcome(){return outcome},
    busy(active){mp4.disabled=webm.disabled=active;cancel.hidden=!active;if(active)notify({stage:'encoding'})},
    result(profile,blobBytes,saved=false){const receipt=exportReceipt(profile,blobBytes);notify(saved?{...receipt,saved:true}:receipt)},
    fail(error,cancelled,saving=false){notify(cancelled?{stage:'cancelled',...(saving?{saving:true}:{})}:{stage:'failed',message:String(error?.message??'导出失败').slice(0,220)})},
    offer(error){
      const {video,audio}=error.alternative;
      document.getElementById('exportReason').textContent=error.message+'。本次未生成文件。';
      document.getElementById('exportChoice').textContent='此浏览器支持 '+video.toUpperCase()+
        (audio?' + Opus，可保留已启用的独立音轨。':' 视频。本次没有启用独立音轨。');
      dialog.showModal();
    }
  };
}
