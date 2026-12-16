import {createWorkerClient,createSampleClient,validateFile} from './worker-client.mjs';
const $=id=>document.getElementById(id),client=createWorkerClient();
let cap,file,localUrl,downloadUrl,job,viewer,isBusy=false,formCheck=0,pollAbort,capAbort,gen=0;
const viewInput=$('view-photo'),viewYaw=$('view-yaw'),viewPanel=$('view-panel');
const submit=$('generate'), input=$('photo'), quality=$('quality'), consent=$('consent'),retain=$('retain-result');
const names=new Map([
 ['standard','快速预览 · 带纹理静态网格'],['source-preview','原图纹理 · 实验档'],['inference_failed','推理没有生成可用的 GLB。'],['missing_worker','此页面没有接上生成服务。'],
 ['image-too-large','图片超过允许的尺寸或文件大小。'],['image_too_large','图片超过允许的尺寸或文件大小。'],
 ['unsupported-image','请选择有效的 JPG、PNG 或 WebP 图片。'],['alpha-required','当前服务器只接收带透明通道的人物图。'],
 ['alpha_required','当前服务器只接收带透明通道的人物图。'],['bad-response','服务器未返回可验证的结果。'],
 ['reference_projection_failed','原图无法可靠对齐。这次没有用其他网格替代；可试快速预览。'],
 ['invalid_view_pair','请确认第二张参考和角度，两张图不能相同。'],
 ['duplicate_view','两张参考图相同，请另选侧面或背面。'],
 ['job-source-mismatch','服务器回执没有匹配本次图片。已停止等待，不会自动重发。'],
 ['invalid-artifact','服务器没提供可验证的带纹理 GLB。'],['unsupported-artifact','GLB 不是受支持的独立带纹理网格。'],
 ['artifact-hash-mismatch','GLB 的完整性校验失败，没有提供下载。'],['artifact-size-mismatch','GLB 文件不完整。'],['artifact-geometry-mismatch','三角面数量与服务器结果不一致。'],
 ['consent-required','需要你同意发送当前这张图。'],['poll-timeout','等待时间较长，任务可能还在服务器运行。'],
 ['invalid_image','服务器无法解码这张图。请换用清晰的 PNG、JPG 或 WebP。'],
 ['job_not_found','任务不存在或已到期。'],['queue_full','服务器正忙。请稍后手动重试。'],
 ['retention-unavailable','该服务未开放重启后保留模型。'],['retention-mismatch','服务器没有确认所选保留设置，不会自动重传。'],
 ['worker_unavailable','目前无可用生成服务。']
]);
const report=(message,error=false)=>{const e=$('workflow-status');e.textContent=message;e.dataset.error=String(error);};
const tier=(id,text,ready=false)=>{const el=$('tier-'+id);el.textContent=text;el.dataset.ready=String(ready)};
const isActive=()=>job&&['queued','running'].includes(job.status);
const setBusy=value=>{isBusy=value;renderForm()};
const errorText=(err,fallback)=>{
 if(err?.status===401||err?.status===403)return '当前账号未获服务权限，请从已登录的私有工作台进入。';
 if(err?.status===429)return '服务器正忙，请稍后手动重试。';
 if(err?.status===413)return '图片超过服务器允许的大小。';
 if(err?.status===415)return '服务器不支持这张图片的格式。';
 return names.get(err?.code)??fallback;
};
function qualityHint(){
 $('quality-description').textContent=quality.value==='source-preview'
    ?'仅向可见表面烘焙原图纹理，背面仍是估计。不是脸部重建，也没有骨骼或表情。'
    :cap?.qualities.includes('source-preview')
       ?'默认保留神经原生网格。可另选原图纹理实验档，动画人物尚未开放。'
       :'当前只开放已验证的静态网格。动画人物及高保真档未通过验收。';
}
function renderForm(){
 const locked=isBusy||isActive();
 const supportsPair=quality.value==='source-preview'&&!!cap?.pairedViews?.length;
 viewPanel.hidden=!supportsPair;viewInput.disabled=locked||!supportsPair;viewYaw.disabled=locked||!supportsPair;
 const canRetain=cap?.completedJobRetention==='persist-completed-v1';
 $('retain-option').hidden=!canRetain;retain.disabled=locked||!canRetain||!file;
 $('restore-panel').hidden=!canRetain;$('restore-job').disabled=locked||!canRetain||!!job||!!file;
 const usingPair=supportsPair&&Boolean(viewInput.files?.[0]);
 const validPair=!usingPair||cap.pairedViews.includes(Number(viewYaw.value));
 $('consent-label').textContent=usingPair?'同意将两张图发送到当前私有服务器':'同意将这张图发送到当前私有服务器生成模型';
 submit.disabled=locked||!cap?.available||!file||!consent.checked||!quality.value||!validPair;
 input.disabled=locked||!cap?.available;
 quality.disabled=locked||!cap?.available;
 consent.disabled=locked||!cap?.available||!file;
 $('refresh').disabled=isBusy;
 $('erase').hidden=!job;$('erase').disabled=!job||!isActive()&&isBusy;
 $('job-tools').hidden=!job;
 $('erase').textContent=isActive()?'取消并删除':'删除服务器结果';
}
function clearResult(){
 viewer?.dispose();viewer=undefined;
 if(downloadUrl)URL.revokeObjectURL(downloadUrl);
 downloadUrl=undefined;
 $('download').removeAttribute('href');
 $('job-receipt').hidden=true;$('job-receipt').textContent='';
 $('result').hidden=true;$('mesh').hidden=true;$('reset-view').hidden=true;$('placeholder').hidden=false;
}
function showPhoto(blob){
 if(localUrl)URL.revokeObjectURL(localUrl);
 localUrl=blob?URL.createObjectURL(blob):undefined;
 const img=$('photo-view');
 if(localUrl)img.src=localUrl;else img.removeAttribute('src');
 $('photo-frame').hidden=!localUrl;
}
async function checkService(){
 capAbort?.abort();capAbort=new AbortController();
 const check=capAbort;
 $('worker-state').dataset.state='';
 $('worker-text').textContent='正在检查生成服务';
 $('unavailable').hidden=true;
 tier('cpu','等待检查');tier('high','未开放');tier('ultra','未开放');
 cap=undefined;retain.checked=false;renderForm();
 try {
  const value=await client.capabilities({signal:check.signal});
  if(capAbort!==check)return;
  if(value.available)cap=value;
  else throw Error('unconfigured');
  $('worker-state').dataset.state='ready';
  if(!downloadUrl){
   $('placeholder').querySelector('p').textContent='等待生成结果';
   $('placeholder').querySelector('small').textContent='收到并校验服务器模型后才会显示。';
  }
  $('worker-text').textContent='V4.1 私有 CPU 服务可用';tier('cpu','TripoSR · 可生成静态 GLB',true);tier('high','GPU 生成未开放');tier('ultra','未通过质量验收');
  $('format').textContent=(cap.requiresAlpha?'支持透明 PNG 或 WebP':'JPG、PNG 或 WebP')+' · 最多 '+Math.floor(cap.maxBytes/1048576)+' MiB / '+Math.round(cap.maxPixels/10000)+' 万像素；单人正面、干净背景更适合。';
  $('retention').textContent='确认后发送这张图。处理结束后移除图片，服务器模型最多保留 '+Math.ceil(cap.retentionSeconds/60)+' 分钟，可手动删除。请只使用你有权处理的图。';
  quality.replaceChildren(...cap.qualities.map(q=>new Option(names.get(q)??q,q)));
  input.accept=cap.accept.join(',');viewInput.accept=input.accept;
  const angles={'-180':'背面 (180°)','-90':'图像从正面向左转 90°','90':'图像从正面向右转 90°'};
  viewYaw.replaceChildren(new Option('选择角度',''),...cap.pairedViews.map(y=>new Option(angles[y],String(y))));
  qualityHint();
 }catch(err){
  if(check.signal.aborted||capAbort!==check)return;
  $('worker-state').dataset.state='failed';
  $('worker-text').textContent=err?.status===401||err?.status===403?'未取得生成服务权限':'生成服务不可用';
  $('unavailable').hidden=false;
  if(!downloadUrl){
   $('placeholder').querySelector('p').textContent='生成暂不可用';
   $('placeholder').querySelector('small').textContent='连接私有 Worker 后才能上传图片并显示模型。';
  }
  quality.replaceChildren(new Option('暂无可用选项',''));
  tier('cpu','未连接私有 Worker');tier('high','未验证可用 GPU');tier('ultra','未通过质量验收');
  $('format').textContent='未接到 V4.1 Worker，不接收图片。';
 }finally{if(capAbort===check)renderForm()}
}
input.addEventListener('change',async()=>{
 const id=++formCheck, next=input.files?.[0];
 file=undefined;retain.checked=false;consent.checked=false;viewInput.value='';viewYaw.value='';showPhoto();
 // Preview belongs to its submitted image. Never compare a newly selected
 // input against the previous job's result as if it were a fresh one.
 clearResult();$('resume').hidden=true;
 $('placeholder').querySelector('p').textContent='等待生成结果';
 $('placeholder').querySelector('small').textContent='收到服务器网格并校验成功后才会显示。';
 if(!next||!cap?.available){renderForm();return}
 renderForm();
 try {
  const info=await validateFile(next,cap);
  if(id!==formCheck)return;
  file=next;showPhoto(next);report('已选图，尚未发送。'+info.width+' × '+info.height+' 像素。');
 }catch(err){
  if(id!==formCheck)return;
  report(errorText(err,'图片无法读取，请换一张。'),true);
 }finally{if(id===formCheck)renderForm()}
});
$('photo-view').addEventListener('error',()=>{$('photo-frame').hidden=true;});
quality.addEventListener('change',()=>{consent.checked=false;qualityHint();renderForm()});
for(const e of [viewInput,viewYaw])e.addEventListener('change',()=>{consent.checked=false;clearResult();renderForm()});
consent.addEventListener('change',renderForm);
$('refresh').addEventListener('click',checkService);

function onStatus(v){
 job=v;
 const stage={
  queued:'已接收，正在排队。',
  loading:'服务器正在加载推理模型。',
  preprocessing:'服务器正在读取图像。',
  segmentation:'服务器正在分离主体。',
  meshing:'服务器正在提取三维网格。',
  export:'服务器正在写入带纹理的 GLB。',
  inference:'服务器正在重建网格。',
  mesh:'服务器正在提取网格。',
  extracting:'服务器正在提取网格。',
  texture:'服务器正在烘焙纹理。',
  reference_texture:'服务器正在对齐原图并投影可见纹理。',
  validating:'服务器正在校验网格。',
  succeeded:'推理完成，正在校验 GLB。',
  failed:'服务器未生成可用文件。'
 };
 report(stage[v.status]??stage[v.stage]??'服务器正在处理。',v.status==='failed');
 renderForm();
}
async function fetchResult(v,epoch,signal){
 const result=await client.artifact(v,{signal});
 if(signal.aborted||epoch!==gen)return;
 clearResult();
 downloadUrl=URL.createObjectURL(result.blob);
 $('download').href=downloadUrl;
 $('metadata').textContent=v.artifact.triangles.toLocaleString('zh-CN')+' 三角面 · '+(result.blob.size<1048576?Math.ceil(result.blob.size/1024)+' KiB':(result.blob.size/1048576).toFixed(1)+' MiB')+' · 内嵌 UV 纹理 · 校验通过';
 const receipt=$('job-receipt');
 receipt.hidden=!v.retention;receipt.textContent=v.retention?'可记录任务编号，在到期前找回：'+v.id:'';
 $('result').hidden=false;
 report(v.viewYaw!==null?'已生成双视图纹理实验；第二张图不改变底层几何。':v.quality==='source-preview'?'原图纹理实验结果已生成。模型未绑骨，背面仍是估计。':'已生成带纹理的原始网格。未做绑定，可以旋转预览或下载。');
 try {
  // Vendor code is built into a local preview bundle; no runtime CDN.
  const {makeMeshPreview}=await import('./preview-webgl.mjs');
  if(signal.aborted||epoch!==gen)return;
  const candidate=await makeMeshPreview($('mesh'),result.blob,{signal});
  if(signal.aborted||epoch!==gen){candidate.dispose();return;}
  viewer=candidate;$('placeholder').hidden=true;$('mesh').hidden=false;$('reset-view').hidden=false;candidate.resize();
 }catch{
  if(!signal.aborted&&epoch===gen){
   report('网格校验通过。当前浏览器没能显示 3D 预览，仍可下载 GLB。');
   $('placeholder').querySelector('p').textContent='无法显示 3D 预览';
   $('placeholder').querySelector('small').textContent='可下载经校验的 GLB，在其他查看器中打开。';
  }
 }
}
async function track(epoch,initial){
 pollAbort?.abort();pollAbort=new AbortController();
 const signal=pollAbort.signal;
 $('resume').hidden=true;
 setBusy(true);
 try {
  let v=initial;
  if(!v||!['succeeded','failed'].includes(v.status))
   v=await client.wait((v??job).id,{signal,intervalMs:2000,onStatus:q=>{if(gen===epoch)onStatus(q)}});
  if(signal.aborted||epoch!==gen)return;
  job=v;
  if(v.status==='failed'){report(names.get(v.error)??'任务未完成，没有生成文件。可换图后手动重试。',true);return}
  await fetchResult(v,epoch,signal);
 }catch(err){
  if(signal.aborted||epoch!==gen)return;
  const expired=err?.status===404||err?.status===410;
  report(expired?'任务已删除或到期；请重新选择和确认。':
   errorText(err,'暂时无法读取任务。可以继续检查，系统不会自动重复发送图片。'),true);
  if(expired)job=undefined;
  $('resume').hidden=!job;
 }finally{if(epoch===gen)setBusy(false)}
}
submit.addEventListener('click',async()=>{
 if(submit.disabled)return;
 const paired=!viewPanel.hidden&&viewInput.files?.[0]
    ?{file:viewInput.files[0],yaw:Number(viewYaw.value)}:null;
 const shouldRetain=retain.checked&&!retain.disabled;
 const epoch=++gen,toSend=file,c=cap,q=quality.value,wanted=paired&&consent.checked?'pair':consent.checked,oldJob=job;
 consent.checked=false;retain.checked=false;setBusy(true);
 try{
  if(oldJob){
   await client.erase(oldJob.id);
   if(epoch!==gen)return;
   job=undefined;
  }
  clearResult();
  $('placeholder').querySelector('p').textContent='等待生成结果';
  $('placeholder').querySelector('small').textContent='收到服务器网格并校验成功后才会显示。';
  report(paired?'正在发送两张参考图给私有生成服务器。':'正在发送这张图给私有生成服务器。');
  const queued=await client.submit(toSend,c,{quality:q,consent:wanted,view:paired,retain:shouldRetain});
  if(epoch!==gen)return;
  onStatus(queued);
  await track(epoch,queued);
 }catch(err){
  if(epoch!==gen)return;
  report(errorText(err,'服务端没有确认收到请求。任务可能已开始；不会自动重发。'),true);
 }finally{if(epoch===gen)setBusy(false)}
});
$('restore-job').addEventListener('click',async()=>{
 if($('restore-job').disabled)return;
 const input=$('restore-id'),id=input.value.trim().toLowerCase();
 if(!/^[a-f0-9]{32}$/.test(id)){report('请输入完整的 32 位任务编号。',true);return}
 const epoch=++gen;
 setBusy(true);
 try{
  const recovered=await client.getJob(id);
  if(epoch!==gen)return;
  if(recovered.status!=='succeeded'||!recovered.retention){report('不是可找回的已完成任务。原图不会重传。',true);return}
  input.value='';job=recovered;
  await track(epoch,job);
 }catch(err){if(epoch===gen)report(errorText(err,'无法找回模型，请确认服务和任务编号。'),true)}
 finally{if(epoch===gen)setBusy(false)}
});
$('resume').addEventListener('click',()=>{if(job)track(++gen,job);});
$('erase').addEventListener('click',async()=>{
 if(!job)return;
 const old=job,epoch=++gen;pollAbort?.abort();
 $('resume').hidden=true;setBusy(true);$('erase').disabled=true;
 try{
  await client.erase(old.id);
  if(epoch!==gen)return;
  job=undefined;clearResult();file=undefined;++formCheck;input.value='';viewInput.value='';viewYaw.value='';consent.checked=false;showPhoto();
  $('placeholder').querySelector('p').textContent='等待生成结果';
  $('placeholder').querySelector('small').textContent='收到服务器网格并校验成功后才会显示。';
  report('服务器任务已删除。已下载到本机的文件不会被删除。');
 }catch(err){
  if(epoch!==gen)return;
  report(errorText(err,'服务器未确认删除，可重试。'),true);
  $('resume').hidden=false;
 }finally{if(epoch===gen)setBusy(false)}
});
$('reset-view').addEventListener('click',()=>viewer?.reset());
const sample=createSampleClient(),sampleProbe=new AbortController();
let sampleReceipt,sampleAbort,sampleBlobUrl,sampleViewer;
sample.check({signal:sampleProbe.signal}).then(value=>{
 if(value&&!sampleProbe.signal.aborted){sampleReceipt=value;$('sample-panel').hidden=false;}
}).catch(()=>{});
function clearSample(){
 sampleViewer?.dispose();sampleViewer=undefined;
 if(sampleBlobUrl)URL.revokeObjectURL(sampleBlobUrl);
 sampleBlobUrl=undefined;$('sample-download').removeAttribute('href');
 $('sample-download').hidden=$('sample-stage').hidden=$('sample-reset').hidden=true;
}
$('sample-load').addEventListener('click',async()=>{
 if(!sampleReceipt||$('sample-load').disabled)return;
 clearSample();sampleAbort?.abort();sampleAbort=new AbortController();
 const signal=sampleAbort.signal, status=$('sample-status');
 $('sample-load').disabled=true;status.textContent='正在加载并校验样例。';
 try{
  const blob=await sample.read(sampleReceipt,{signal});
  if(signal.aborted)return;
  sampleBlobUrl=URL.createObjectURL(blob);
  $('sample-download').href=sampleBlobUrl;$('sample-download').hidden=false;
  const text='样例已校验 · '+sampleReceipt.triangles.toLocaleString('zh-CN')+' 三角面。';
  status.textContent=text;
  try{
   const {makeMeshPreview}=await import('./preview-webgl.mjs');signal.throwIfAborted();
   const viewer=await makeMeshPreview($('sample-mesh'),blob,{signal});
   if(signal.aborted){viewer.dispose();return;}
   sampleViewer=viewer;$('sample-stage').hidden=$('sample-reset').hidden=false;
   viewer.resize();
  }catch{if(!signal.aborted)status.textContent=text+' 当前浏览器未能显示模型，可下载样例。';}
 }catch{if(!signal.aborted)status.textContent='样例不存在或校验不通过，没有提供下载。';}
 finally{if(!signal.aborted)$('sample-load').disabled=false;}
});
$('sample-reset').addEventListener('click',()=>sampleViewer?.reset());
window.addEventListener('pagehide',e=>{
 if(e.persisted)return;
 capAbort?.abort();pollAbort?.abort();clearResult();showPhoto();
 sampleProbe.abort();sampleAbort?.abort();clearSample();
});
checkService();
