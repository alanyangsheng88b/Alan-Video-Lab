import {parseCapabilityJSON,routeCompute,normalizeCapabilityReceipt,COMPUTE_MODES} from './compute-routing.mjs';

const titles={browser:'无 AI · 浏览器',local:'Local · 本机优先',cloud:'Cloud · 按需连接'};
const tasks={browser:'browser-render',local:'motion-render',cloud:'scene-render'};
export function installRuntimePanel({openExport}){
 const dialog=document.createElement('dialog');dialog.id='oneRuntimeDialog';
 dialog.setAttribute('aria-labelledby','oneRuntimeTitle');dialog.className='one-runtime';
 dialog.innerHTML='<h2 id="oneRuntimeTitle">运行方式与算力</h2><label>首选执行环境 <select id="oneComputeMode"></select></label><p id="oneRuntimeStatus" role="status"></p><p>无 AI 时仍可手动编辑。电脑检测回执不代表浏览器已经连接到 Worker，也不授权上传素材或启动收费任务。</p><label>读取 Worker 的能力回执 <input type="file" id="oneComputeReceipt" accept="application/json,.json"></label><output id="oneComputeReceiptStatus"></output><div class="one-runtime-actions"><button type="button" id="oneUseBrowserExport">打开浏览器导出</button><button type="button" id="oneCloseRuntime">关闭</button></div>';
 document.body.append(dialog);
 const find=id=>dialog.querySelector('#'+id);
 const mode=find('oneComputeMode'),result=find('oneRuntimeStatus'),output=find('oneComputeReceiptStatus'),file=find('oneComputeReceipt');
 for(const id of COMPUTE_MODES)mode.append(new Option(titles[id],id));
 function getPreferred(){
  try{const saved=localStorage.getItem('alan-compute-preference-v2');return COMPUTE_MODES.includes(saved)?saved:'local'}catch{return 'local'}
 }
 let local=null,cloud=null;
 function paint(){
  const current=mode.value;
  const native=routeCompute({mode:current,task:tasks[current],local,cloud}); // No automatic consent or fallback.
  const receipt=normalizeCapabilityReceipt(current==='local'?local:cloud);
  const currentText={
   browser:'浏览器手动编辑和导出；实际编码格式由当前设备决定，不需要 AI。',
   local:receipt?'本机最近检测：'+receipt.platform+'/'+receipt.arch+'。任务仍通过 Alan Local Worker 命令行触发。':'本机 Worker 未在此页验证。此页不会自动切云端，也不会上传素材。',
   cloud:'云端提交未启用。即使有检测回执，每个任务都须先确认权限与费用。'
  };
  result.textContent=currentText[current];result.dataset.routeStatus=native.status;
 }
 mode.value=getPreferred();mode.onchange=()=>{
  try{localStorage.setItem('alan-compute-preference-v2',mode.value)}catch{}
  paint();
 };
 file.onchange=async()=>{
  try{
   const item=file.files?.[0];if(!item)return;
   if(item.size>8192)throw Error('回执文件过大。');
   const parsed=parseCapabilityJSON(await item.text());if(!parsed)throw Error('没有有效的近期回执。请重新运行 Worker status。');
   if(parsed.provider==='local')local=parsed;else cloud=parsed;
   const counts=parsed.operations.filter(op=>op.available).length;
   output.textContent='已读取 '+parsed.provider+' '+new Date(parsed.capturedAt).toLocaleTimeString()+' 的检测回执；'+counts+' 项工具检查通过（仅诊断）。';
   paint();
  }catch(e){output.textContent=e.message}finally{file.value=''}
 };
 find('oneCloseRuntime').onclick=()=>dialog.close();
 find('oneUseBrowserExport').onclick=()=>{dialog.close();document.dispatchEvent(new Event('alan:editor'));openExport()};
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 return ()=>{mode.value=getPreferred();paint();if(!dialog.open)dialog.showModal()};
}
