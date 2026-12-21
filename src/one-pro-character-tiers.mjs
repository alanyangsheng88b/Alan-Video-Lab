import {cloudActorPreference,cloudTierLabels} from './cloud-reviewed-actor.mjs';

// Existing Character Studio and the native panel both change the same actual
// presenter. Serialize these owner-authorized model writes, not the preview.
export function createCloudActorWriteGate(){
 let running=false;
 return {
  busy:()=>running,
  async run(operation){
   if(running)throw Error('正在切换原版人物，请等待当前操作。');
   running=true;
   try{return await operation()}finally{running=false}
  }
 };
}

export function nativeTierReadback(tier,active,preference){
 if(active!==tier)throw Error('未获得所选原版档位的安装回执。');
 const expected=cloudActorPreference(tier);
 return {tier,persisted:preference?.tier===expected.tier&&preference.version===expected.version&&preference.sha256===expected.sha256};
}

export function installOneProCharacterTiers(host,api){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const update=(n,s)=>{if(n.textContent!==s)n.textContent=s};
 const details=el('details'),summary=el('summary','Alan V11.3 原版精度');
 const status=el('p'),active=el('p'),row=el('div'),choices=el('div');
 status.setAttribute('role','status');row.className='one-char-framing';choices.className='one-char-framing';
 const scan=el('button','检查可用档位'),cancel=el('button','取消请求');
 scan.type=cancel.type='button';
 row.append(scan,cancel);
 const options=new Map();
 for(const [id,label] of Object.entries(cloudTierLabels)){
  const b=el('button',label+'档');b.type='button';b.setAttribute('aria-label','加载原版 Alan '+label+'档');
  b.onclick=()=>run(id);choices.append(b);options.set(id,b);
 }
 details.append(summary,active,status,row,choices);host.append(details);
 let controller=null,available=null,message='';
 const isOpen=()=>details.open&&host.isConnected&&!details.closest('[hidden]')&&!!details.closest('.library.drawer-open');
 function refresh(){
  const tier=api.current(),blocked=api.blocked(),busy=!!controller;
  update(active,tier?'当前已安装：Alan V11.3 · '+cloudTierLabels[tier]+'档':'当前未安装经核验的云端档位。');
  update(status,message||blocked||(available?.length===0?'当前没有开放的原版档位。':'选用档位将为当前工程保存版本偏好。'));
  scan.disabled=busy;cancel.hidden=!busy;
  for(const [id,b] of options){
   const present=available?.includes(id),current=id===tier;
   b.disabled=busy||!api.canSwitch()||!present||current;
   update(b,cloudTierLabels[id]+'档'+(current?' · 当前':present?'':available?' · 未开放':''));
  }
 }
 async function run(tier){
  if(controller||!isOpen()||tier&&(!available?.includes(tier)||!api.canSwitch()))return;
  controller=new AbortController();
  const signal=controller.signal;
  const deadline=setTimeout(()=>controller.abort(new DOMException('读取原版模型超时。','TimeoutError')),45000);
  message=tier?'正在读取并核验原版模型…':'正在检查原版模型清单…';refresh();
  try{
   if(!tier){
    available=await api.availability({signal});
    message=available.length?'选择已开放的档位。':'当前没有开放的原版档位。';
   }else{
    const receipt=await api.load(tier,{signal,isOpen,onProgress(done,size){
     if(isOpen())update(status,done===size?'正在验证模型和骨骼…':'正在下载原版模型 · '+Math.floor(done/size*100)+'%');
    }});
    message=receipt.persisted?'已核验并切换原版档位，当前工程已记住。':'已切换原版档位，但保存版本偏好失败；刷新后请重新选择。';
   }
  }catch(e){
   if(!tier)available=null;
   message=signal.reason?.name==='TimeoutError'?'读取原版模型超时。可重试。':
    signal.aborted?'已取消请求。':(e?.message||'读取失败')+' 可重试。';
  }finally{clearTimeout(deadline);controller=null;refresh()}
 }
 scan.onclick=()=>run(null);
 cancel.onclick=()=>controller?.abort();
 details.ontoggle=()=>{if(!details.open)controller?.abort();refresh()};
 refresh();return {refresh};
}
