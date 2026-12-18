// The host owns context, authorization, preview and commit. Model output is only data.
// No network path is reachable from the local planner, inspection, JSON import or replay.
import {CHANNELS, JOINTS, TARGETS, EXPRESSIONS, MOTIONS, POSES, createState} from '../alan-character-core/index.mjs';
import {LANES} from '../alan-character-timeline/index.mjs';
import {previewCommands,validateCommands} from '../alan-character-command/index.mjs';

const LIMIT=128*1024;
const responseKeys=['baseVersion','commands','summary','steps','previewTime'];
const allowedOps=new Set([
  'pose.rotate','pose.target','pose.grip','pose.preset','face.expression','face.controls','face.gaze',
  'motion.key','motion.clip','motion.configure','motion.seek','scene.add','scene.grasp','scene.release','scene.transform'
]);
const knownProps=['pcb','chip','probe'];
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const seconds=(n,end)=>Number.isFinite(n)&&n>=0&&n<=end;
const oneLine=(s,max)=>typeof s==='string'&&s.length<=max&&!/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s);
const versionOf=ctx=>ctx.version??0;
export function promptText(text) {
  if(typeof text!=='string'||!text.trim()||text.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))
    throw TypeError('请用 1–2000 字描述动作或输入结构化命令');
  return text.trim();
}

function checkSteps(steps,end) {
  if(!Array.isArray(steps)||steps.length>32||steps.some(s=>!isRecord(s)||
      Object.keys(s).some(k=>!['start','end','label'].includes(k))||
      !seconds(s.start,end)||!seconds(s.end,end)||s.start>s.end||!oneLine(s.label,96)))
    throw Error('阶段描述、标签或起止时间无效');
  return steps;
}

export function checkProposal(proposal,ctx,source) {
  if(!isRecord(proposal)||Object.keys(proposal).some(key=>!responseKeys.includes(key)))
    throw TypeError('导演建议仅允许 commands、baseVersion、summary、steps 和 previewTime');
  if(proposal.baseVersion!==undefined&&proposal.baseVersion!==versionOf(ctx))
    throw Error('工程已变化：请基于当前版本重新生成建议');
  const {commands,steps=[],summary='结构化角色建议'}=proposal;
  validateCommands(commands);
  if(!commands.length||commands.some(cmd=>!allowedOps.has(cmd.op)))
    throw Error('导演仅可提议角色、关键帧和场景调整；不可清空工程、执行脚本或发布资产');
  // Revalidate the original revision, actor, locks, time, channel and object scopes.
  // This builds a detached preview; the caller must still commit via the live engine.
  const {state}=previewCommands(ctx.state??createState(),commands,{
    source:'ai',locks:ctx.locks,scope:ctx.scope,scene:ctx.scene,version:versionOf(ctx)
  });
  const previewTime=proposal.previewTime??state.time;
  if(!seconds(previewTime,state.duration)||!oneLine(summary,160))
    throw Error('预览时间或建议说明无效');
  return {source,summary,commands,steps:checkSteps(steps,state.duration),warnings:[],previewTime,version:versionOf(ctx)};
}

function parse(jsonText,ctx,source) {
  if(typeof jsonText!=='string'||jsonText.length>LIMIT||new TextEncoder().encode(jsonText).length>LIMIT)
    throw RangeError('建议必须是 128 KiB 以内的纯 JSON 文本');
  let data;
  try {
    data=JSON.parse(jsonText,(k,v)=>{
      if(['__proto__','constructor','prototype'].includes(k)) throw TypeError('非法键');
      return v;
    });
  } catch {throw TypeError('无法读取 JSON 建议。请仅粘贴 JSON 对象或命令数组，不要附上代码块。')}
  if(source==='loopback-model'&&(!isRecord(data)||data.baseVersion!==versionOf(ctx)))
    throw Error('模型未返回当前工程版本，请重新生成');
  return checkProposal(Array.isArray(data)?{commands:data}:data,ctx,source);
}
export function parseProposal(jsonText,ctx={}){return parse(jsonText,ctx,'imported-json')}

const roles={
  bones:[...JOINTS,...TARGETS],channels:CHANNELS,tracks:LANES,objects:knownProps
};
function filtered(input){
  const out={};
  for(const [k,choices] of Object.entries(roles)) {
    if(Array.isArray(input?.[k]))out[k]=Array.from(new Set(input[k].filter(id=>choices.includes(id))));
  }
  if(Array.isArray(input?.range)&&input.range.length===2&&input.range.every(n=>seconds(n,30)))out.range=[...input.range];
  return out;
}
function safePoint(x){
  return Array.isArray(x)&&x.length===3&&x.every(n=>Number.isFinite(n)&&Math.abs(n)<=10)
    ?x.map(n=>Math.round(n*10000)/10000):undefined;
}

export function createModelInput(text,ctx={}) {
  const prompt=promptText(text),state=ctx.state??createState(),selection=ctx.selection??{};
  if(!Number.isSafeInteger(versionOf(ctx))||versionOf(ctx)<0||!seconds(state.duration,30)||!seconds(state.time,state.duration))
    throw TypeError('请重新读取当前角色和工程版本');
  const positions={};
  for(const name of knownProps){
    const o=ctx.scene?.objects?.[name];
    if(o)positions[name]={position:safePoint(o.position),space:o.space==='world'?'world':'actor'};
  }
  const input={
    prompt,baseVersion:versionOf(ctx),duration:state.duration,time:state.time,
    locks:filtered(ctx.locks),scope:filtered(ctx.scope),
    selection:{
      ...(roles.bones.includes(selection.bone)?{bone:selection.bone}:{}),
      ...(knownProps.includes(selection.object)?{object:selection.object}:{}),
      ...filtered(selection)
    },
    ...(POSES.some(p=>p.id===state.pose)?{pose:state.pose}:{}),
    ...(EXPRESSIONS.some(p=>p.id===state.expression)?{expression:state.expression}:{}),
    props:positions
  };
  const system=[
    '你是 Alan 3D 角色导演，只能输出纯 JSON 对象，不能输出脚本、URL、工具调用、Markdown 或解释。',
    '格式: {"baseVersion":整数,"summary":"中文短句","previewTime":秒,"commands":[命令]}。必须原样回送输入 baseVersion。',
    '所有操作仅供沙盒审阅，遵守 locks 禁止项及 scope 白名单与时间段。未授权时不要给出替代操作。',
    '绝对秒，单位米，角色 +Y 向上、+Z 向前；人物右手在负 X。旋转为 XYZ 局部弧度。表情权重 0–1。禁止清空或覆写整条轨道。',
    '建议最多 48 条，按时间顺序给 motion.key，保持目标及眉眼、躯干、手指的自然衔接。',
    '示例命令（只输出所需字段）: {"op":"motion.key","lane":"hands","time":1,"ease":"smooth","value":{"targets":{"RightHand":[-0.12,0.51,0.11]}}}。',
    'body 可用 value.bones:{Spine:[0.05,0,0]}；hands 仅手腕、手指及肘极点；gaze 有 gaze:[水平,垂直] 及 Head、Neck；face 有 expression、intensity、faceControls；speech 有 viseme、intensity、faceControls；wardrobe 有 wardrobe:{cap:true}。',
    '其它命令: motion.configure{duration:1..30,loop:boolean}, motion.clip{motion,start,duration}, pose.target{target,position}, pose.rotate{bone,rotation}, pose.grip{side:left/right,value}, face.expression{id,intensity}, face.controls{controls}, face.gaze{gaze}, scene.add{id,position,space:actor}, scene.grasp{id,side:left/right/both,time}, scene.release{id,time}。物体只有 pcb、chip、probe。',
    '可用骨骼 '+JOINTS.join(',')+'；目标 '+TARGETS.join(',')+'；表情 '+EXPRESSIONS.map(e=>e.id).join(',')+'；通道 '+CHANNELS.join(',')+'；动作 '+MOTIONS.map(e=>e.id).join(',')
  ].join('\n');
  return {messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}],response_format:{type:'json_object'}};
}

// Only literal loopback endpoints; no userinfo, redirects, cross-host fallback,
// site cookies, bearer tokens, query strings or custom proxy routes.
function loopbackURL(raw) {
  if(typeof raw!=='string'||!/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):[1-9][0-9]{0,4}\/v1\/chat\/completions$/.test(raw))
    throw TypeError('请使用本机 OpenAI 兼容地址，例如 http://127.0.0.1:11434/v1/chat/completions');
  const url=new URL(raw);
  if(!(Number(url.port)>=1024&&Number(url.port)<=65535))throw RangeError('本机服务端口应为 1024–65535');
  return url.href;
}
async function limitedBody(response){
  if(Number(response.headers.get('content-length'))>LIMIT||!response.body)throw Error('模型回复过大或为空');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let n=0,text='';
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      n+=value.byteLength;
      if(n>LIMIT){await reader.cancel();throw RangeError('模型回复超过 128 KiB')}
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally {reader.releaseLock()}
}
export async function requestProposal(text,ctx={},options={}) {
  const {endpoint,approved,model,signal}=options;
  if(approved!==true)throw Error('请先确认将指令和精简上下文发给本机模型');
  const url=loopbackURL(endpoint);
  if(typeof model!=='string'||!(/^[a-zA-Z0-9_-][a-zA-Z0-9_.:/-]{0,127}$/).test(model))
    throw TypeError('请输入本机模型名称');
  const input=createModelInput(text,ctx),requested=versionOf(ctx);
  const controller=new AbortController(),cancel=()=>controller.abort();
  if(signal?.aborted)throw Error('本次请求已取消');
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,45000);
  try{
    const response=await fetch(url,{
      method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
      mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
      signal:controller.signal,
      body:JSON.stringify({...input,model,temperature:0,stream:false,max_tokens:4096})
    });
    if(!response.ok)throw Error('本机模型未响应：HTTP '+response.status);
    const result=await limitedBody(response);
    if(controller.signal.aborted)throw Error('本次请求已取消');
    if(requested!==versionOf(ctx))throw Error('工程已变化，请重新生成');
    return parse(result?.choices?.[0]?.message?.content,ctx,'loopback-model');
  }catch(error){
    if(controller.signal.aborted)throw Error(signal?.aborted?'本次请求已取消':'本机模型等待超过 45 秒，可改用 JSON 导入');
    if(error?.message==='Failed to fetch'||error?.message==='fetch failed')throw Error('无法连接本机模型，请检查服务、浏览器权限与跨域设置，或改用 JSON 导入');
    throw error;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
