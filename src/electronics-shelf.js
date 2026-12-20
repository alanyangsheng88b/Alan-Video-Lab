import {fetchElectronicsManifest,fetchCanonicalElectronicsManifest,listDiscoverableElectronics,isStandardElectronics,createElectronicsScene} from './electronics-assets.mjs';
import {validateScene} from './scene-ir.mjs';

const make=(type,text)=>Object.assign(document.createElement(type),{textContent:text??''});
export function mountElectronicsShelf(host,{insert,lesson,notice,openStandard}){
 const shell=make('details');shell.className='keyframe-panel';shell.id='electronicsShelf';
 const results=make('div');const search=make('input');search.type='search';search.placeholder='搜索 ESP32、MCU、开发板';search.setAttribute('aria-label','搜索电子元器件');
 const hint=make('p','独立来源 · 版本锁定；仅提供外观与动画，不包含电路仿真。');hint.className='muted';
 const refresh=make('button','重新读取资产库');refresh.hidden=true;
 shell.append(make('summary','电子元器件 · 三维资产'),search,hint,results,refresh);host.append(shell);
 let all=null,busy=false;
 async function load(){
  if(busy||all)return;
  busy=true;results.replaceChildren(make('p','正在核验资产目录…'));refresh.hidden=true;
  try{
   const [standard,legacy]=await Promise.allSettled([fetchCanonicalElectronicsManifest(),fetchElectronicsManifest()]);
   if(legacy.status==='rejected'&&standard.status==='rejected')throw legacy.reason;
   all={standard:standard.status==='fulfilled'?standard.value:null,legacy:legacy.status==='fulfilled'?legacy.value:null};render();
  }
  catch(e){results.replaceChildren(make('p',e.message));refresh.hidden=false}finally{busy=false}
 }
 function render(){
  if(!all)return;
  const q=search.value.trim().toLowerCase();results.replaceChildren();
  for(const {entry,record:r} of listDiscoverableElectronics(all.standard,all.legacy)){
   if(![entry.title,'电子元器件','开发板','MCU',...(r.keywords??[])].join(' ').toLowerCase().includes(q))continue;
   const article=make('article');article.dataset.electronicId=entry.id;article.style.cssText='margin:.8rem 0;padding:.5rem;border:1px solid var(--line,#384157);border-radius:.5rem';
   const img=make('img');img.src=r.poster;img.alt=entry.title+' 原始展台截图';img.loading='lazy';img.style.cssText='display:block;width:100%;height:auto;border-radius:.3rem;aspect-ratio:16/9;object-fit:cover';
   const preview=make('button','三维预览');preview.onclick=()=>{if(isStandardElectronics(entry.id)){if(openStandard)void Promise.resolve().then(()=>openStandard(entry,r)).catch(e=>notice(e.message));else notice('请在科学 CAD → Sculta 中打开此资产。');}else void openPreview(entry,r,insert,notice);};
   const add=make('button','插入时间轴');add.onclick=()=>{try{insert(validateScene(createElectronicsScene(entry,r,'lesson',30)))}catch(e){notice(e.message)}};
   article.append(img,make('p',entry.title),preview,add);
   if(lesson){const b=make('button','载入 30 秒科普示例');b.onclick=async()=>{b.disabled=true;try{await lesson(validateScene(createElectronicsScene(entry,r,'lesson',30)))}catch(e){notice(e.message)}finally{b.disabled=false}};article.append(b)}
   results.append(article);
  }
  if(!results.children.length)results.append(make('p','没有匹配或已授权的电子资产。'));
 }
 shell.addEventListener('toggle',()=>{if(shell.open)void load()});refresh.onclick=load;search.oninput=render;
 return shell;
}
async function openPreview(entry,r,insert,notice){
 if(document.getElementById('electronicsPreview'))return;
 const d=make('dialog');d.id='electronicsPreview';d.style.cssText='width:min(760px,94vw);max-height:92vh;background:#101723;color:#e9f0f7;border:1px solid #3c4b62;border-radius:12px;padding:16px';
 const heading=make('h2',entry.title); const status=make('p','正在核验并加载原材质…');status.setAttribute('role','status');
 const display=make('canvas');display.width=640;display.height=360;display.style.cssText='width:100%;display:block;touch-action:none;aspect-ratio:16/9;background:#12161e';display.setAttribute('aria-label','电子资产三维预览');
 const g=display.getContext('2d'),buttons=make('div');buttons.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
 const shut=make('button','关闭');const explode=make('button','拆解');const assemble=make('button','组装');const add=make('button','插入当前项目');const out=make('button','下载可复用 GLB');
 const motion=make('select'); motion.setAttribute('aria-label','插入动画');for(const [id,n] of [['still','组装态'],['turn','旋转'],['disassemble','拆解'],['assemble','组装'],['lesson','完整拆装']])motion.add(new Option(n,id));motion.value='lesson';
 const partIndex=new Map((Array.isArray(r.parts)?r.parts:[]).slice(0,100).flatMap(part=>{
  const k=part.selectionId??part.id;return typeof k==='string'&&part.label&&part.explanation?[[k,part]]:[];
 }));
 const explainer=make('details');explainer.open=true;
 const selection=make('select');selection.setAttribute('aria-label','选择电子部件');selection.add(new Option('选择一个部件',''));
 for(const [id,part] of partIndex)selection.add(new Option(part.label,id));
 const detail=make('p','点选三维模型，或用列表了解部件。');detail.setAttribute('aria-live','polite');
 const pins=make('p');const guide=make('a','乐鑫官方 v1.1 引脚及原理图');guide.href='https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html';guide.target='_blank';guide.rel='noopener noreferrer';
 function describePart(id){selection.value=partIndex.has(id)?id:'';const part=partIndex.get(id);detail.textContent=part?.explanation??'点选三维模型，或用列表了解部件。';pins.textContent=Array.isArray(part?.pins)?part.pins.map((x,i)=>(i+1)+': '+x).join(' · '):'';}
 selection.onchange=()=>describePart(selection.value);
 explainer.append(make('summary','部件说明与引脚'),selection,detail,pins,guide);
 buttons.append(explode,assemble,motion,add,out,shut);d.append(heading,display,status,buttons,explainer);document.body.append(d);
 let runtime=null,closed=false,job=0,drag=null;let t=0,goal=0;const view={yaw:0,pitch:0,zoom:1};
 const ir=validateScene(createElectronicsScene(entry,r,'disassemble',10));
 const controls=[explode,assemble,add,out];controls.forEach(b=>b.disabled=true);
 const size=()=>{const w=Math.min(840,Math.max(320,Math.round(display.getBoundingClientRect().width*devicePixelRatio)));if(display.width!==w){display.width=w;display.height=Math.round(w*9/16)}};
 function paint(){if(!runtime||closed)return;try{size();g.drawImage(runtime.render(ir,t,display.width,display.height,'beauty',view),0,0)}catch(e){status.textContent=e.message}}
 function move(next){goal=next;cancelAnimationFrame(job);const start=performance.now(),from=t;const tick=now=>{if(closed)return;const x=Math.min(1,(now-start)/2000);t=from+(goal-from)*x;paint();if(x<1)job=requestAnimationFrame(tick)};job=requestAnimationFrame(tick)}
 d.addEventListener('close',()=>{closed=true;cancelAnimationFrame(job);runtime?.dispose();runtime=null;d.remove()},{once:true});shut.onclick=()=>d.close();
 display.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,firstX:e.clientX,firstY:e.clientY};display.setPointerCapture(e.pointerId)};
 display.onpointermove=e=>{if(!drag)return;view.yaw+=(e.clientX-drag.x)*.012;view.pitch+=(e.clientY-drag.y)*.012;drag.x=e.clientX;drag.y=e.clientY;paint()};
 display.onpointerup=e=>{if(runtime&&drag&&Math.hypot(e.clientX-drag.firstX,e.clientY-drag.firstY)<5){const b=display.getBoundingClientRect();const id=runtime.pickElectronics((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);if(id)describePart(id)}drag=null;};
 display.onpointercancel=()=>{drag=null};
 display.addEventListener('wheel',ev=>{ev.preventDefault();view.zoom=Math.max(.48,Math.min(2.5,view.zoom*Math.exp(ev.deltaY*.001)));paint()},{passive:false});
 const camera=make('div');for(const [n,y,p,z] of [['正面',0,0,1],['俯视',0,-1.05,1],['放大',0,0,.68]]){const b=make('button',n);b.onclick=()=>{Object.assign(view,{yaw:y,pitch:p,zoom:z});paint()};camera.append(b)}d.insertBefore(camera,status);
 explode.onclick=()=>move(10);assemble.onclick=()=>move(0);
 add.onclick=()=>{const mode=motion.value;insert(validateScene(createElectronicsScene(entry,r,mode,mode==='lesson'?30:10)));d.close()};
 out.onclick=()=>{try{const a=make('a');a.href=r.path;a.download=entry.stem+'-esp32-s3-devkitc-v11.glb';a.click()}catch(e){notice(e.message)}};
 d.showModal();
 try{const mod=await import('./generated-runtime.js');if(closed)return;runtime=mod.makeGeneratedRuntime();await runtime.prepare(ir);if(closed)return;paint();controls.forEach(b=>b.disabled=false);status.textContent='拖动旋转 · 滚轮缩放 · 保留部件、材质及原版拆装方式。'}
 catch(e){if(!closed)status.textContent=e.message}
}
