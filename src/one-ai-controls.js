import {localIntent,makeRequest,proposalFor,handoffBrief,parseReply,requestAssistant} from './one-ai-assistant.mjs';
import './one-ai-controls.css';

// Four inputs, one document, one review path. The gateway can propose only,
// never access the timeline or issue a privileged browser command.
export function installCreationModes({form,topic,settings,plan,review,notice,production,reviewPacket,noDraft,focusInDrawer}){
 const by=id=>document.getElementById(id);
 const mode=document.createElement('select');
 mode.id='oneCreationMode';mode.setAttribute('aria-label','创作方式');
 for(const [value,name] of [['manual','独立创作 · 本地分镜'],['rules','独立创作 · 本地指令'],
  ['handoff','AI 协作 · 复制交接'],['gateway','AI 协作 · 授权服务']])mode.append(new Option(name,value));
 const label=topic.closest('label');
 const hint=document.createElement('small');hint.id='oneAIHint';
 label.before(mode);label.after(hint);
 const box=document.createElement('section');box.id='oneAIExchange';box.hidden=true;
 box.innerHTML='<label>① 发给 Dot 或其他助手<textarea id="oneAIBrief" rows="3" readonly></textarea></label>'+
  '<button id="oneAICopy" type="button">复制交接单</button>'+
  '<label>② 粘贴助手返回的 JSON<textarea id="oneAIReply" autocomplete="off" spellcheck="false" rows="3" maxlength="8192"></textarea></label>'+
  '<button id="oneAICheck" type="button">预览这条修改</button>';
 review.before(box);
 const brief=box.querySelector('#oneAIBrief'),reply=box.querySelector('#oneAIReply');
 const suggestion=mode=>({manual:'预览分镜草稿',rules:'预览本地指令',handoff:'生成交接单',gateway:'仅发送指令并预览'})[mode];
 const placeholder=topic.placeholder;
 let current=null,network=null;
 function invalidate(){
  current=null;network?.abort();network=null;plan.disabled=false;
  box.hidden=true;brief.value=reply.value='';
 }
 function sync(){
  invalidate();
  const style=mode.value,manual=style==='manual';
  label.firstElementChild.textContent=manual?'视频主题':'一句话修改';
  topic.placeholder=manual?placeholder:'例如：添加 RC 动效';
  settings.hidden=!manual;hint.hidden=manual;
  hint.textContent=style==='gateway'?'仅向本站已配置的 AI 服务发送输入文字。请勿填写密钥或私密内容。未连接时转为本地规则。':
   style==='handoff'?'复制到自己的 AI 助手，再粘贴回复。不会自动上传素材或工程。':
   '非 AI，不联网。试试「加标题：电流」「Alan 挥手」「移到 2 秒」「移除空白」。';
  plan.lastElementChild.textContent=suggestion(style);
 }
 mode.onchange=()=>{sync();noDraft();notice.textContent=''};
 function manual(){
  if(mode.value==='manual')return;
  mode.value='manual';sync();
 }
 const context=()=>{
  const {time,selected}=window.alanEditor.describe();
  return {doc:production.describe(),time,selected};
 };
 function propose(command,source){
  const now=context();
  if(!current||now.doc.revision!==current.doc.revision||now.selected!==current.selected||Math.abs(now.time-current.time)>1e-6){
   invalidate();throw Error('当前工程、片段或时间已变化，请重新发起。');
  }
  // Collapse the tall exchange *before* scrolling to the review, otherwise
  // its removal leaves the accept button underneath the sticky drawer bar.
  const wasHidden=box.hidden;
  box.hidden=true;
  try{reviewPacket(proposalFor(command,current),source)}
  catch(err){box.hidden=wasHidden;throw err}
 }
 async function run(){
  noDraft();invalidate();
  const req=makeRequest(topic.value.trim());
  notice.textContent='';
  current={...context(),req};
  if(mode.value==='handoff'){
   brief.value=handoffBrief(req);box.hidden=false;notice.textContent='仅生成交接单，尚未提交或写入工程。';
   focusInDrawer(by('oneAICopy'));return;
  }
  if(mode.value==='rules'){propose(localIntent(req.prompt),'本地规则 · 非 AI');return}
  if(mode.value!=='gateway')throw Error('请选择创作方式。');
  // Probe metadata first. A static SPA that returns its index with HTTP 200
  // must not receive the prompt as a fallback POST.
  const ctl=new AbortController();network=ctl;plan.disabled=true;
  const timeout=setTimeout(()=>ctl.abort(),35000);
  notice.textContent='检查本站服务…';
  let command;
  try{
   const r=await fetch('/api/alan/assistant',{headers:{Accept:'application/json'},mode:'same-origin',credentials:'same-origin',
    redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:ctl.signal});
   if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')||''))throw Error('未接入');
   const status=await r.json();
   if(status?.version!==1||status?.enabled!==true||network!==ctl)throw Error('服务不可用');
   notice.textContent='已请求建议，工程尚未修改…';
   command=await requestAssistant(req,{signal:ctl.signal});
  }catch{
   if(network!==ctl)return;
   mode.value='rules';sync();
   notice.textContent='未获得可用的 AI 建议。已切回本地指令，工程未改动；可重试或选择复制交接。';
   return;
  }finally{
   clearTimeout(timeout);
   if(network===ctl){network=null;plan.disabled=false}
  }
  if(current?.req===req)propose(command,'授权服务 · 待审');
 }
 by('oneAICopy').onclick=async()=>{
  const source=current;
  try{await navigator.clipboard.writeText(brief.value);if(source===current)notice.textContent='已复制，请自行发给助手。'}
  catch{if(source===current){brief.focus();brief.select();notice.textContent='已选中文字，请手动复制。'}}
 };
 by('oneAICheck').onclick=()=>{
  try{
   if(!current)throw Error('请重新生成交接单。');
   propose(parseReply(reply.value,current.req.requestId),'人工粘贴 · 来源未验证');
  }catch(e){notice.textContent=e.message}
 };
 // Editing the original request invalidates its reply, even across awaits.
 topic.addEventListener('input',invalidate);
 new MutationObserver(()=>{if(form.hidden&&network){invalidate();notice.textContent='已停止等待，未应用修改。'}})
  .observe(form,{attributes:true,attributeFilter:['hidden']});
 sync();
 return {mode,run,manual};
}
