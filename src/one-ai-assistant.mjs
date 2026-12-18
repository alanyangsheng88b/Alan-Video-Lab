// Untrusted model replies are *intents*, never project patches. Only the user
// prompt plus a one-use correlation id can leave this module over the network.
// Contract shared by same-origin provider, clipboard and no-network planner.
export const instruction='将要求翻译为一个 JSON 操作，只选以下一项，不要添加字段或网址。'+
 '新增 6–60 秒科普分镜 {"op":"film","topic":"GaN","duration":12}（主题：GaN、SiC、PCB、MOSFET、运放、ADC）；'+
 '人物动作 {"op":"motion","motion":"wave"}（wave,point,explain,think,idle,show）；'+
 '布景 {"op":"scene","set":"lab"}（lab,studio,classroom,electronics,solid）；'+
 '镜头 {"op":"camera","fov":42,"grade":0.5}（20–80 度，调色 0–1）；'+
 '动效 {"op":"graphic","preset":"text","title":"标题"}（text,subtitle,particles,type,science,ui,cinema；标题可选，粒子无标题）；'+
 '修改字幕 {"op":"script","text":"新字幕"}；移动所选片段到第 2 秒 {"op":"timing","at":2}；'+
 '保留所选片段的前 3 秒 {"op":"timing","duration":3}；移除所有轨道都为空的时间 {"op":"compact"}。'+
 '不能执行时返回 {"op":"unsupported"}。不要输出代码、解释、ID 或凭证。';
const check=(value,msg='建议格式不受支持，未更改工程。')=>{if(!value)throw Error(msg)};
function strict(obj,required,optional=[]){
 check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.getPrototypeOf(obj)===Object.prototype);
 check(required.every(k=>Object.hasOwn(obj,k))&&Reflect.ownKeys(obj).every(k=>
  (required.includes(k)||optional.includes(k))&&Object.hasOwn(Object.getOwnPropertyDescriptor(obj,k),'value')));
}
const number=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const text=(v,n)=>typeof v==='string'&&!!v.trim()&&v.length<=n;
const motions=['idle','wave','point','explain','think','show'];
export function validateIntent(c){
 const op=c&&typeof c==='object'&&Object.getOwnPropertyDescriptor(c,'op')?.value;
 switch(op){
  case 'film':strict(c,['op','topic','duration']);check(text(c.topic,200)&&Number.isInteger(c.duration)&&number(c.duration,6,60));break;
  case 'motion':strict(c,['op','motion']);check(motions.includes(c.motion));break;
  case 'scene':strict(c,['op','set']);check(['lab','studio','classroom','electronics','solid'].includes(c.set));break;
  case 'camera':strict(c,['op','fov','grade']);check(number(c.fov,20,80)&&number(c.grade,0,1));break;
  case 'graphic':strict(c,['op','preset'],['title']);check(['text','subtitle','particles','type','ui','science','cinema'].includes(c.preset));
   check(!Object.hasOwn(c,'title')||text(c.title,100)&&c.preset!=='particles');break;
  case 'script':strict(c,['op','text']);check(text(c.text,180));break;
  case 'timing':strict(c,['op'],['at','duration']);
   check(Object.hasOwn(c,'at')!==Object.hasOwn(c,'duration')&&(Object.hasOwn(c,'at')?number(c.at,0,60):number(c.duration,.1,60)));break;
  case 'compact':strict(c,['op']);break;
  default:throw Error('这条要求暂不支持。请一次只调整一项，或直接手动编辑。');
 }
 return c;
}
export function validateRequest(req){
 strict(req,['version','requestId','prompt']);
 check(req.version===1&&text(req.requestId,36)&&/^[a-f0-9-]{36}$/.test(req.requestId)&&text(req.prompt,400),'请填写 1 至 400 字的操作要求。');
 return req;
}
export function makeRequest(prompt){return validateRequest({version:1,requestId:crypto.randomUUID(),prompt})}
export function handoffBrief(req){
 validateRequest(req);
 return instruction+'\n请把上述操作放入 command 字段，最终只回复如下格式：\n'+
  JSON.stringify({requestId:req.requestId,command:{op:'graphic',preset:'type'}})+'\n要求：'+req.prompt;
}
export function parseReply(source,requestId){
 check(typeof source==='string'&&source.length<=8192,'回复过长，仅接受一条精简 JSON。');
 let result;
 try{result=JSON.parse(source.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i,'$1'))}
 catch{throw Error('请粘贴有效的 JSON 回复。')}
 strict(result,['requestId','command']);
 check(result.requestId===requestId,'回复与当前任务不匹配，请重新交接。');
 return validateIntent(result.command);
}

export async function requestAssistant(request,{fetcher=fetch,signal}={}){
 const response=await fetcher('/api/alan/assistant',{method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',
  headers:{'Content-Type':'application/json',Accept:'application/json'},cache:'no-store',referrerPolicy:'no-referrer',
  signal,body:JSON.stringify(validateRequest(request))});
 check(response.ok&&response.body&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'同源服务未接入或未授权。');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,source='';
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;check(bytes<=8192,'服务回复过长。');
   source+=decoder.decode(value,{stream:true});
  }
  return parseReply(source+decoder.decode(),request.requestId);
 }finally{await reader.cancel().catch(()=>{})}
}

// A narrow, labeled non-AI grammar. It never guesses destructively and never
// substitutes an unrelated template when it cannot understand the request.
export function localIntent(prompt){
 const q=String(prompt).trim().normalize('NFKC').replace(/[。！!]$/,'');
 let m;
 if((m=q.match(/^(?:请)?(?:让)?\s*(?:大A|Alan|角色|人物)?\s*(挥手|待机|指向|讲解|思考|展示)$/i)))
  return {op:'motion',motion:({挥手:'wave',待机:'idle',指向:'point',讲解:'explain',思考:'think',展示:'show'})[m[1]]};
 if((m=q.match(/^(?:添加|加|生成)?(?:动态)?(标题|文字|字幕)\s*[:：]\s*(.+)$/)))
  return {op:'graphic',preset:m[1]==='字幕'?'subtitle':'text',title:m[2]};
 if((m=q.match(/^(?:加|添加|生成)?\s*(RC|RC充电|粒子|HUD|UI|动态字体)\s*(?:科普|动效|动画)?$/i)))
  return {op:'graphic',preset:({RC:'science',RC充电:'science',粒子:'particles',HUD:'cinema',UI:'ui',动态字体:'type'})[m[1].toUpperCase()]};
 if((m=q.match(/^(?:把)?字幕(?:改为|改成|换成)\s*[:：]?\s*(.+)$/)))return {op:'script',text:m[1]};
 if((m=q.match(/^(?:切换到|换成|切换至)?(实验室|摄影棚|教室|芯片实验室|纯色背景)$/)))
  return {op:'scene',set:({实验室:'lab',摄影棚:'studio',教室:'classroom',芯片实验室:'electronics',纯色背景:'solid'})[m[1]]};
 if((m=q.match(/^(?:把)?(?:所选)?(?:片段)?(移动到|移到|移至|裁成|裁到)\s*(\d+(?:\.\d+)?)\s*秒$/)))
  return {op:'timing',[m[1].startsWith('移')?'at':'duration']:Number(m[2])};
 if(/^(?:自动)?(?:剪掉|删除|移除|去除)(?:全轨)?空白(?:片段)?$/.test(q))return {op:'compact'};
 if(/(?:GaN|SiC|MOSFET|运放|PCB|ADC|氮化镓|碳化硅)/i.test(q))
  return {op:'film',topic:q,duration:Number(q.match(/(\d+)\s*秒/)?.[1]??12)};
 throw Error('本地规则不识别这条要求。试试「加标题：开关原理」「Alan 挥手」或「移除空白」。');
}

export function proposalFor(command,{doc,time,selected}){
 const c=validateIntent(command),{revision,ratio,fps}=doc;
 if(c.op==='film')return {...c,revision,ratio,fps,placement:'append'};
 if(c.op==='compact')return {op:'compact',revision};
 if(c.op==='graphic')return {...c,revision,at:time};
 if(c.op==='timing'){
  check(selected,'请先选中要调整的时间轴片段。');
  return {...c,revision,id:selected};
 }
 const items=c.op==='motion'?doc.actors:c.op==='script'?doc.script:doc.scenes;
 const active=items.filter(clip=>clip.start<=time&&time<clip.end);
 const target=items.find(clip=>clip.id===selected)??(active.length===1?active[0]:null);
 check(target,'目标不唯一或当前帧没有匹配片段，请先点选人物、字幕或场景。');
 if(c.op==='script')return {op:'script',revision,lines:[{id:target.id,text:c.text}]};
 return {...c,revision,id:target.id};
}
