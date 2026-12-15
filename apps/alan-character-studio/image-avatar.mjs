import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {analyzeIdentityFile} from './identity-profile.mjs';
import {analyzeImageFile} from './image-avatar-analysis.mjs';
import {newIdentityProvider,exportIdentityAvatar} from './identity-provider.mjs';
import {identityReferenceExpression} from './identity-head.mjs';
import {avatarProvider,disposeAvatar,exportAvatar} from './image-avatar-provider.mjs';
import {sha256} from '../../packages/alan-character-assets/index.mjs';
import './image-avatar.css';

const views={front:[0,0,1],quarter:[1,.07,1],side:[1,0,0],back:[0,0,-1]};
const emotions={
 neutral:{},smile:{mouthSmileLeft:.66,mouthSmileRight:.66,cheekSquintLeft:.31,cheekSquintRight:.31},
 laugh:{viseme_aa:.60,jawOpen:.54,mouthSmileLeft:.87,mouthSmileRight:.87,cheekSquintLeft:.58,cheekSquintRight:.58,eyeSquintLeft:.43,eyeSquintRight:.43},
 surprised:{viseme_oh:.55,jawOpen:.56,browInnerUp:.82,eyeWideLeft:.66,eyeWideRight:.66,mouthFunnel:.39},
 frown:{browDownLeft:.71,browDownRight:.71,mouthFrownLeft:.67,mouthFrownRight:.67},
 blink:{eyeBlinkLeft:.92,eyeBlinkRight:.92},round:{jawOpen:.19,mouthPucker:.76,mouthFunnel:.2},
};
const parts={hat:'帽子',hair:'头发',shirt:'上衣',pants:'裤装',shoes:'鞋',bag:'斜挎包'};
const method={mediapipe:'本机 MediaPipe',alpha:'图片透明通道',border:'背景轮廓估计',crop:'画幅估计'};
const labels={skin:'肤色',hair:'发色',shirt:'上衣',pants:'裤装',bag:'包'};
const fmt=n=>Number(n).toLocaleString('zh-CN');
const text=(el,value)=>{el.textContent=value};
const tick=()=>new Promise(resolve=>setTimeout(resolve,25));
const sourceMime=new Set(['image/jpeg','image/png','image/webp']);

export function startImageAvatar(){
 document.querySelector('#busy')?.remove();
 document.title='Alan 3D · 独立人物重建';
 const root=document.createElement('div');
 root.id='image-avatar';
 root.innerHTML=`
<header class="av-top"><a href="/?studio=director">← 角色工作室</a><strong>Alan 3D <span>／ 独立人物重建</span></strong><span class="av-badge">V2.1 CPU Alpha</span></header>
<main class="av-main">
 <section class="av-intro"><h1>让照片里的角色动起来</h1><p>从照片测量五官、轮廓和衣装线索，生成独立的头部、头发、衣装和骨骼网格。看不见的部分会标为推断。</p></section>
 <section class="av-board">
  <aside class="av-panel av-input">
   <h2><span>01</span> 选择输入</h2>
   <label for="avatar-photo" class="av-drop"><strong>上传一张人物图片</strong><small>JPG、PNG、WebP · 最多 20 MiB</small><input id="avatar-photo" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></label>
   <div class="av-demo"><button id="avatar-demo" type="button">试用旧版 Q 图</button><button id="avatar-hood-demo" type="button">试用合成连帽衫</button></div>
   <label>生成方式<select id="avatar-provider"><option value="independent" selected>独立 CPU 几何（V2.1）</option><option value="g4">G4 参数拟合（V2 对照）</option></select></label>
   <label class="av-secondary">侧面参考（可选）<input id="avatar-side" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></label>
   <small id="avatar-source-summary">侧图参与深度估计；神经网格需另外配置，本站未启用。</small>
   <div id="avatar-reference" hidden><img id="avatar-source" alt="仅本机显示的原图"><span>原图 · 不上传</span></div>
   <label>角色风格<select id="avatar-style"><option value="auto">自动判断</option><option value="real">标准比例</option><option value="cartoon">卡通比例</option><option value="chibi">Q 版比例</option></select></label>
   <label>图片构图<select id="avatar-framing"><option value="auto">自动判断</option><option value="full">全身</option><option value="partial">半身</option><option value="portrait">头像</option></select></label>
   <button id="avatar-generate" type="button" disabled>生成角色</button>
   <p class="av-safe">照片只在当前浏览器处理。原图不随 GLB 导出，也不会保存到工作室。</p>
  </aside>
  <section class="av-stage" aria-label="实时三维角色">
   <div class="av-stage-header"><h2><span>02</span> 检查三维角色</h2><span id="avatar-stats">等待图片</span><button id="avatar-compare" type="button" aria-pressed="false" disabled>并排原图</button></div>
   <div class="av-space"><figure id="avatar-source-large" hidden><img alt="仅本机显示的原图对照"><figcaption>原图姿势未对齐</figcaption></figure><canvas id="avatar-canvas" aria-label="三维角色画布：拖动旋转，滚轮或捏合缩放"></canvas><div id="avatar-empty"><span aria-hidden="true">◎</span><strong>选好照片，点击「生成角色」</strong><small>优先选择光线均匀、单人、轮廓清晰的图片。</small></div></div>
   <div class="av-viewbar" aria-label="相机视角">
     <button type="button" data-view="front" aria-pressed="true">正面</button><button type="button" data-view="quarter" aria-pressed="false">45°</button><button type="button" data-view="side" aria-pressed="false">侧面</button><button type="button" data-view="back" aria-pressed="false">背面</button><button type="button" id="avatar-close" aria-pressed="false">面部</button>
   </div>
  </section>
  <aside class="av-panel av-tools">
   <h2><span>03</span> 表演和导出</h2>
   <label>模型档位<select id="avatar-tier"><option value="low">低 · 快速检查</option><option value="medium" selected>中 · 日常检查</option><option value="high">高 · 几何特写</option></select></label>
   <label>动作<select id="avatar-action" disabled><option value="">T 姿检查</option></select></label>
   <label>表情<select id="avatar-expression" disabled><option value="neutral">标准中性</option><option value="source">按原图估计微笑</option><option value="smile">微笑</option><option value="laugh">大笑</option><option value="surprised">惊讶</option><option value="frown">皱眉</option><option value="blink">闭眼检查</option><option value="round">圆唇</option></select></label>
   <label>表情强度 <input type="range" min="0" max="1" value="0.8" step="0.01" id="avatar-strength" disabled></label>
   <details id="avatar-extras"><summary>服装与检查工具</summary><label>下颌微调 <input id="avatar-jaw" type="range" min="0" max="0.7" value="0" step="0.01" disabled></label><label class="av-check"><input id="avatar-rig" type="checkbox" disabled> 骨骼叠加</label><details><summary>修正识别出的服装</summary>
    <label>上衣<select id="avatar-outfit-top"><option value="auto">按原图线索</option><option value="hoodie">连帽卫衣</option><option value="shirt">衬衫</option><option value="tee">T 恤</option><option value="jacket">夹克</option></select></label>
    <label>裤装<select id="avatar-outfit-bottom"><option value="auto">按原图线索</option><option value="jeans">长牛仔裤</option><option value="trousers">长裤</option><option value="shorts">短裤</option><option value="skirt">裙子</option></select></label>
    <label>斜挎包<select id="avatar-outfit-bag"><option value="auto">按原图线索</option><option value="on">有橙色斜挎包</option><option value="off">无</option></select></label>
   </details><div id="avatar-parts"></div><div id="avatar-palette"></div></details>
   <button id="avatar-export" type="button" disabled>下载可动画 GLB</button><button id="avatar-receipt" type="button" disabled>下载配套验收记录</button>
  </aside>
 </section>
 <p id="avatar-status" role="status" aria-live="polite">等待选择图片。</p>
 <section class="av-evidence"><div><h2>这张图提供了什么</h2><ul id="avatar-observed"><li>分析后列出实际读取到的线索。</li></ul></div><div><h2>哪些仍属于推断</h2><ul id="avatar-inferred"><li>背面、遮挡部位和衣服内侧以规则补全。</li><li>独立几何不等于照片身份扫描。</li></ul></div></section>
</main>
<footer class="av-footer"><a href="/?studio=cloth">Blender 与布料工作台 ↗</a><a href="/identity-evidence/">V2／V2.1 对照与模型 ↗</a></footer>`;
 document.body.replaceChildren(root);
 const $=id=>root.querySelector('#avatar-'+id);
 if(matchMedia('(max-width:760px)').matches)$('tier').value='low';
 const renderer=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:true,alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.11;
 const scene=new THREE.Scene();scene.background=new THREE.Color('#15272f');
 const camera=new THREE.PerspectiveCamera(33,1,.025,50);
 const controls=new OrbitControls(camera,renderer.domElement);
 controls.enableDamping=true;controls.target.set(0,.5,0);camera.position.set(0,.62,2.3);
 const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer);
 const env=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();
 scene.environment=env.texture;scene.environmentIntensity=.73;
 const key=new THREE.DirectionalLight('#fff1e4',2.35);key.position.set(3,4,4);scene.add(key);
 const rim=new THREE.DirectionalLight('#99cfff',1.45);rim.position.set(-3,2,-2);scene.add(rim);
 scene.add(new THREE.HemisphereLight('#d5e9ff','#43352d',1.1));
 const ground=new THREE.Mesh(new THREE.CircleGeometry(1.35,72),new THREE.MeshStandardMaterial({color:'#21343a',roughness:.95}));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.003;
 scene.add(ground);
 const clock=new THREE.Clock(),provider=avatarProvider(),independent=newIdentityProvider();
 let avatar,mixer,helper,analysis,imageHash,imageUrl,photo,sidePhoto,sideHash,task,receipt,frame,currentView='front',changed=true,busy=false,exporting=false;
 const initialBounds=new THREE.Box3(new THREE.Vector3(-.4,0,-.15),new THREE.Vector3(.4,1,.15));
 let bounds=initialBounds,closeFace=false,modeAnalyzed;
 let edits={colors:{},visibility:{}};
 const actionLabels={wave:'挥手',walk:'行走',explain:'讲解',squat:'深蹲',grasp:'抓握','viseme-demo':'口型形变演示（无语音）'};
 const status=(s,error=false)=>{text($('status'),s);$('status').dataset.error=String(error)};
 const ui=()=>{
  $('generate').disabled=busy||exporting||!photo;
  $('demo').disabled=busy||exporting;$('hood-demo').disabled=busy||exporting;
  $('side').disabled=busy||exporting||$('provider').value==='g4';
  $('provider').disabled=busy||exporting;
  $('photo').disabled=busy||exporting;
  for(const input of $('extras').querySelectorAll('input'))input.disabled=busy||exporting;
  $('tier').disabled=busy||exporting;
  $('style').disabled=busy;$('framing').disabled=busy;
  for(const k of ['outfit-top','outfit-bottom','outfit-bag'])$(k).disabled=busy||exporting||!avatar||$('provider').value==='g4';
  for(const k of ['action','expression','strength','rig','export','jaw','close','compare'])$(k).disabled=busy||exporting||!avatar;
  $('receipt').disabled=busy||exporting||!receipt;
 };
 const hideHelper=()=>{
  if(helper){scene.remove(helper);helper.geometry.dispose();helper.material.dispose();helper=undefined}
 };
 function clearAvatar(){
  hideHelper();mixer?.stopAllAction();
  if(avatar){mixer?.uncacheRoot(avatar.root);scene.remove(avatar.root);disposeAvatar(avatar.root)}
  mixer=avatar=receipt=undefined;
 }
 const clearReceipt=()=>{receipt=undefined;ui()};
 const fl=(which)=>{
  currentView=which;const fit=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  if(closeFace&&avatar){const h=avatar.bones?.get('Head');
   if(h){center.copy(h.getWorldPosition(new THREE.Vector3())); const size=avatar.dimensions?.head??fit.y*.33;fit.set(size,size*1.14,size)}
  }
  const vertical=fit.y/2, horizontal=fit.x/(2*Math.min(camera.aspect,1.5));
  const d=Math.max(vertical,horizontal)/Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*1.23;
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(new THREE.Vector3(...views[which]).normalize(),Math.max(closeFace?.31:.8,d));
  controls.minDistance=Math.max(.15,fit.y*.22);controls.maxDistance=Math.max(4,fit.y*7);
  controls.update();changed=true;
  for(const b of root.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===which));
 };
 function resize(){
  const canvas=$('canvas'),w=Math.max(2,canvas.clientWidth),h=Math.max(2,canvas.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();changed=true;
 }
 const ro=new ResizeObserver(resize);ro.observe($('canvas'));
 controls.addEventListener('change',()=>{changed=true});
 function draw(){
  frame=requestAnimationFrame(draw);
  const dt=Math.min(.05,clock.getDelta());
  const animate=!!mixer&&!!$('action').value;
  if(document.hidden)return;
  controls.update();
  if(animate)mixer.update(dt);
  if(changed||animate){renderer.render(scene,camera);changed=false}
 }
 resize();fl('front');draw();
 function face(){
  if(!avatar)return;
  const want=$('expression').value;
  const preset=want==='source'?identityReferenceExpression(analysis):emotions[want]??{};
  const weights=Object.fromEntries([...new Set([...Object.values(emotions).flatMap(Object.keys),...Object.keys(preset)])].map(n=>[n,(preset[n]||0)*Number($('strength').value)]));
  weights.jawOpen=Math.max(weights.jawOpen||0,Number($('jaw').value));
  avatar.setExpression(weights);changed=true;clearReceipt();
 }
 function play(name){
  if(!avatar||!mixer)return;
  mixer.stopAllAction();
  const action=avatar.actions.find(a=>a.name===name);
  if(action)mixer.clipAction(action).reset().play();
  changed=true;
 }
 const list=(id,lines)=>{
  $(id).replaceChildren(...lines.map(s=>{const li=document.createElement('li');text(li,s);return li}));
 };
 function renderEvidence(a){
  const row=a.observations??{};
  const p=a.profile??{},ind=$('provider').value==='independent';
  const g=p.clothing??{};const named={hoodie:'连帽衫',shirt:'衬衫',tee:'T 恤',jacket:'夹克',longSleeve:'长袖上衣',shorts:'短裤',jeans:'牛仔裤',trousers:'长裤',skirt:'裙装'};
  list('observed',[`人物区域：${method[row.mask]??'画幅估计'}`,`有效姿态点 ${row.posePoints??0}，脸部点 ${row.facePoints??0}`,
   '读取可见的颜色与轮廓，输入不会从这里发送。',...(ind?[`衣装候选：${named[g.top]??'不确定'} / ${named[g.bottom]??'不确定'}`, g.bag?'检测到疑似包体或跨身肩带。':'未确认斜挎包。',...(sidePhoto?['已读取侧图。是否采纳深度线索详见配套记录。']:[])]:[])]);
  list('inferred',[...new Set([ind?'背面、遮挡区域和衣服内侧按几何规则推断。':'背面、遮挡区域和衣服内侧由 G4 模板补全。',ind?'五官和衣装由新网格生成。不保证还原真人身份、衣服背面或具体材质。':'G4 对照的脸部基础拓扑仍来自旧母版。',...(p.inferred??a.inferred??[]),...(p.warnings??a.warnings??[])])]);
 }
 function renderParts(){
  $('parts').replaceChildren();$('palette').replaceChildren();
  for(const [name,label] of Object.entries(parts)){
   if(!avatar.parts?.[name]?.length)continue;
   const row=document.createElement('label');row.className='av-check';
   const c=document.createElement('input');c.type='checkbox';c.checked=avatar.parts[name].every(m=>m.visible);
   c.addEventListener('change',()=>{edits.visibility[name]=c.checked;avatar.setPartVisible(name,c.checked);changed=true;clearReceipt()});
   row.append(c,document.createTextNode(' '+label));$('parts').append(row);
  }
  for(const [name,label] of Object.entries(labels)){
   const value=edits.colors[name]??analysis.palette?.[name]??(name==='bag'?(analysis.profile?.clothing?.bagColor??'#dd7322'):null);
   if(!/^#[a-f0-9]{6}$/i.test(value??''))continue;
   const row=document.createElement('label');row.className='av-check';
   const c=document.createElement('input');c.type='color';c.value=value;c.setAttribute('aria-label',label);
   c.addEventListener('input',()=>{edits.colors[name]=c.value;avatar.setPartColor?.(name,c.value);changed=true;clearReceipt()});
   row.append(c,document.createTextNode(' '+label));$('palette').append(row);
  }
 }
 function setAvatar(m,preserve=false){
  const action=preserve?$('action').value:'', oldRig=preserve&&$('rig').checked;
  const clip=avatar?.actions.find(x=>x.name===action);
  const t=clip?mixer.existingAction(clip)?.time??0:0;
  const view=camera.position.clone(),target=controls.target.clone();
  clearAvatar();avatar=m;scene.add(avatar.root);
  avatar.root.updateMatrixWorld(true);
  bounds=new THREE.Box3().setFromObject(m.root);
  if(bounds.isEmpty())bounds=initialBounds;
  ground.position.y=bounds.min.y-.006;
  mixer=new THREE.AnimationMixer(m.root);
  $('expression').querySelector('[value=source]').disabled=m.provider!=='identity-cpu-mesh';
  if($('expression').value==='source'&&m.provider!=='identity-cpu-mesh')$('expression').value='neutral';
  $('action').replaceChildren(new Option('T 姿检查',''),...m.actions.map(a=>new Option(actionLabels[a.name]??a.name,a.name)));
  $('rig').checked=false;$('empty').hidden=true;
  text($('stats'),`${fmt(m.stats.triangles)} 三角面 · ${m.stats.bones} 骨骼 · ${m.stats.morphs} 有变形通道`);
  for(const [name,visible] of Object.entries(edits.visibility))if(m.parts[name]?.length)m.setPartVisible(name,visible);
  for(const [name,color] of Object.entries(edits.colors))m.setPartColor?.(name,color);
  renderParts();
  if(preserve){camera.position.copy(view);controls.target.copy(target);controls.update()}else fl(currentView);
  if(oldRig){$('rig').checked=true;$('rig').dispatchEvent(new Event('change'))}
  if(action&&m.actions.some(x=>x.name===action)){$('action').value=action;play(action);mixer.update(t)}
  face();
 }
 const readOutfit=()=>Object.fromEntries(['top','bottom','bag'].map(k=>[k,$('outfit-'+k).value]).filter(([,v])=>v!=='auto').map(([k,v])=>[k,k==='bag'?v==='on':v]));
 async function generate(reuse=false){
  if(!photo||exporting)return;
  if(photo.size>20*1024*1024||(!sourceMime.has(photo.type)&&!/\.(jpe?g|png|webp)$/i.test(photo.name))){
   status('请选择不超过 20 MiB 的 JPG、PNG 或 WebP 图片。',true);return
  }
  task?.abort();const local=new AbortController();task=local;busy=true;ui();
  const onStage=s=>{if(task===local)status(s+'…')};
  try{
   let a=analysis,h=imageHash;
   const name=$('provider').value;
   if(!reuse||!a||name!==modeAnalyzed){
    if(!reuse)edits={colors:{},visibility:{}};
    onStage('在本机解码和分析图片');
    await tick();
    const analyze=name==='g4'?analyzeImageFile:analyzeIdentityFile;
    a=await analyze(photo,{style:$('style').value,framing:$('framing').value,sideFile:sidePhoto,onProgress:onStage,signal:local.signal});
    h=await sha256(await photo.arrayBuffer());
    sideHash=name==='independent'&&sidePhoto?await sha256(await sidePhoto.arrayBuffer()):undefined;
   }
   local.signal.throwIfAborted();
   renderEvidence(a);analysis=a;imageHash=h;modeAnalyzed=name;
   const outfitOverrides=readOutfit();
   const mode=$('provider').value==='g4'?provider:independent;
   const m=await mode.generate(a,{quality:$('tier').value,signal:local.signal,onStage,outfitOverrides});
   if(task!==local){disposeAvatar(m.root);return}
   setAvatar(m,reuse);
   status('角色已生成。可以切换视角、试播动作，或下载带骨骼的 GLB。');
  }catch(err){if(task===local&&!local.signal.aborted){if(!reuse||!avatar){clearAvatar();$('empty').hidden=false;text($('stats'),'拟合未完成')}else $('tier').value=avatar.quality;status(err.message??'无法生成。',true);}}
  finally{if(task===local){busy=false;ui()}}
 }
 const save=(name,data,mime)=>{
  const url=URL.createObjectURL(new Blob([data],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),45000);
 };
 function choose(file){
  task?.abort();task=undefined;busy=false;analysis=imageHash=undefined;edits={colors:{},visibility:{}};clearAvatar();changed=true;
  $('empty').hidden=false;text($('stats'),'等待生成');
  if(imageUrl)URL.revokeObjectURL(imageUrl);
  photo=file;sidePhoto=sideHash=undefined;$('side').value='';$('jaw').value=0;
  for(const k of ['outfit-top','outfit-bottom','outfit-bag'])$(k).value='auto';
  imageUrl=file?URL.createObjectURL(file):undefined;
  if(imageUrl)$('source').src=imageUrl;
  else $('source').removeAttribute('src');
  $('reference').hidden=!imageUrl;
  const shown=$('source-large').querySelector('img');
  if(imageUrl)shown.src=imageUrl;else shown.removeAttribute('src');
  $('source-large').hidden=true;$('source-large').parentNode.classList.remove('compare');$('compare').setAttribute('aria-pressed','false');
  status(file?'图片已选，点击「生成角色」。':'等待选择图片。');ui()
 }
 $('photo').addEventListener('change',()=>choose($('photo').files[0]));
 const demo=async name=>{
  if(busy||exporting)return;
  busy=true;ui();
  try{
   const res=await fetch('/demo/'+name+'.webp',{mode:'same-origin',credentials:'same-origin',redirect:'error'});
   if(!res.ok||!res.headers.get('content-type')?.startsWith('image/webp'))throw Error('本版本未附带 Q 版样图，请选一张本机图片。');
   $('photo').value='';$('style').value='chibi';$('framing').value='full';
   choose(new File([await res.blob()],name+'.webp',{type:'image/webp'}));
   await generate();
  }catch(e){status(e.message,true)}finally{busy=false;ui()}
 };
 $('demo').addEventListener('click',()=>demo('chibi'));
 $('hood-demo').addEventListener('click',()=>demo('synthetic-hood'));
 $('side').addEventListener('change',()=>{sidePhoto=$('side').files[0];analysis=undefined;clearReceipt();if(photo)generate();});
 for(const id of ['tier','provider'])$(id).addEventListener('change',()=>{if(avatar&&analysis)generate(true);else ui()});
 for(const id of ['outfit-top','outfit-bottom','outfit-bag'])$(id).addEventListener('change',()=>{
  if(!avatar?.updateOutfit||busy||exporting)return;
  try{
   avatar.updateOutfit(readOutfit());
   for(const [name,color] of Object.entries(edits.colors))if(['shirt','pants','bag'].includes(name))avatar.setPartColor(name,color);
   text($('stats'),fmt(avatar.stats.triangles)+' 三角面 · '+avatar.stats.bones+' 骨骼 · '+avatar.stats.morphs+' 有变形通道');
   renderParts();clearReceipt();changed=true;
   status('角色已生成。仅替换服装网格，保留脸部、骨骼和当前动作。');
  }catch(err){status(err.message??'无法更新服装。',true)}
 });
 $('generate').addEventListener('click',()=>generate());
 $('compare').addEventListener('click',()=>{
  const ref=$('source-large'),show=ref.hidden;
  ref.hidden=!show;ref.parentNode.classList.toggle('compare',show);$('compare').setAttribute('aria-pressed',String(show));
 });
 $('close').addEventListener('click',()=>{closeFace=!closeFace;$('close').setAttribute('aria-pressed',String(closeFace));fl(currentView)});
 for(const b of root.querySelectorAll('[data-view]'))b.addEventListener('click',()=>fl(b.dataset.view));
 $('action').addEventListener('change',()=>play($('action').value));
 $('expression').addEventListener('change',face);
 $('strength').addEventListener('input',face);$('jaw').addEventListener('input',face);
 $('rig').addEventListener('change',()=>{
  hideHelper();
  if($('rig').checked&&avatar){helper=new THREE.SkeletonHelper(avatar.root);helper.material.depthTest=false;helper.renderOrder=5;scene.add(helper)}
  changed=true;
 });
 $('export').addEventListener('click',async()=>{
  if(!avatar||exporting||busy)return;
  exporting=true;ui();const exported=avatar,choice=$('action').value;
  try{
   status('打包 GLB 并本机回读校验…');play('');await tick();
   const exp=exported.provider==='identity-cpu-mesh'?exportIdentityAvatar:exportAvatar;
   const result=await exp(exported,{analysis,imageSha256:imageHash,sideImageSha256:sideHash});
   save(exported.provider==='identity-cpu-mesh'?'Alan-V2.1-identity.glb':'Alan-G4-fitted.glb',result.bytes,'model/gltf-binary');receipt=result.receipt;
   status('GLB 已导出当前可见服装，回读确认蒙皮、表情和动作。验收记录可单独下载。');
  }catch(e){status(e.message??'无法导出。',true)}
  finally{exporting=false;if(avatar===exported)play(choice);ui()}
 });
 $('receipt').addEventListener('click',()=>{if(receipt)save(avatar?.provider==='identity-cpu-mesh'?'Alan-V2.1-identity.receipt.json':'Alan-G4-fitted.receipt.json',JSON.stringify(receipt,null,2)+'\n','application/json')});
 addEventListener('pagehide',e=>{
  if(e.persisted)return;task?.abort();cancelAnimationFrame(frame);ro.disconnect();clearAvatar();
  if(imageUrl)URL.revokeObjectURL(imageUrl);controls.dispose();ground.geometry.dispose();ground.material.dispose();env.dispose();renderer.dispose();
 },{once:true});
 ui();
}
