import {routeCompute,normalizeCapabilityReceipt,COMPUTE_MODES} from './compute-routing.mjs';
import {computeReceiptView,readComputeReceipt} from './compute-receipt-view.mjs';

const titles={browser:'无 AI · 浏览器',local:'Local · 本机优先',cloud:'Cloud · 按需连接'};
const tasks={browser:'browser-render',local:'motion-render',cloud:'scene-render'};
export function installRuntimePanel({openExport}){
 const dialog=document.createElement('dialog');dialog.id='oneRuntimeDialog';
 dialog.setAttribute('aria-labelledby','oneRuntimeTitle');dialog.className='one-runtime';
 dialog.innerHTML='<h2 id="oneRuntimeTitle">运行方式与算力</h2><label>首选执行环境 <select id="oneComputeMode"></select></label><p id="oneRuntimeStatus" role="status"></p><p>无 AI 时仍可手动编辑。电脑检测回执不代表浏览器已经连接到 Worker，也不授权上传素材或启动收费任务。</p><label>读取 Worker 的能力回执 <input type="file" id="oneComputeReceipt" accept="application/json,.json"></label><output id="oneComputeReceiptStatus"></output><section id="oneComputeDetails" hidden aria-labelledby="oneComputeDetailsTitle"><h3 id="oneComputeDetailsTitle">任务能力检测</h3><p>以下仅为导入回执的检测结果，不代表当前连接、任务执行或授权。</p><ul id="oneComputeTasks"></ul></section><div class="one-runtime-actions"><button type="button" id="oneUseBrowserExport">打开浏览器导出</button><button type="button" id="oneCloseRuntime">关闭</button></div>';
 document.body.append(dialog);
 const find=id=>/** @type {HTMLElement} */(dialog.querySelector('#'+id));
 const mode=/** @type {HTMLSelectElement} */(find('oneComputeMode')),result=find('oneRuntimeStatus'),output=find('oneComputeReceiptStatus'),file=/** @type {HTMLInputElement} */(find('oneComputeReceipt'));
 for(const id of COMPUTE_MODES)mode.append(new Option(titles[id],id));
 function getPreferred(){
  try{const saved=localStorage.getItem('alan-compute-preference-v2');return COMPUTE_MODES.includes(saved)?saved:'local'}catch{return 'local'}
 }
 let local=null,cloud=null,expiryTimer;
 const details=find('oneComputeDetails'),rows=find('oneComputeTasks');
 function paint(){
  clearTimeout(expiryTimer);
  const current=mode.value,now=Date.now(),raw=current==='local'?local:cloud;
  const native=routeCompute({mode:current,task:tasks[current],local,cloud,now}); // No automatic consent or fallback.
  const receipt=normalizeCapabilityReceipt(raw,{now});
  const currentText={
   browser:'浏览器手动编辑和导出；实际编码格式由当前设备决定，不需要 AI。',
   local:receipt?'本机最近检测：'+receipt.platform+'/'+receipt.arch+'。任务仍通过 Alan Local Worker 命令行触发。':'本机 Worker 未在此页验证。此页不会自动切云端，也不会上传素材。',
   cloud:'云端提交未启用。即使有检测回执，每个任务都须先确认权限与费用。'
  };
  result.textContent=currentText[current];result.dataset.routeStatus=native.status;
  details.hidden=current==='browser';
  rows.replaceChildren();
  if(!details.hidden){
   const view=computeReceiptView(raw,current,{now});
   for(const task of view.rows){
    const row=document.createElement('li');row.dataset.task=task.task;row.dataset.reason=task.reason;
    row.textContent=task.title+'：'+task.label;rows.append(row);
   }
   if(view.expiresAt!==null&&dialog.open)expiryTimer=setTimeout(paint,Math.max(0,view.expiresAt-now));
  }
 }
 mode.value=getPreferred();mode.onchange=()=>{
  try{localStorage.setItem('alan-compute-preference-v2',mode.value)}catch{}
  paint();
 };
 file.onchange=async()=>{
  try{
   const item=file.files?.[0];if(!item)return;
   if(item.size>8192)throw Error('回执文件过大。');
   const {receipt:parsed,status}=readComputeReceipt(await item.text());
   if(!parsed)throw Error(status==='expired'?'回执已过期（超过 5 分钟）。请重新运行 Worker capabilities。':'没有有效的近期回执。请重新运行 Worker capabilities。');
   if(parsed.provider==='local')local=parsed;else cloud=parsed;
   output.textContent='已导入 '+parsed.provider+' '+new Date(parsed.capturedAt).toLocaleTimeString()+' 的检测回执（仅诊断）'+(parsed.provider!==mode.value?'；切换执行环境查看任务明细。':'。');
   paint();
  }catch(e){output.textContent=e.message}finally{file.value=''}
 };
 find('oneCloseRuntime').onclick=()=>dialog.close();
 find('oneUseBrowserExport').onclick=()=>{dialog.close();document.dispatchEvent(new Event('alan:editor'));openExport()};
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 dialog.addEventListener('close',()=>clearTimeout(expiryTimer));
 return ()=>{mode.value=getPreferred();if(!dialog.open)dialog.showModal();paint()};
}
