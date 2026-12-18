// First-party, same-origin bridge only. A viewer being available does not
// imply that a licensed inference worker is available. No template fallback.
const CAP='/api/gaussian/v1/capability',GENERATE='/api/gaussian/v1/generate';
const MiB=2**20,MAX_IMAGE=12*MiB,MAX_RESULT=96*MiB;
const ENGINES={triposplat:'TripoSplat','trellis-v1':'TRELLIS v1'};
const hex=/^[a-f0-9]{64}$/;
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const options={credentials:'same-origin',redirect:'error',cache:'no-store'};
const statuses=new Map([
 [401,'未登录或没有使用推理节点的权限。'],[403,'这个账号或网页来源不允许提交任务。'],
 [413,'图片超出当前节点的大小限制。'],[415,'只支持有效的 PNG 或 JPEG 图片。'],
 [422,'未能分离出可靠的主体。请换一张主体清晰、背景简洁的图片。'],
 [502,'模型运行失败或返回了无效高斯。没有生成替代资产。'],[429,'节点正在生成另一份资产，稍后再试。'],
 [503,'真实推理节点未就绪。没有生成任何替代资产。'],[504,'推理超时，未取得资产。'],
]);
const backendName={mac:'Mac 推理节点',cloud:'私有云端节点'};
function make(tag,text=''){const e=document.createElement(tag);e.textContent=text;return e;}
function button(text){const e=make('button',text);e.type='button';return e;}
function imageType(bytes){
 const b=new Uint8Array(bytes);
 if(b.length>24&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))return 'image/png';
 if(b.length>8&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 throw Error('请选择有效的 PNG 或 JPEG 图片。');
}
async function boundedBody(res,limit){
 const size=Number(res.headers.get('content-length'));
 if(!Number.isSafeInteger(size)||size<128||size>limit||!res.body)throw Error('节点未声明有效的高斯文件大小。');
 const body=new Uint8Array(size),reader=res.body.getReader();let offset=0,complete=false;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   if(offset+value.byteLength>size)throw Error('高斯文件大小与节点声明不符。');
   body.set(value,offset);offset+=value.byteLength;}
  if(offset!==size)throw Error('高斯文件接收不完整。');
  complete=true;return body;
 }finally{if(!complete)void reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function mountGaussianGenerationV53(input,{openGenerated}){
 const section=make('section');section.className='av-v53-generation';section.id='v53-gaussian-generation';
 const heading=make('h3','单图生成高斯 · 独立模式');heading.id='v53-generate-title';
 section.setAttribute('aria-labelledby',heading.id);
 const intro=make('p','使用真实神经模型生成静态 PLY。背面和遮挡部分是推断，不带骨骼或动画；不会调用 G4 或 TripoSR 作为替代。');
 const status=make('p','正在检查真实推理节点…');status.id='v53-generate-status';status.setAttribute('role','status');
 const privacy=make('p','只有点击生成才把所选图片发送给同源推理节点。不要上传未经授权的素材。');
 privacy.className='av-v53-generation-hint';
 const controls=make('div');controls.className='av-v53-generation-controls';
 const pickerLabel=make('label','参考图片（PNG/JPEG）');pickerLabel.htmlFor='v53-generate-file';
 const pick=make('input');pick.type='file';pick.id='v53-generate-file';pick.accept='image/png,image/jpeg';pick.disabled=true;
 pick.setAttribute('aria-describedby','v53-generate-status');
 const start=button('生成神经 3DGS（实验）');start.id='v53-generate-start';start.disabled=true;
 const abort=button('取消等待');abort.id='v53-generate-abort';abort.hidden=true;
 const retry=button('重新检查节点');retry.id='v53-generate-retry';
 controls.append(start,abort,retry);section.append(heading,intro,status,privacy,pickerLabel,pick,controls);
 input.querySelector('.av-drop').before(section);
 let capability=null,active=null,checkGeneration=0,checking=false,disposed=false;
 const say=t=>{status.textContent=t;};
 function availability(){pick.disabled=!capability||!!active||checking;start.disabled=pick.disabled||!pick.files?.length;retry.disabled=!!active||checking;abort.hidden=!active||active.sent===true;}
 async function refresh(){
  if(disposed||active||checking)return;
  const check=++checkGeneration;checking=true;capability=null;availability();say('正在检查真实推理节点…');
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),5000);
  try{
   if(!crypto.subtle)throw Error('没有可信运行环境。');
   const r=await fetch(CAP,{...options,signal:ctl.signal});
   if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('节点未连接。');
   const reader=r.body?.getReader();if(!reader)throw Error('无效的节点状态。');
   let raw='',total=0,complete=false;const decoder=new TextDecoder();
   try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>4096)throw Error('无效的节点状态。');raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();complete=true;}
   finally{if(!complete)void reader.cancel().catch(()=>{});reader.releaseLock();}
   const c=JSON.parse(raw);
   if(disposed||check!==checkGeneration)return;
   if(c.available!==true||!Object.hasOwn(ENGINES,c.engine)||!Object.hasOwn(backendName,c.backend)||!Number.isSafeInteger(c.limits?.bytes)||c.limits.bytes<1)throw Error('节点未就绪。');
   const seconds=c.limits.timeoutSeconds;
   capability={engine:c.engine,bytes:Math.min(MAX_IMAGE,c.limits.bytes),resultBytes:Number.isSafeInteger(c.limits.resultBytes)&&c.limits.resultBytes>=128?Math.min(MAX_RESULT,c.limits.resultBytes):MAX_RESULT,timeout:Math.min(1200,Math.max(60,Number.isFinite(seconds)?seconds+30:600))*1000};
   say(ENGINES[c.engine]+' 已连接 · '+backendName[c.backend]+'。人物画质因图片而异。'+(c.engine==='triposplat'?' Built with DINOv3.':''));
   privacy.textContent='点击生成后，仅把本张图片发送到'+backendName[c.backend]+'；预览高斯文件与 G4 模式不使用此节点。';
  }catch{if(check===checkGeneration&&!disposed)say('高保真 3DGS 不可用：这个页面还没有接通推理服务。已有 PLY 或 SPZ？可点「在工作台打开高斯资产」，或使用下方已有的人物生成方式。');}
  finally{clearTimeout(timer);if(check===checkGeneration){checking=false;availability();}}
 }
 pick.addEventListener('change',availability);
 retry.addEventListener('click',()=>void refresh());
 abort.addEventListener('click',()=>{if(active){active.ctl.abort();say('已取消网页等待。不显示未验证结果。');}});
 start.addEventListener('click',async()=>{
  const file=pick.files?.[0],spec=capability;if(!file||!spec||active||disposed)return;
  if(file.size>spec.bytes){say('图片不能超过 '+(spec.bytes/MiB).toFixed(1)+' MiB。');return;}
  const task={ctl:new AbortController(),timer:0};active=task;availability();section.setAttribute('aria-busy','true');
  task.timer=setTimeout(()=>task.ctl.abort(),spec.timeout);
  const guard=()=>{if(disposed||active!==task||task.ctl.signal.aborted)throw Error('已取消或等待超时。');};
  try{
   const bytes=await file.arrayBuffer(),type=imageType(bytes),inputSHA=await digest(bytes);guard();
   say('正在向 '+ENGINES[spec.engine]+' 提交参考图并等待模型计算…');
   const r=await fetch(GENERATE,{...options,method:'POST',body:bytes,headers:{'Content-Type':type},signal:task.ctl.signal});guard();
   if(!r.ok)throw Error(statuses.get(r.status)||'推理节点没有返回成功结果。');
   const assetSHA=r.headers.get('x-alan-asset-sha256'),axis=r.headers.get('x-alan-source-axis')||'y+';
   if(r.headers.get('x-alan-gaussian-engine')!==spec.engine||r.headers.get('x-alan-input-sha256')!==inputSHA||!hex.test(assetSHA||'')||!['y+','y-','z+','z-'].includes(axis)||r.headers.get('content-type')?.split(';')[0]!=='application/octet-stream')throw Error('无法核对本次图片与高斯产物的回执，未打开结果。');
   say('节点已返回资产，正在校验并打开原生视口…');
   const output=await boundedBody(r,spec.resultBytes);
   if(await digest(output)!==assetSHA||output[0]!==112||output[1]!==108||output[2]!==121||![10,13].includes(output[3]))throw Error('产物摘要或 PLY 格式无效。');
   guard();clearTimeout(task.timer);task.sent=true;availability();const good=await openGenerated(new File([output],spec.engine+'-'+inputSHA.slice(0,12)+'.ply',{type:'application/octet-stream'}),{axis,signal:task.ctl.signal});guard();
   if(!good)throw Error('未能确认新资产已在原生视口绘制；请查看视口提示。');
   say('本张图片的高斯资产已绘制。可在视口保存本机副本或导出 PLY。');
   pick.value='';
  }catch(e){
   if(!disposed)say(task.ctl.signal.aborted?'已取消或等待超时。未确认新资产。':(e?.message||'生成失败。'));
  }finally{clearTimeout(task.timer);if(active===task){active=null;section.removeAttribute('aria-busy');availability();}}
 });
 addEventListener('pagehide',e=>{if(!e.persisted){disposed=true;active?.ctl.abort();}});
 availability();void refresh();
}
