import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {analyzeIdentityFile,referenceReasonText} from './identity-profile.mjs';
import {analyzeImageFile} from './image-avatar-analysis.mjs';
import {newIdentityProvider,exportIdentityAvatar} from './identity-provider.mjs';
import {identityReferenceExpression} from './identity-head.mjs';
import {avatarProvider,disposeAvatar,exportAvatar} from './image-avatar-provider.mjs';
import {sha256} from '../../packages/alan-character-assets/index.mjs';
import {createHybridAvatarEngine} from './gaussian-engine.mjs';
import {createGaussianPackage,loadGaussianPackage,inspectLocalStudioGLB,MAX_GAUSSIAN_ZIP_BYTES} from './gaussian-package.mjs';
import {mountStudioWorkflow} from './studio-workflow.mjs';
import {createStudioHistory,parseStudioEdit,normalizeStudioRecipe} from './studio-edits.mjs';
import {parseFidelityEdit} from './studio-fidelity-edit.mjs';
import {recommendAvatar} from './studio-recommendation.mjs';
import {refineIdentity} from './identity-refinement.mjs';
import {currentSourceMatches,openSourceLane,snapshotSha256,exportInputTrace} from './avatar-provenance.mjs';
import './image-avatar.css';
import {mountUnifiedV51} from './unified-v51.mjs';
import {mountNativeGaussianV53} from './native-gaussian-v53.mjs';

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
const standalone=import.meta.env.VITE_ALAN_AVATAR_GAUSSIAN_ONLY==='1';
const V21='https://alan-character-identity-v21.alanyangsheng88b.chatgpt.site/?studio=image';
const V2='https://alan-character-image-v2.alanyangsheng88b.chatgpt.site/?studio=image';
const sourceMime=new Set(['image/jpeg','image/png','image/webp']);

export function startImageAvatar(){
 document.querySelector('#busy')?.remove();
 document.title='Alan 3D · 人物创作工作台';
 const root=document.createElement('div');
 root.id='image-avatar';
 root.innerHTML=`
<header class="av-top"><a href="${standalone?V21:'/?studio=director'}">← ${standalone?'V2.1 工作室':'角色工作室'}</a><strong>Alan 3D <span>／ 人物创作工作台</span></strong><span class="av-badge">V2.5 Alpha</span></header>
<main class="av-main">
 <section class="av-intro"><h1>让照片里的角色动起来</h1><p>添加图片，核对识别到的服装，再生成和对照。示例是固定参考图，不是预制人物。看不见或无法识别的内容会明确标记。</p></section>
 <section class="av-board">
  <aside class="av-panel av-input">
   <h2><span>01</span> 选择输入</h2>
   <label for="avatar-photo" class="av-drop"><strong>上传一张人物图片</strong><small>JPG、PNG、WebP · 最多 20 MiB</small><input id="avatar-photo" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></label>
   <output id="avatar-source-origin" data-source-kind="none">尚未选择图片</output>
   <div class="av-demo"><button id="avatar-demo" type="button" ${standalone?'hidden':''}>试用旧版 Q 图</button><button id="avatar-hood-demo" type="button">试用合成连帽衫</button></div>
   <label data-studio-pro>生成引擎<select id="avatar-provider"><option value="independent" selected>本地独立几何（V2.5）</option>${standalone?'':'<option value="g4">G4 参数拟合（V2 对照）</option>'}</select></label>
   <label>用途<select id="avatar-purpose"><option value="quick">快速预览</option><option value="motion" selected>动画视频 · 推荐</option><option value="fidelity">高度还原</option><option value="quality">高清制作</option></select></label>
   <output id="avatar-recommendation">按用途自动推荐网格和纹理设置。</output>
   <output id="avatar-quality-check" role="status" aria-live="polite">建议用正面、无遮挡、光线均匀的照片。</output>
   <label data-studio-pro>生成模式<select id="avatar-generation-mode"><option value="quick">快速生成</option><option value="animation" selected>动画优先 · 推荐</option><option value="detail">局部细节优先</option><option value="custom">专业自定义</option></select></label>
   <label data-studio-pro>输入方式<select id="avatar-source-mode"><option value="single">单图</option><option value="multi">补充多视角</option><option value="model">打开已有角色 GLB</option></select></label>
   <label class="av-secondary" data-studio-pro data-source-slot="model">兼容角色 GLB<input id="avatar-local-glb" type="file" accept=".glb,model/gltf-binary"></label>
   <label class="av-secondary" data-studio-pro data-source-slot="multi">侧面参考（可选）<input id="avatar-side" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></label>
   <label class="av-secondary" data-studio-pro data-source-slot="multi">独立正面面部特写（可选）<input id="avatar-facial-detail" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></label>
   <small id="avatar-source-summary" data-studio-pro>支持正面图、附加侧面与正面特写，或已有的 Alan 兼容 GLB。自由文本生成、四边面、4K/8K、去原图光照和云端神经重建未接入。</small>
   <div id="avatar-reference" hidden><img id="avatar-source" alt="仅本机显示的原图"><span>原图 · 不上传</span></div>
   <label>角色风格<select id="avatar-style"><option value="auto">自动判断</option><option value="real">标准比例</option><option value="cartoon">卡通比例</option><option value="chibi">Q 版比例</option><option value="anime">动漫风格</option><option value="realistic">写实比例倾向</option></select></label>
   <label>图片构图<select id="avatar-framing"><option value="auto">自动判断</option><option value="full">全身</option><option value="partial">半身</option><option value="portrait">头像</option></select></label>
   <div class="av-generation-parameters" data-studio-pro>
    <label>衣料细节贴图<select id="avatar-texture-size"><option value="0" selected>无额外贴图</option><option value="512">512</option><option value="1024">1K</option><option value="2048">2K</option></select></label>
    <label>衣料粗糙度倍率<input id="avatar-roughness" type="number" min=".5" max="1.5" step=".05" value="1"></label>
    <label>发束细节种子<input id="avatar-seed" type="number" min="0" max="65535" step="1" value="0"></label>
    <label>三角面预算上限<select id="avatar-triangle-budget"><option value="0">不限制（使用档位）</option><option value="30000">30,000</option><option value="60000">60,000</option><option value="90000">90,000</option><option value="120000">120,000</option><option value="200000">200,000</option></select></label>
    <label>混合外观策略<select id="avatar-color-priority"><option value="photo">前视颜色线索</option><option value="geometry">纯几何与材质</option></select></label>
    <div data-custom-tiers hidden>${['face','hair','apparel','body'].map((k,i)=>`<label>${['面部','发型','服装','身体'][i]}网格<select id="avatar-${k}-quality"><option value="auto">跟随推荐</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="ultra">Ultra</option></select></label>`).join('')}</div>
   </div>
   <section id="avatar-analysis-confirm" class="av-analysis-confirm" hidden aria-labelledby="avatar-analysis-title">
    <h3 id="avatar-analysis-title">确认识别结果</h3>
    <dl id="avatar-recognized"></dl>
    <p id="avatar-analysis-caution">不确定的类别可以手动指定，再生成。</p>
    <div class="av-confirm-grid">
     <label>上衣<select id="avatar-confirm-top"><option value="auto">不改系统建议</option><option value="hoodie">连帽长袖</option><option value="jacket">夹克</option><option value="shirt">衬衫</option><option value="longSleeve">普通长袖</option><option value="tee">短袖</option></select></label>
     <label>下装<select id="avatar-confirm-bottom"><option value="auto">不改系统建议</option><option value="jeans">牛仔长裤</option><option value="trousers">普通长裤</option><option value="shorts">短裤</option><option value="skirt">裙子</option></select></label>
     <label>斜挎包<select id="avatar-confirm-bag"><option value="auto">不改系统建议</option><option value="on">有挎包</option><option value="off">没有挎包</option></select></label>
    </div>
   </section>
   <div class="av-generation-actions"><button id="avatar-analyze" type="button" disabled>分析原图</button><button id="avatar-generate" type="button" disabled>确认并生成角色</button><button id="avatar-cancel" type="button" hidden>取消</button></div>
   <button id="avatar-reset-settings" type="button" data-studio-pro>恢复推荐配置</button>
   <output id="avatar-effective-settings" data-studio-pro>生成后显示实际应用的参数。</output>
   <p class="av-safe">照片只在当前浏览器处理。原图不随 GLB 导出，也不会保存到工作室。</p>
  </aside>
  <section class="av-stage" aria-label="实时三维角色">
   <div class="av-stage-header"><h2><span>02</span> 检查三维角色</h2><span id="avatar-stats">等待图片</span><button id="avatar-optimize" type="button" disabled>进一步优化相似度</button><button id="avatar-compare" type="button" aria-pressed="false" disabled>并排原图</button></div>
   <div class="av-space"><figure id="avatar-source-large" hidden><img alt="仅本机显示的原图对照"><figcaption>原图姿势未对齐</figcaption></figure><canvas id="avatar-canvas" aria-label="三维角色画布：拖动旋转，滚轮或捏合缩放"></canvas><div id="avatar-empty"><span aria-hidden="true">◎</span><strong>选照片、分析、核对后生成</strong><small>优先选择光线均匀、单人、轮廓清晰的图片。</small></div></div>
   <div class="av-gaussian" aria-label="高斯显示">
    <div class="av-gaussian-controls">
     <label>显示<select id="avatar-gaussian-mode" data-gaussian-mode disabled><option value="mesh" selected>网格</option><option value="hybrid">混合增强</option><option value="gaussian">仅高斯</option></select></label>
     <label>高斯预算<select id="avatar-gaussian-quality" data-gaussian-quality disabled><option value="low">低 · 实时</option><option value="medium">中 · 平衡</option><option value="high">高 · 特写</option><option value="ultra">Ultra · 实验离线检查</option></select></label>
    </div>
    <output data-gaussian-stats id="avatar-gaussian-stats">网格显示，不消耗高斯预算</output>
    <details id="avatar-gaussian-options"><summary>局部外观与绑定检查</summary><div class="av-gaussian-controls">
     <label>面部<input id="avatar-g-face" type="range" min="0" max="1" value="0.78" step="0.05"></label>
     <label>毛发<input id="avatar-g-hair" type="range" min="0" max="1" value="0.85" step="0.05"></label>
     <label>服装<input id="avatar-g-clothing" type="range" min="0" max="1" value="0.78" step="0.05"></label>
     <label class="av-check"><input id="avatar-g-debug" type="checkbox"> 绑定区域着色</label>
    </div><small>这里是绑定到可变形网格的高斯，不是通过照片训练的 3DGS，也不是时序训练的 4DGS。</small></details>
   </div>
   <div class="av-viewbar" aria-label="相机视角">
     <button type="button" data-view="front" aria-pressed="true">正面</button><button type="button" data-view="quarter" aria-pressed="false">45°</button><button type="button" data-view="side" aria-pressed="false">侧面</button><button type="button" data-view="back" aria-pressed="false">背面</button><button type="button" id="avatar-close" aria-pressed="false">面部</button>
   </div>
  </section>
  <aside class="av-panel av-tools">
   <h2><span>03</span> 表演和导出</h2>
   <label>模型档位<select id="avatar-tier"><option value="low">低 · 快速检查</option><option value="medium" selected>中 · 日常检查</option><option value="high">高 · 几何特写</option><option value="ultra">Ultra · 实验高预算</option></select></label>
   <label>动作<select id="avatar-action" disabled><option value="">T 姿检查</option></select></label>
   <label>表情<select id="avatar-expression" disabled><option value="neutral">标准中性</option><option value="source">按原图估计微笑</option><option value="smile">微笑</option><option value="laugh">大笑</option><option value="surprised">惊讶</option><option value="frown">皱眉</option><option value="blink">闭眼检查</option><option value="round">圆唇</option></select></label>
   <label>表情强度 <input type="range" min="0" max="1" value="0.8" step="0.01" id="avatar-strength" disabled></label>
   <details id="avatar-extras"><summary>服装与检查工具</summary><label>下颌微调 <input id="avatar-jaw" type="range" min="0" max="0.7" value="0" step="0.01" disabled></label><label class="av-check"><input id="avatar-rig" type="checkbox" disabled> 骨骼叠加</label><label class="av-check" data-studio-pro><input id="avatar-wireframe" type="checkbox" disabled> 网格线框</label><details><summary>修正识别出的服装</summary>
    <label>上衣<select id="avatar-outfit-top"><option value="auto">按原图线索</option><option value="hoodie">连帽卫衣</option><option value="longSleeve">普通长袖</option><option value="shirt">衬衫</option><option value="tee">T 恤</option><option value="jacket">夹克</option></select></label>
    <label>裤装<select id="avatar-outfit-bottom"><option value="auto">按原图线索</option><option value="jeans">长牛仔裤</option><option value="trousers">长裤</option><option value="shorts">短裤</option><option value="skirt">裙子</option></select></label>
    <label>斜挎包<select id="avatar-outfit-bag"><option value="auto">按原图线索</option><option value="on">有橙色斜挎包</option><option value="off">无</option></select></label>
   </details><div id="avatar-parts"></div><div id="avatar-palette"></div></details>
   <section id="avatar-fit-panel" data-fit-status="idle" hidden aria-labelledby="avatar-fit-heading">
    <h3 id="avatar-fit-heading">可见轮廓匹配</h3>
    <p id="avatar-fit-message" role="status" aria-live="polite"></p>
    <div id="avatar-fit-scores" hidden><span>原始 <output data-fit-before>—</output></span><span>保留 <output data-fit-after>—</output></span></div>
    <div class="av-fit-images" id="avatar-fit-images" hidden><figure><img id="avatar-fit-before-image" alt="优化前的真实 3D 渲染"><figcaption>调整前</figcaption></figure><figure><img id="avatar-fit-after-image" alt="保留版本的真实 3D 渲染"><figcaption>保留版本</figcaption></figure></div>
    <dl id="avatar-fit-dimensions" class="av-fit-dimensions"></dl>
    <small id="avatar-fit-scope">评分只看可测的正面几何，不是身份相似率；不计背面、材质或侧脸。</small>
    <button id="avatar-undo-fit" type="button" disabled>撤回相似度调整</button>
   </section>
   <div id="avatar-history-tools" class="av-history"><button id="avatar-undo" type="button" disabled>撤销</button><button id="avatar-redo" type="button" disabled>恢复</button><label class="av-check"><input id="avatar-outfit-lock" type="checkbox" disabled> 锁定服装</label><div data-studio-pro><label class="av-check"><input id="avatar-face-lock" type="checkbox" disabled> 锁定面部</label><label class="av-check"><input id="avatar-hair-lock" type="checkbox" disabled> 锁定头发</label><button id="avatar-save-recipe" type="button" disabled>保存本机修改方案</button><button id="avatar-load-recipe" type="button" disabled>恢复本机方案</button></div></div>
   <div id="avatar-edit-tools" class="av-local-edit" data-studio-pro><label>局部修改<input id="avatar-edit-command" type="text" maxlength="72" placeholder="如：眼睛再大一点"></label><button id="avatar-edit-apply" type="button" disabled>应用指令</button><small>支持眼睛、刘海、裤腿和部件指令，不调用外部模型。</small></div>
   <button id="avatar-export" type="button" disabled>下载可动画 GLB</button>
   <button id="avatar-gaussian-export" data-gaussian-export type="button" disabled>下载 GLB＋高斯包</button>
   <label class="av-secondary">打开已有高斯包<input id="avatar-gaussian-import" data-gaussian-import type="file" accept=".zip,application/zip"></label><button id="avatar-receipt" type="button" disabled>下载配套验收记录</button>
  </aside>
 </section>
 <p id="avatar-status" role="status" aria-live="polite">等待选择图片。</p>
 <section class="av-evidence"><div><h2>这张图提供了什么</h2><ul id="avatar-observed"><li>分析后列出实际读取到的线索。</li></ul></div><div><h2>哪些仍属于推断</h2><ul id="avatar-inferred"><li>背面、遮挡部位和衣服内侧以规则补全。</li><li>独立几何不等于照片身份扫描。</li></ul></div></section>
</main>
<footer class="av-footer"><a href="${standalone?V2:'/?studio=cloth'}">${standalone?'打开原 V2（G4 对照）':'Blender 与布料工作台'} ↗</a><a href="/identity-evidence/">V2.5 实渲染对照与审计 ↗</a></footer>`;
 document.body.replaceChildren(root);
 const $=id=>root.querySelector('#avatar-'+id);
 if(matchMedia('(max-width:760px)').matches)$('tier').value='low';
 const renderer=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:true,alpha:false,stencil:true});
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
 const gaussian=createHybridAvatarEngine({scene,renderer});
 const isMobile=matchMedia('(max-width:760px), (pointer:coarse)').matches;
 let sourceAppearance,loadedPair=false,lastGaussReport=0,lastFrameAt=0,fps=0,gaussianFailed=false;
 let avatar,mixer,helper,analysis,imageHash,imageUrl,photo,sidePhoto,sideHash,task,receipt,frame,currentView='front',changed=true,busy=false,exporting=false;
 const initialBounds=new THREE.Box3(new THREE.Vector3(-.4,0,-.15),new THREE.Vector3(.4,1,.15));
 let bounds=initialBounds,closeFace=false,modeAnalyzed;
 const history=createStudioHistory({});
 let edits={colors:{},visibility:{}}, wardrobeLocked=false, clipPaused=false, applyingHistory=false;
 let faceLocked=false,hairLocked=false;
 let detailPhoto, analysisCache, materialOriginals=new WeakMap();
 const sourceLane=openSourceLane();
 let sourceKind='none',committedInput,modelTrace;
 let sourceObservation,tunedAnalysis,fitBefore,fitReport,fitStills=[],fitChoice;
 const recommendationEnv=()=>({coarse:isMobile,cores:navigator.hardwareConcurrency,ram:navigator.deviceMemory,
  width:$('source').naturalWidth,height:$('source').naturalHeight});
 const reportPanel=$('fit-panel'), reportPictures=$('fit-images');
 function describeRecommendation(apply=false){
  const p=recommendAvatar($('purpose').value,recommendationEnv());
  if(apply){
   $('generation-mode').value=p.mode;$('tier').value=p.quality;$('texture-size').value=String(p.textureSize);
   $('triangle-budget').value=String(p.maxTriangles);$('roughness').value=1;$('seed').value=0;
   for(const k of ['face','hair','apparel','body'])$(k+'-quality').value='auto';
   $('color-priority').value='photo';
  }
  const sizes={low:'较轻网格',medium:'中等网格',high:'高细节网格',ultra:'Ultra 实验高预算'};
  text($('recommendation'),(apply?'已应用：':'推荐：')+sizes[p.quality]+' · '+(p.textureSize? p.textureSize+' px 布料纹理':'无额外布纹')+(p.constrained?' · 轻量预算':''));
  const e=recommendationEnv();
  text($('quality-check'),e.width>0&&e.height>0?e.width+' × '+e.height+' px。'+(p.qualityWarnings[0]??'正面、完整轮廓更容易比较。'):'建议选正面、无遮挡、光线均匀的照片。');
  return p;
 }
 function clearFitReport(){
  tunedAnalysis=fitBefore=fitReport=fitChoice=undefined;fitStills=[];
  reportPanel.hidden=true;reportPanel.dataset.fitStatus='idle';reportPictures.hidden=true;
  for(const id of ['fit-before-image','fit-after-image'])$(id).removeAttribute('src');
 }
 function recordFitReport(value,state){
  fitReport=value;reportPanel.hidden=false;reportPanel.dataset.fitStatus=state;
  $('fit-scores').hidden=!(Number.isFinite(value.before)&&Number.isFinite(value.after));
  if(!$('fit-scores').hidden){
   reportPanel.querySelector('[data-fit-before]').textContent=value.before.toFixed(1);
   reportPanel.querySelector('[data-fit-after]').textContent=value.after.toFixed(1);
  }
  const noEvidence=state==='unsupported';
  const words=noEvidence?(value.reason||'这张图没有足够可靠的正面轮廓。保留了当前角色；建议换正面、少遮挡的照片。'):
   state==='reverted'?'已撤回本轮自动调整，保留这份前后记录供对照。':
   state==='improved'?'保留通过局部保护检查的最佳候选。前后模型使用相同的检查镜头；原图姿势未复刻。':
   '本轮没有找到可验证的改进，已保留当前角色。';
  const d=$('fit-dimensions');d.replaceChildren();
  for(const key of ['silhouette','face','hair','clothing','accessories','material','multiview']){
   const v=value.dimensions?.[key];if(!v)continue;
   const dt=document.createElement('dt'),dd=document.createElement('dd');
   dt.textContent=v.label??key;dd.textContent=({measured:'已测量',limited:'证据有限',unmeasured:'未测量',conflict:'有冲突'})[v.status]+(v.basis?' · '+v.basis:'');
   d.append(dt,dd);
  }
  for(const note of (value.warnings??[])){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='注意';dd.textContent=note;d.append(dt,dd);}
  text($('fit-scope'),value.scope||'评分只看可测的正面几何，不是身份相似率；不计背面、材质或侧脸。');
  text($('fit-message'),words+(Number.isInteger(value.bestRound)?' 最佳轮次：'+value.bestRound+'。':''));
 }
 function checkStill(shot){
  const priorPosition=camera.position.clone(), priorTarget=controls.target.clone(), priorGround=ground.position.y;
  const size=renderer.getSize(new THREE.Vector2()), aspect=camera.aspect,ratio=renderer.getPixelRatio();
  const orbit=controls.autoRotate;const oldHelper=helper?.visible;
  const wires=new Set();avatar?.root.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.wireframe){m.wireframe=false;wires.add(m)}});

  if(helper)helper.visible=false;
  controls.autoRotate=false;camera.position.copy(shot.position);controls.target.copy(shot.target);ground.position.y=shot.ground;
  camera.aspect=shot.aspect;camera.updateProjectionMatrix();renderer.setPixelRatio(1);renderer.setSize(shot.width,shot.height,false);
  camera.lookAt(shot.target);camera.updateMatrixWorld(true);
  try{gaussian.update(camera,{mode:'mesh'});renderer.render(scene,camera);return renderer.domElement.toDataURL('image/jpeg',.87);}
  finally{for(const m of wires)m.wireframe=true;controls.autoRotate=orbit;camera.position.copy(priorPosition);controls.target.copy(priorTarget);camera.lookAt(priorTarget);camera.aspect=aspect;camera.updateProjectionMatrix();renderer.setPixelRatio(ratio);renderer.setSize(size.x,size.y,false);ground.position.y=priorGround;if(helper)helper.visible=oldHelper;changed=true;}
 }
 function applyFitStills(){
  reportPictures.hidden=fitStills.length!==2||fitStills.some(u=>!u?.startsWith('data:image/'));
  if(!reportPictures.hidden){$('fit-before-image').src=fitStills[0];$('fit-after-image').src=fitStills[1]}
 }
 const lockParts=new Set(['shirt','pants','shoes','bag','hat']);
 const actionLabels={wave:'挥手',walk:'行走',explain:'讲解',squat:'深蹲',grasp:'抓握','viseme-demo':'口型形变演示（无语音）'};
 const status=(s,error=false)=>{text($('status'),s);$('status').dataset.error=String(error)};
 const ui=()=>{
  const d=currentSourceMatches(analysisCache?.input,captureInput())?analysisCache:null;
  const certified=Boolean(avatar&&modelTrace&&currentSourceMatches(committedInput,captureInput()));
  $('generate').disabled=busy||exporting||!d;
  $('analyze').disabled=busy||exporting||!photo||$('source-mode').value==='model';
  $('analysis-confirm').hidden=!d;
  for(const k of ['confirm-top','confirm-bottom','confirm-bag'])$(k).disabled=busy||exporting;
  root.dataset.analysisReady=String(!!d);
  root.dataset.certifiedModel=String(certified);
  $('cancel').hidden=!busy||!task;
  $('purpose').disabled=busy||exporting;
  $('reset-settings').disabled=busy||exporting;
  $('optimize').disabled=busy||exporting||avatar?.provider!=='identity-cpu-mesh'||!sourceObservation||!certified;
  $('undo-fit').disabled=busy||exporting||!fitBefore||!tunedAnalysis;
  const source=$('source-mode').value;
  $('photo').closest('label').hidden=source==='model';
  for(const slot of root.querySelectorAll('[data-source-slot]'))slot.hidden=slot.dataset.sourceSlot!==source;
  root.querySelector('[data-custom-tiers]').hidden=$('generation-mode').value!=='custom';
  for(const id of ['source-mode','local-glb','facial-detail','generation-mode','color-priority','roughness','texture-size','seed','triangle-budget','face-quality','hair-quality','apparel-quality','body-quality'])$(id).disabled=busy||exporting;
  const edit=!!avatar?.updateOutfit&&!busy&&!exporting;
  for(const id of ['outfit-lock','face-lock','hair-lock','edit-command','edit-apply'])$(id).disabled=!edit;
  const storageAvailable=edit&&!!imageHash;
  $('save-recipe').disabled=!storageAvailable;
  $('load-recipe').disabled=!storageAvailable||!storedRecipe();
  $('undo').disabled=!edit||!history.canUndo;
  $('redo').disabled=!edit||!history.canRedo;
  root.dataset.avatarReady=String(!!avatar);
  root.dataset.studioBusy=String(busy||exporting);refreshLocks();
  $('demo').disabled=busy||exporting;$('hood-demo').disabled=busy||exporting;
  $('side').disabled=busy||exporting||captureInput()?.provider==='g4';
  $('provider').disabled=busy||exporting;
  $('photo').disabled=exporting;
  for(const input of root.querySelectorAll('#avatar-extras input, #avatar-palette input, #avatar-parts input'))input.disabled=busy||exporting;
  $('tier').disabled=busy||exporting;
  $('style').disabled=busy;$('framing').disabled=busy;
  for(const k of ['outfit-top','outfit-bottom','outfit-bag'])$(k).disabled=busy||exporting||!avatar||$('provider').value==='g4'||wardrobeLocked;
  for(const k of ['action','expression','strength','rig','export','jaw','close','compare','wireframe'])$(k).disabled=busy||exporting||!avatar;
  $('receipt').disabled=busy||exporting||!receipt||!certified;
  for(const k of ['gaussian-mode','gaussian-quality','gaussian-export'])$(k).disabled=busy||exporting||!avatar||(!loadedPair&&avatar.provider!=='identity-cpu-mesh');
  $('gaussian-quality').disabled||=loadedPair;
  $('gaussian-mode').disabled||=avatar?.provider==='local-glb';
  $('gaussian-export').disabled||=loadedPair||!certified;
  $('gaussian-import').disabled=busy||exporting;
  $('export').disabled||=loadedPair||!certified;
  if(loadedPair){$('tier').disabled=true;$('compare').disabled=true;$('provider').disabled=true;}
 };
 const hideHelper=()=>{
  if(helper){scene.remove(helper);helper.geometry.dispose();helper.material.dispose();helper=undefined}
 };
 function clearAvatar(){
  gaussian.clear(); hideHelper();mixer?.stopAllAction();
  if(avatar){mixer?.uncacheRoot(avatar.root);scene.remove(avatar.root);disposeAvatar(avatar.root)}
  mixer=avatar=receipt=undefined;committedInput=modelTrace=undefined;materialOriginals=new WeakMap();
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
  const canvas=$('canvas'),w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<24||h<24)return;
  const previous=camera.aspect,next=w/h;
  if(avatar&&Math.abs(next-previous)>.01){
   const fit=bounds.getSize(new THREE.Vector3());
   if(closeFace){const size=avatar.dimensions?.head??fit.y*.33;fit.set(size,size*1.14,size);}
   const scale=aspect=>Math.max(fit.y,fit.x/Math.min(aspect,1.5));
   const delta=camera.position.clone().sub(controls.target);
   if(delta.lengthSq()>1e-9){
    const d=THREE.MathUtils.clamp(delta.length()*scale(next)/scale(previous),controls.minDistance,controls.maxDistance);
    camera.position.copy(controls.target).add(delta.setLength(d));
   }
  }
  renderer.setSize(w,h,false);camera.aspect=next;camera.updateProjectionMatrix();changed=true;
 }
 const ro=new ResizeObserver(resize);ro.observe($('canvas'));
 controls.addEventListener('change',()=>{changed=true});
 function invalidateGaussian(){if(!loadedPair){gaussian.clear();gaussianFailed=false;}changed=true}
 const gaussianQuality=()=>$('gaussian-quality').value;
 const gaussOpts=()=>({
  mode:$('gaussian-mode').value, face:Number($('g-face').value), hair:Number($('g-hair').value),
  clothing:Number($('g-clothing').value), debug:$('g-debug').checked,
  budget:isMobile?12000:gaussianQuality()==='ultra'?140000:gaussianQuality()==='high'?70000:gaussianQuality()==='medium'?36000:16000,
 });
 function ensureGaussian(){
  if(!gaussian.binding && avatar?.provider==='identity-cpu-mesh')gaussian.connect(avatar.root,{quality:gaussianQuality(),appearance:$('color-priority').value==='photo'?sourceAppearance:null,appearanceOptions:{garment:!readOutfit().top&&!edits.colors.shirt,face:!edits.colors.skin,hair:!edits.colors.hair}});
  return gaussian.binding;
 }
 function draw(now=performance.now()){
  frame=requestAnimationFrame(draw);
  const dt=Math.min(.05,clock.getDelta());
  const animate=!!mixer&&!!$('action').value&&!clipPaused;
  if(document.hidden||root.dataset.gaussianDock==='open')return;
  controls.update();
  if(animate)mixer.update(dt);
  if(changed||animate){
   let g;
   try{
    if($('gaussian-mode').value!=='mesh'&&!gaussianFailed)ensureGaussian();
    g=gaussian.update(camera,gaussOpts());
   }catch(e){
    gaussian.clear();gaussianFailed=true;$('gaussian-mode').value='mesh';
    status('已切回网格：'+e.message,true);
   }
   renderer.render(scene,camera);changed=false;
   const active=lastFrameAt>0&&now-lastFrameAt<500;
   fps=active?(.2*(1000/Math.max(1,now-lastFrameAt))+.8*(fps||1000/Math.max(1,now-lastFrameAt))):0;
   lastFrameAt=now;
   if(!animate||now-lastGaussReport>450){
    lastGaussReport=now;
    const out=$('gaussian-stats');
    if(g&&g.mode!=='mesh'){
     out.dataset.submitted=String(g.submitted);out.dataset.count=String(g.count);
     out.dataset.cpuMs=Number(g.ms||0).toFixed(2);out.dataset.generationMs=Number(g.generatedMs||0).toFixed(2);
     out.dataset.fps=fps?fps.toFixed(1):'';out.dataset.instanceBytes=String(g.bytes??0);out.dataset.sourceSamples=String(g.sourceSamples??0);
     text(out,fmt(g.submitted)+'／'+fmt(g.count)+' 高斯 · '+(animate&&fps?fps.toFixed(0)+' FPS':'静帧')+' · '+(Number(g.bytes||0)/1048576).toFixed(2)+' MiB 实例缓冲'+(g.sourceSamples?' · '+fmt(g.sourceSamples)+' 点前视颜色校正':''));
    }else{
     for(const k of Object.keys(out.dataset))if(k!=='gaussianStats')delete out.dataset[k];
     text(out,'网格显示，不消耗高斯绘制预算');
    }
   }
  }
 }
 resize();fl('front');draw();
 for(const id of ['gaussian-mode','gaussian-quality','g-face','g-hair','g-clothing','g-debug'])$(id).addEventListener('input',()=>{
  if(id==='gaussian-quality')invalidateGaussian();
  if(id==='gaussian-mode')gaussianFailed=false;
  changed=true;lastGaussReport=0;
 });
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
  mixer.stopAllAction();clipPaused=false;
  const action=avatar.actions.find(a=>a.name===name);
  if(action)mixer.clipAction(action).reset().play();
  changed=true;
 }
 const list=(id,lines)=>{
  $(id).replaceChildren(...lines.map(s=>{const li=document.createElement('li');text(li,s);return li}));
 };
 function renderEvidence(a){
  const row=a.observations??{};
  const p=a.profile??{},ind=captureInput()?.provider==='independent';
  const g=p.clothing??{};const named={hoodie:'连帽衫',shirt:'衬衫',tee:'T 恤',jacket:'夹克',longSleeve:'长袖上衣',shorts:'短裤',jeans:'牛仔裤',trousers:'长裤',skirt:'裙装'};
  list('observed',[`人物区域：${method[row.mask]??'画幅估计'}`,`有效姿态点 ${row.posePoints??0}，脸部点 ${row.facePoints??0}`,
   '读取可见的颜色与轮廓，输入不会从这里发送。',...(ind?[`衣装候选：${named[g.top]??'不确定'} / ${named[g.bottom]??'不确定'}`, g.bag?'检测到疑似包体或跨身肩带。':'未确认斜挎包。',...Object.entries(p.references??{}).filter(([,v])=>v.status!=='missing').map(([k,v])=>(k==='side'?'侧图':'正面特写')+'：'+(v.status==='applied'?'已采用':'未采用')+' · '+referenceReasonText(v.reason))]:[])]);
  list('inferred',[...new Set([ind?'背面、遮挡区域和衣服内侧按几何规则推断。':'背面、遮挡区域和衣服内侧由 G4 模板补全。',ind?'五官和衣装由新网格生成。不保证还原真人身份、衣服背面或具体材质。':'G4 对照的脸部基础拓扑仍来自旧母版。',...(p.inferred??a.inferred??[]),...(p.warnings??a.warnings??[])])]);
 }
 const currentClip=()=>avatar?.actions.find(a=>a.name===$('action').value);
 const playback={
  getPlayback(){const a=currentClip();const active=a&&mixer?.existingAction(a);return active?{time:active.time,duration:a.duration,paused:clipPaused}:null},
  seek(time){const a=currentClip(),active=a&&mixer?.existingAction(a);if(!active)return;
   clipPaused=true;active.time=THREE.MathUtils.clamp(Number(time)||0,0,Math.max(0,a.duration-1e-6));mixer.update(0);changed=true;
  },
  togglePause(){if(currentClip()){clipPaused=!clipPaused;changed=true}},
  setOrbit(auto){controls.autoRotate=!!auto;controls.autoRotateSpeed=1.25;changed=true}
 };
 const photographMode=()=>$('source-mode').value;
 const readSettings=()=>({
  mode:$('generation-mode').value,style:$('style').value,
  ...Object.fromEntries(['face','hair','apparel','body'].map(k=>[k+'Quality',$('generation-mode').value==='custom'?$(k+'-quality').value:'auto'])),
  textureSize:Number($('texture-size').value),seed:Number($('seed').value),roughness:Number($('roughness').value),maxTriangles:Number($('triangle-budget').value),
 });
 const snapshot=()=>({outfit:['top','bottom','bag'].map(k=>$('outfit-'+k).value),edits:structuredClone(edits),locked:wardrobeLocked,faceLocked,hairLocked,appearance:avatar?.getAppearanceOverrides?.()});
 function recipeKey(){return imageHash?'alan-studio-refinement-v1:'+imageHash:null}
 function storedRecipe(){const key=recipeKey();if(!key)return null;try{return localStorage.getItem(key)}catch{return null}}
 const remember=()=>{if(avatar?.updateOutfit&&!applyingHistory)history.push(snapshot());ui()};
 const refreshLocks=()=>{for(const input of root.querySelectorAll('[data-wardrobe-control]'))input.disabled=wardrobeLocked||busy||exporting};
 function setWardrobeLock(value,record=true){wardrobeLocked=Boolean(value);$('outfit-lock').checked=wardrobeLocked;refreshLocks();if(record)remember();else ui()}
 function partMaterials(part){
  const all=new Set();for(const o of avatar?.parts?.[part]??[])o.traverse(m=>{if(m.isMesh)for(const q of Array.isArray(m.material)?m.material:[m.material])if(q?.color)all.add(q)});
  return all;
 }
 function editColor(part,value){
  for(const m of partMaterials(part))if(!materialOriginals.has(m))materialOriginals.set(m,m.color.clone());
  avatar.setPartColor?.(part,value);
 }
 function restoreHistory(state) {
  if(!avatar?.updateOutfit||!state?.outfit)return;
  applyingHistory=true;
  try{
   if(JSON.stringify(snapshot().outfit)!==JSON.stringify(state.outfit)){
    for(const [i,k] of ['top','bottom','bag'].entries())$('outfit-'+k).value=state.outfit[i];
    avatar.updateOutfit(readOutfit());
   }
   if(state.appearance&&avatar.updateAppearance){
    const old=avatar.getAppearanceOverrides?.()??{};
    if(JSON.stringify(old)!==JSON.stringify(state.appearance))avatar.updateAppearance(state.appearance,{replace:true});
   }
   faceLocked=state.faceLocked??faceLocked;hairLocked=state.hairLocked??hairLocked;
   $('face-lock').checked=faceLocked;$('hair-lock').checked=hairLocked;
   for(const k of Object.keys(labels))for(const material of partMaterials(k)){
    const base=materialOriginals.get(material);if(base)material.color.copy(base);
   }
   edits=structuredClone(state.edits);
   for(const k of Object.keys(parts))if(avatar.parts[k]?.length)avatar.setPartVisible(k,edits.visibility[k]??true);
   for(const [k,v] of Object.entries(edits.colors)) editColor(k,v);
   setWardrobeLock(state.locked,false);renderParts();clearReceipt();invalidateGaussian();
   text($('stats'),fmt(avatar.stats.triangles)+' 三角面 · '+avatar.stats.bones+' 骨骼 · '+avatar.stats.morphs+' 有变形通道');
   status('已恢复这一步的局部编辑。');
  }finally{applyingHistory=false;ui()}
 }
 function renderParts(){
  $('parts').replaceChildren();$('palette').replaceChildren();
  for(const [name,label] of Object.entries(parts)){
   if(!avatar.parts?.[name]?.length)continue;
   const row=document.createElement('label');row.className='av-check';
   const c=document.createElement('input');c.type='checkbox';c.checked=avatar.parts[name].every(m=>m.visible);
   if(lockParts.has(name)){c.dataset.wardrobeControl='';c.disabled=wardrobeLocked;}
   c.addEventListener('change',()=>{if(wardrobeLocked&&lockParts.has(name))return;edits.visibility[name]=c.checked;avatar.setPartVisible(name,c.checked);invalidateGaussian();clearReceipt();remember()});
   row.append(c,document.createTextNode(' '+label));$('parts').append(row);
  }
  for(const [name,label] of Object.entries(labels)){
   const value=edits.colors[name]??analysis?.palette?.[name]??(name==='bag'?(analysis?.profile?.clothing?.bagColor??'#dd7322'):null);
   if(!/^#[a-f0-9]{6}$/i.test(value??''))continue;
   const row=document.createElement('label');row.className='av-check';
   const c=document.createElement('input');c.type='color';c.value=value;c.setAttribute('aria-label',label);
   if(lockParts.has(name)){c.dataset.wardrobeControl='';c.disabled=wardrobeLocked;}
   c.addEventListener('input',()=>{if(wardrobeLocked&&lockParts.has(name))return;edits.colors[name]=c.value;editColor(name,c.value);invalidateGaussian();clearReceipt()});
   c.addEventListener('change',remember);
   row.append(c,document.createTextNode(' '+label));$('palette').append(row);
  }
 }
 function setAvatar(m,preserve=false){
  const action=preserve?$('action').value:'', oldRig=preserve&&$('rig').checked;
  const clip=avatar?.actions.find(x=>x.name===action);
  const t=clip?mixer.existingAction(clip)?.time??0:0;
  const view=camera.position.clone(),target=controls.target.clone();
  clearAvatar();avatar=m;scene.add(avatar.root);gaussianFailed=false;
  if(m.provider!=='identity-cpu-mesh' && m.provider!=='gaussian-pair')$('gaussian-mode').value='mesh';
  avatar.root.updateMatrixWorld(true);
  bounds=new THREE.Box3().setFromObject(m.root);
  if(bounds.isEmpty())bounds=initialBounds;
  ground.position.y=bounds.min.y-.006;
  mixer=new THREE.AnimationMixer(m.root);
  $('expression').querySelector('[value=source]').disabled=m.provider!=='identity-cpu-mesh';
  if($('expression').value==='source'&&m.provider!=='identity-cpu-mesh')$('expression').value='neutral';
  $('action').replaceChildren(new Option('T 姿检查',''),...m.actions.map(a=>new Option(actionLabels[a.name]??a.name,a.name)));
  $('rig').checked=false;$('wireframe').checked=false;$('empty').hidden=true;
  text($('stats'),`${fmt(m.stats.triangles)} 三角面 · ${m.stats.bones} 骨骼 · ${m.stats.morphs} 有变形通道`);
  for(const [name,visible] of Object.entries(edits.visibility))if(m.parts[name]?.length)m.setPartVisible(name,visible);
  for(const [name,color] of Object.entries(edits.colors))editColor(name,color);
  renderParts();
  if(preserve){camera.position.copy(view);controls.target.copy(target);controls.update()}else fl(currentView);
  if(oldRig){$('rig').checked=true;$('rig').dispatchEvent(new Event('change'))}
  face();
  if(action&&m.actions.some(x=>x.name===action)){$('action').value=action;play(action);mixer.update(t)}
  if(!preserve&&m.updateOutfit)history.reset(snapshot());
  const actual=m.settings;
  text($('effective-settings'),actual?('已应用 · '+m.quality+' · '+fmt(m.stats.triangles)+' 三角面 · '+(actual.textureSize?actual.textureSize+' px 衣料贴图':'无额外贴图')+' · '+actual.mode+(actual.maxTriangles?' · 三角面预算 '+fmt(actual.maxTriangles)+(actual.budgetMet?' 已满足':' 未达到（可放宽预算，或让固定部件跟随推荐）'):'') ):'已载入现有角色，未重新生成几何。');
  $('effective-settings').dataset.settings=actual?JSON.stringify(actual):'';
 }
 const readOutfit=()=>Object.fromEntries(['top','bottom','bag'].map(k=>[k,$('outfit-'+k).value]).filter(([,v])=>v&&v!=='auto').map(([k,v])=>[k,k==='bag'?v==='on':v]));
 const usePhotoRoutes=()=>photographMode()!=='model';
 function captureInput(){
  if(!photo||!usePhotoRoutes())return null;
  const provider=root.dataset.mode==='simple'?'independent':$('provider').value,sty=$('style').value;
  return {epoch:sourceLane.epoch,photo,provider,
   style:sty==='anime'?'cartoon':sty==='realistic'?'real':sty,framing:$('framing').value,
   side:provider==='independent'&&photographMode()==='multi'?sidePhoto:undefined,
   detail:provider==='independent'&&photographMode()==='multi'?detailPhoto:undefined};
 }
 function beginTask(kind){
  task?.abort();const ticket=sourceLane.job(kind);const local=ticket.controller;
  local.ticket=ticket;task=local;busy=true;ui();return local;
 }
 function ownsSource(local,input){
  return task===local&&sourceLane.owns(local.ticket)&&(!input||currentSourceMatches(input,captureInput()));
 }
 function setSourceOrigin(kind){
  sourceKind=kind;
  const field=$('source-origin');field.dataset.sourceKind=kind;
  text(field,({sample:'内置样图 · 固定参考，不是已有模型',photo:'本机上传 · 当前这一张图片',import:'本机已有角色 · 未执行图片生成',none:'尚未选择图片'})[kind]);
 }
 const garmentNames={hoodie:'连帽长袖',shirt:'衬衫',tee:'短袖',longSleeve:'普通长袖',jacket:'夹克',
 jeans:'牛仔长裤',trousers:'普通长裤','long-pants':'长裤',shorts:'短裤',skirt:'裙子',crossbody:'斜挎包',present:'有挎包',absent:'未见挎包',bag:'挎包',unknown:'未知'};
 const styleNames={chibi:'Q 版',cartoon:'卡通',anime:'动漫',real:'真人比例',realistic:'写实倾向',auto:'自动'};
 function renderDraft(d){
  const P=d.analysis.profile??{}, e=P.clothingEvidence??{}, clothing=P.clothing??{};
  const list=$('recognized');list.replaceChildren();
  const add=(k,v)=>{const t=document.createElement('dt'),b=document.createElement('dd');t.textContent=k;b.textContent=v;list.append(t,b)};
  const describe=k=>{
   const entry=e[k], value=entry?.category;
   if(entry?.status==='observed'&&value&&value!=='unknown')return garmentNames[value]??'检测到局部线索';
   if(entry?.status==='unavailable'||!entry)return '未知 · 无足够可见证据';
   if(value&&value!=='unknown')return '不确定 · '+(garmentNames[value]??'可手动确认');
   return '未知 · 可手动指定';
  };
  add('拍摄范围',({full:'全身',partial:'半身',portrait:'头像'})[d.analysis.framing]??'未知');
  add('人物比例',styleNames[d.analysis.style]??'未知');
  add('头发',P.hair&&Number.isFinite(P.hair.fringe)?'可见前额线索 · 背面未知':'未知');
  add('上衣',describe('top'));add('下装',describe('bottom'));add('挎包',describe('bag'));
  const palette=Object.entries(d.analysis.palette??{}).filter(([k,v])=>['shirt','pants'].includes(k)&&/^#[0-9a-f]{6}$/i.test(v));
  if(palette.length){
   const dt=document.createElement('dt'), dd=document.createElement('dd');dt.textContent='可见色线索';
   for(const [k,v] of palette){const sw=document.createElement('span');sw.style.backgroundColor=v;sw.className='av-swatch';sw.setAttribute('aria-label',(k==='shirt'?'上衣':'裤子')+' '+v);sw.title=sw.getAttribute('aria-label');dd.append(sw);}
   list.append(dt,dd);
  }
  text($('analysis-caution'),d.input.provider==='g4'?'G4 对照是历史母版拟合，不是独立重建。':
   nativeGaussian?'这些是由颜色和轮廓推测的服装预设，不是服装语义识别。请先确认上衣和下装；保留建议不会还原原图衣型、褶皱或配饰。':
    '不确定时可手动指定。保持系统建议会用参数化候选补齐；不可见后背、缝线和图案不作还原承诺。');
  $('analysis-confirm').dataset.inputSha=d.hash;
 }
 function readConfirmed(){
  const out={};
  for(const key of ['top','bottom','bag']){
   const v=$('confirm-'+key).value;
   if(v!=='auto')out[key]=key==='bag'?v==='on':v;
  }
  return out;
 }
 async function analyzeCurrent(){
  if(!photo||exporting||!usePhotoRoutes())return;
  const input=captureInput();
  if(!validPhoto(input.photo)){status('请选择不超过 20 MiB 的 JPG、PNG 或 WebP 图片。',true);return}
  const local=beginTask('analyze');
  const onStage=s=>{if(ownsSource(local,input))status(s+'…')};
  try{
   if(currentSourceMatches(analysisCache?.input,input)){
    renderDraft(analysisCache);status('当前原图已分析。核对识别结果后生成。');return;
   }
   onStage('正在本机解码并分析当前原图');
   await tick();local.signal.throwIfAborted();
   let appearance,observation;
   const analyze=input.provider==='g4'?analyzeImageFile:analyzeIdentityFile;
   const value=await analyze(input.photo,{style:input.style,framing:input.framing,sideFile:input.side,faceDetailFile:input.detail,onProgress:onStage,signal:local.signal,
    onAppearance:x=>{appearance=x},onObservation:x=>{observation=x}});
   local.signal.throwIfAborted();
   const [hash,backup,detailHash,analysisSha256]=await Promise.all([
    input.photo.arrayBuffer().then(sha256),input.side?.arrayBuffer().then(sha256),input.detail?.arrayBuffer().then(sha256),snapshotSha256(value)
   ]);
   if(!ownsSource(local,input))return;
   analysisCache={input,analysis:value,appearance,observation,hash,sideHash:backup,detailHash,analysisSha256,kind:sourceKind};
   renderDraft(analysisCache);
   if(!avatar)renderEvidence(value);
   status('已分析当前原图。请核对上衣、下装和挎包，再点击「确认并生成角色」。');
  }catch(e){if(ownsSource(local,input)){analysisCache=undefined;status(e.message??'无法分析当前图片。',true)}}
  finally{if(task===local){task=undefined;busy=false;ui()}}
 }
 async function generate(){
  const input=captureInput(),d=analysisCache;
  if(busy||exporting||!input||!currentSourceMatches(d?.input,input))return;
  const previous=currentSourceMatches(committedInput,input), first=!avatar;
  if(root.dataset.mode==='simple'&&input.provider==='independent')describeRecommendation(true);
  const prefs=readSettings(),selected=readConfirmed();
  const requestedTier=$('tier').value,quality=input.provider==='g4'&&requestedTier==='ultra'?'high':requestedTier;
  const local=beginTask('generate');let m;
  try{
   status('正在从确认过的原图生成新网格…');
   await tick();local.signal.throwIfAborted();
   const settingsSha256=await snapshotSha256({provider:input.provider,quality,settings:prefs,confirmed:selected});
   const model=input.provider==='g4'?provider:independent;
   m=await model.generate(d.analysis,{quality,settings:prefs,signal:local.signal,onStage:s=>{if(ownsSource(local,input))status(s+'…')},outfitOverrides:selected});
   if(!ownsSource(local,input))return;
   const actualSettingsSha256=await snapshotSha256(m.settings??{quality});
   if(!ownsSource(local,input))return;
   clearFitReport();
   // Only now do both the model and its analysis become visible/exportable.
   analysis=d.analysis;imageHash=d.hash;sideHash=d.sideHash;sourceAppearance=d.appearance;sourceObservation=d.observation;
   loadedPair=false;
   for(const key of ['top','bottom','bag'])$('outfit-'+key).value=$('confirm-'+key).value;
   setAvatar(m,previous&&!first);m=undefined;
   committedInput=input;
   modelTrace={sourceKind:d.kind,jobId:local.ticket.id,inputSha256:d.hash,sideSha256:d.sideHash??null,detailSha256:d.detailHash??null,
    analysisSha256:d.analysisSha256,settingsSha256,actualSettingsSha256,provider:input.provider,confirmed:selected};
   if(!ownsSource(local,input))return;
   renderEvidence(analysis);
   if(first){$('source-large').hidden=false;$('source-large').parentNode.classList.add('compare');$('compare').setAttribute('aria-pressed','true');}
   status(input.provider==='g4'?'历史 G4 母版对照已生成，不是独立网格重建。':'角色已生成，当前视口和导出共用同一个模型。');
  }catch(e){if(ownsSource(local,input))status(e.message??'无法生成。旧角色的来源记录未改动。',true);}
  finally{if(m)disposeAvatar(m.root);if(task===local){task=undefined;busy=false;ui()}}
 }
 const save=(name,data,mime)=>{
  const url=URL.createObjectURL(new Blob([data],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),45000);
 };
 async function optimizeCurrent(){
  if(busy||exporting||avatar?.provider!=='identity-cpu-mesh'||!sourceObservation||!analysis||!modelTrace||!currentSourceMatches(committedInput,captureInput()))return;
  const manual=avatar.getAppearanceOverrides?.()??{};
  const directGeometry=Object.keys(manual.face??{}).length+Object.keys(manual.hair??{}).length+
   Object.keys(manual.clothing??{}).filter(k=>!['top','bottom','bag'].includes(k)).length;
  if(directGeometry){status('保留了手动几何调整。要做自动相似度比较，请先撤销本轮五官、发型或裤腿的手动调整。',true);return;}
  const previous=analysis, original=avatar, preferences=avatar.settings??readSettings(), quality=avatar.quality;
  const frameSize=renderer.getSize(new THREE.Vector2());
  const photoScale=Math.min(1,600/Math.max(frameSize.x,frameSize.y));
  const shot={position:camera.position.clone(),target:controls.target.clone(),ground:ground.position.y,aspect:camera.aspect,width:Math.max(2,Math.round(photoScale*frameSize.x)),height:Math.max(2,Math.round(photoScale*frameSize.y))};
  status('开始比较可见轮廓，准备同机位实渲染…');
  const wasPaused=clipPaused;
  const local=new AbortController();local.restorePause=wasPaused;task=local;busy=true;clipPaused=true;root.dataset.fitBusy='true';ui();
  let pending;
  try {
   await tick();local.signal.throwIfAborted();
   const before=checkStill(shot);
   await tick();local.signal.throwIfAborted();
   const began=performance.now();
   const reportResult=await refineIdentity(THREE,previous,{
    observation:sourceObservation,quality,settings:preferences,outfitOverrides:readOutfit(),
    locks:{outfit:wardrobeLocked,body:wardrobeLocked,face:faceLocked,hair:hairLocked},visibility:edits.visibility,signal:local.signal,iterations:isMobile?2:3,
    onProgress:step=>{if(task===local)status('正在重渲染并比较可见轮廓 · '+(step.round??0)+'／'+(step.total??(isMobile?2:3))+'…')},
   });
   local.signal.throwIfAborted();
   if(task!==local||avatar!==original)return;
   const report=reportResult.report;
   if(report)report.elapsedMs=Math.round(performance.now()-began);
   if(!report?.supported){fitStills=[];applyFitStills();recordFitReport(report??{},'unsupported');status('保留了当前角色，未给这张图生成分数。');return}
   if(!(Number.isFinite(report.before)&&Number.isFinite(report.after)))throw Error('本轮没有成对的轮廓测量。');
   if(report.after>report.before+1e-4&&reportResult.analysis){
    pending=await independent.generate(reportResult.analysis,{quality,settings:preferences,outfitOverrides:readOutfit(),signal:local.signal});
    local.signal.throwIfAborted();
    if(task!==local||avatar!==original)return;
    fitBefore=previous;tunedAnalysis=reportResult.analysis;fitChoice=analysisCache?.a;analysis=tunedAnalysis;
    const trace=modelTrace, madeFrom=committedInput;setAvatar(pending,true);pending=null;committedInput=madeFrom;modelTrace=trace;clipPaused=true;
    fitStills=[before,checkStill(shot)];applyFitStills();recordFitReport(report,'improved');
    status(nativeGaussian?'已保留更接近正面轮廓的规则网格。衣型和材质并未因此得到还原。':'已保留更接近可见轮廓的候选。可继续试动作，或撤回这次调整。');
   }else{
    fitStills=[before,before];applyFitStills();recordFitReport(report,'unchanged');
    status('没有测得可靠改善，原角色不变。');
   }
  }catch(e){if(task===local&&!local.signal.aborted)status(e.message??'无法完成相似度优化。',true)}
  finally{
   if(pending)disposeAvatar(pending.root);
   if(task===local){task=undefined;busy=false;root.dataset.fitBusy='false';clipPaused=wasPaused;changed=true;ui()}
  }
 }
 async function revertFit(){
  if(busy||exporting||!fitBefore||!tunedAnalysis||avatar?.provider!=='identity-cpu-mesh'||!currentSourceMatches(committedInput,captureInput()))return;
  const currentAppearance=avatar.getAppearanceOverrides?.(),wasPaused=clipPaused;
  const local=new AbortController();task=local;busy=true;ui();
  let m;
  try{
   m=await independent.generate(fitBefore,{quality:avatar.quality,settings:avatar.settings??readSettings(),outfitOverrides:readOutfit(),signal:local.signal});
   if(currentAppearance)m.updateAppearance?.(currentAppearance);
   local.signal.throwIfAborted();
   if(task!==local)return;
   analysis=fitBefore;
   tunedAnalysis=analysis===analysisCache?.a?undefined:analysis;
   const trace=modelTrace, madeFrom=committedInput;fitBefore=undefined;setAvatar(m,true);m=undefined;committedInput=madeFrom;modelTrace=trace;clipPaused=wasPaused;
   recordFitReport(fitReport,'reverted');status('已撤回本轮相似度调整。');
  }catch(e){if(task===local&&!local.signal.aborted)status(e.message??'无法恢复。',true)}
  finally{if(m)disposeAvatar(m.root);if(task===local){task=undefined;busy=false;ui()}}
 }
 $('optimize').addEventListener('click',optimizeCurrent);
 $('undo-fit').addEventListener('click',revertFit);
 $('purpose').addEventListener('change',()=>{describeRecommendation(true);ui()});
 $('reset-settings').addEventListener('click',()=>{$('style').value='auto';describeRecommendation(true);status('已恢复所选用途的推荐配置。下次生成时使用。');ui()});
 $('source').addEventListener('load',()=>describeRecommendation(!busy&&root.dataset.mode==='simple'));
 const validPhoto=f=>!!f&&f.size>0&&f.size<=20*1024*1024&&(sourceMime.has(f.type)||/\.(jpe?g|png|webp)$/i.test(f.name));
 function choose(file,kind=file?'photo':'none'){
  sourceLane.replace();setSourceOrigin(kind);
  task?.abort();task=undefined;busy=false;clearFitReport();analysis=imageHash=sourceAppearance=sourceObservation=analysisCache=undefined;loadedPair=false;edits={colors:{},visibility:{}};wardrobeLocked=faceLocked=hairLocked=false;$('outfit-lock').checked=$('face-lock').checked=$('hair-lock').checked=false;clearAvatar();changed=true;
  $('empty').hidden=false;text($('stats'),'等待生成');
  if(imageUrl)URL.revokeObjectURL(imageUrl);
  photo=file;sidePhoto=sideHash=detailPhoto=undefined;$('side').value='';$('facial-detail').value='';$('jaw').value=0;
  for(const k of ['outfit-top','outfit-bottom','outfit-bag','confirm-top','confirm-bottom','confirm-bag'])$(k).value='auto';
  $('analysis-confirm').removeAttribute('data-input-sha');$('recognized').replaceChildren();
  imageUrl=file?URL.createObjectURL(file):undefined;
  if(imageUrl)$('source').src=imageUrl;
  else $('source').removeAttribute('src');
  $('reference').hidden=!imageUrl;
  const shown=$('source-large').querySelector('img');
  if(imageUrl)shown.src=imageUrl;else shown.removeAttribute('src');
  $('source-large').hidden=true;$('source-large').parentNode.classList.remove('compare');$('compare').setAttribute('aria-pressed','false');
  status(file?'图片已选，请先点击「分析原图」。':'等待选择图片。');ui()
 }
 $('photo').addEventListener('change',e=>{
  const f=e.target.files[0];e.target.value='';if(!f||exporting)return;
  $('source-mode').value='single';
  if(sourceKind==='sample'||sourceKind==='import'){$('style').value='auto';$('framing').value='auto';$('provider').value='independent';}
  if(!validPhoto(f)){choose(undefined);status('请选择不超过 20 MiB 的 JPG、PNG 或 WebP 图片。',true);return;}
  choose(f,'photo');
 });
 const demo=async name=>{
  if(exporting)return;
  choose(undefined,'none');const local=beginTask('sample');
  try{
   status('正在读取固定的内置参考图，不加载任何预制模型…');
   const res=await fetch('/demo/'+name+'.webp',{signal:local.signal,mode:'same-origin',credentials:'same-origin',redirect:'error'});
   if(!res.ok||!res.headers.get('content-type')?.includes('image/webp'))throw Error('内置参考图未能读取，请选择本机图片。');
   const f=new File([await res.blob()],name+'.webp',{type:'image/webp'});
   if(!ownsSource(local))return;
   $('photo').value='';$('style').value='chibi';$('framing').value='full';$('source-mode').value='single';$('provider').value='independent';
   choose(f,'sample');await analyzeCurrent();
  }catch(e){if(ownsSource(local))status(e.message,true)}
  finally{if(task===local){task=undefined;busy=false;ui()}}
 };
 $('demo').addEventListener('click',()=>demo('chibi'));
 $('hood-demo').addEventListener('click',()=>demo('synthetic-hood'));
 function invalidateDraft(){
  if(busy||exporting)return;
  analysisCache=undefined;receipt=undefined;
  for(const key of ['confirm-top','confirm-bottom','confirm-bag'])$(key).value='auto';
  if(photo)status('输入设置已更改，请重新分析后生成。');
  ui();
 }
 function referenceChange(e,side){
  const f=e.target.files[0];
  if(f&&!validPhoto(f)){e.target.value='';status('参考图必须是 20 MiB 以内的 JPG、PNG 或 WebP。',true);return;}
  if(side)sidePhoto=f;else detailPhoto=f;
  if(f)$('source-mode').value='multi';
  invalidateDraft();
 }
 $('side').addEventListener('change',e=>referenceChange(e,true));
 $('facial-detail').addEventListener('change',e=>referenceChange(e,false));
 for(const key of ['source-mode','provider','style','framing'])$(key).addEventListener('change',invalidateDraft);
 $('generation-mode').addEventListener('change',ui);
 $('color-priority').addEventListener('change',invalidateGaussian);
 $('cancel').addEventListener('click',()=>{if(task){task.abort();if(typeof task.restorePause==='boolean')clipPaused=task.restorePause;task=undefined;busy=false;root.dataset.fitBusy='false';changed=true;status(avatar?'任务已取消，已提交的角色保持不变。':'任务已取消，不会显示未完成的角色。');ui()}});
 $('outfit-lock').addEventListener('change',e=>setWardrobeLock(e.target.checked));
 $('face-lock').addEventListener('change',e=>{faceLocked=e.target.checked;remember()});
 $('hair-lock').addEventListener('change',e=>{hairLocked=e.target.checked;remember()});

 $('save-recipe').addEventListener('click',()=>{
  if(!avatar?.updateOutfit||!recipeKey())return;
  try{localStorage.setItem(recipeKey(),JSON.stringify(normalizeStudioRecipe(snapshot())));status('已在本机保存服装、颜色和显隐方案，不保存原图。');ui()}
  catch{status('当前浏览器未开放持久化存储。',true)}
 });
 $('load-recipe').addEventListener('click',()=>{
  if(!avatar?.updateOutfit||!storedRecipe())return;
  try{restoreHistory(normalizeStudioRecipe(JSON.parse(storedRecipe())));remember();status('已恢复当前图片的本机修改方案。')}
  catch(e){status(e.message??'无法恢复本机方案。',true)}
 });
 $('undo').addEventListener('click',()=>restoreHistory(history.undo()));
 $('redo').addEventListener('click',()=>restoreHistory(history.redo()));
 $('edit-apply').addEventListener('click',()=>{
  if(!avatar?.updateOutfit||busy||exporting)return;
  try {
   const parsed=parseFidelityEdit($('edit-command').value,avatar.inspectAppearance?.()??analysis?.profile);
   if(parsed){
    if(parsed.scope==='fit'){void optimizeCurrent();return}
    if((wardrobeLocked&&['clothing','restore-shirt'].includes(parsed.scope))||(faceLocked&&parsed.scope==='face')||(hairLocked&&parsed.scope==='hair'))
     throw Error('该部件已锁定。先解锁，再应用局部修改。');
    if(parsed.scope==='restore-shirt'){
     if(!analysis?.palette?.shirt)throw Error('原图未提供可靠的上衣颜色。');
     for(const m of partMaterials('shirt')){const v=materialOriginals.get(m);if(v)m.color.copy(v)}
     delete edits.colors.shirt;renderParts();
    }else{
     if(!avatar.updateAppearance)throw Error('当前模型不支持可编辑的局部网格。');
     avatar.updateAppearance(parsed.patch);
     changed=true;renderParts();
    }
    invalidateGaussian();clearReceipt();remember();status('已'+parsed.label+'，其他部件和当前动作保留。');return;
   }
   const c=parseStudioEdit($('edit-command').value);
   if(c.channel==='outfitLock'){setWardrobeLock(c.value);status(c.value?'服装已锁定。':'服装已解锁。');return}
   if(wardrobeLocked&&(c.channel==='outfit'||lockParts.has(c.part)))throw Error('服装已锁定。先解锁，再修改这个部件。');
   if(c.channel==='outfit'){$('outfit-'+c.part).value=c.value;$('outfit-'+c.part).dispatchEvent(new Event('change'));return}
   if(!avatar.parts[c.part]?.length)throw Error('当前角色没有这个部件。');
   avatar.setPartVisible(c.part,c.value);edits.visibility[c.part]=c.value;renderParts();invalidateGaussian();clearReceipt();remember();status('只修改了选中的部件。');
  }catch(e){status(e.message,true)}
 });
 $('tier').addEventListener('change',ui);
 $('analyze').addEventListener('click',analyzeCurrent);
 for(const id of ['outfit-top','outfit-bottom','outfit-bag'])$(id).addEventListener('change',()=>{
  if(!avatar?.updateOutfit||busy||exporting||wardrobeLocked)return;
  try{
   avatar.updateOutfit(readOutfit());
   for(const [name,color] of Object.entries(edits.colors))if(['shirt','pants','bag'].includes(name))editColor(name,color);
   text($('stats'),fmt(avatar.stats.triangles)+' 三角面 · '+avatar.stats.bones+' 骨骼 · '+avatar.stats.morphs+' 有变形通道');
   renderParts();clearReceipt();invalidateGaussian();remember();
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
 $('wireframe').addEventListener('change',e=>{
  const on=e.target.checked;
  avatar?.root.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m&&'wireframe' in m)m.wireframe=on});
  if(on)$('gaussian-mode').value='mesh';
  changed=true;
 });
 $('rig').addEventListener('change',()=>{
  hideHelper();
  if($('rig').checked&&avatar){helper=new THREE.SkeletonHelper(avatar.root);helper.material.depthTest=false;helper.renderOrder=5;scene.add(helper)}
  changed=true;
 });
 $('export').addEventListener('click',async()=>{
  if(!avatar||exporting||busy||!modelTrace||!currentSourceMatches(committedInput,captureInput()))return;
  exporting=true;ui();const exported=avatar,choice=$('action').value;
  try{
   status('打包 GLB 并本机回读校验…');play('');await tick();
   const exp=exported.provider==='identity-cpu-mesh'?exportIdentityAvatar:exportAvatar;
   const result=await exp(exported,{analysis,imageSha256:imageHash,sideImageSha256:sideHash});
   result.receipt.inputTrace=await exportInputTrace(result.bytes,{...modelTrace,exportedAnalysisSha256:await snapshotSha256(analysis)},
    {receipt:result.receipt,appearance:exported.getAppearanceOverrides?.(),visibleParts:edits.visibility,draftEdits:edits.colors});
   if(fitReport?.supported)result.receipt.visibleFidelity={...fitReport,active:!!tunedAnalysis};
   save(exported.provider==='identity-cpu-mesh'?'Alan-V2.5-identity.glb':'Alan-G4-fitted.glb',result.bytes,'model/gltf-binary');receipt=result.receipt;
   status('GLB 已导出当前可见服装，回读确认蒙皮、表情和动作。验收记录可单独下载。');
  }catch(e){status(e.message??'无法导出。',true)}
  finally{exporting=false;if(avatar===exported)play(choice);ui()}
 });
 $('gaussian-export').addEventListener('click',async()=>{
  if(!avatar||exporting||busy||loadedPair||!modelTrace||!currentSourceMatches(committedInput,captureInput()))return;
  exporting=true;ui();const original=avatar,choice=$('action').value;
  try{
   status('校验 GLB 与高斯绑定是否可以一起重开…');play('');await tick();
   const surface=ensureGaussian();
   if(!surface)throw Error('没有可导出的网格绑定。');
   const result=await exportIdentityAvatar(original,{analysis,imageSha256:imageHash,sideImageSha256:sideHash});
   result.receipt.inputTrace=await exportInputTrace(result.bytes,{...modelTrace,exportedAnalysisSha256:await snapshotSha256(analysis)},
    {receipt:result.receipt,appearance:original.getAppearanceOverrides?.(),visibleParts:edits.visibility,draftEdits:edits.colors});
   if(fitReport?.supported)result.receipt.visibleFidelity={...fitReport,active:!!tunedAnalysis};
   const zip=await createGaussianPackage(result.bytes,surface.encode(),{count:surface.count,quality:gaussianQuality()});
   const check=await loadGaussianPackage(zip);
   check.binding.dispose();disposeAvatar(check.root);
   save('Alan-V2.5-gaussian.zip',zip,'application/zip');receipt=result.receipt;
   status('GLB 与高斯包已导出，本机回读通过。原图未打包。');
  }catch(e){status(e.message??'无法导出高斯包。',true)}
  finally{exporting=false;if(avatar===original)play(choice);ui()}
 });
 const faceAdapter=pkg=>{
  const bones=new Map(), faceMeshes=[];
  pkg.root.traverse(o=>{if(o.isBone)bones.set(o.name,o);if(o.isMesh&&o.morphTargetDictionary)faceMeshes.push(o)});
  return {bones,parts:{},setExpression(weights){for(const m of faceMeshes)for(const [name,value] of Object.entries(weights)){
   const i=m.morphTargetDictionary[name];if(i!==undefined)m.morphTargetInfluences[i]=value;
  }}};
 };
 $('local-glb').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';
  if(!f||busy||exporting)return;
  if(!/\.glb$/i.test(f.name)||f.size>24*1024*1024){status('请选择不超过 24 MiB 的兼容 GLB。',true);return}
  const local=beginTask('import');let pkg,adopted=false;
  try{
   status('校验本地 GLB 的骨骼与面部通道…');pkg=await inspectLocalStudioGLB(await f.arrayBuffer());
   if(!ownsSource(local)){disposeAvatar(pkg.root);return;}
   choose(undefined,'import');loadedPair=true;setAvatar({...pkg,...faceAdapter(pkg),provider:'local-glb'});adopted=true;
   $('source-mode').value='model';$('gaussian-mode').value='mesh';status('GLB 已从本机读取。可试播动作、查看骨骼或调整表情。');
  }catch(e){if(pkg&&!adopted)disposeAvatar(pkg.root);if(ownsSource(local)||adopted)status(e.message??'无法打开兼容 GLB。',true)}
  finally{if(task===local){task=undefined;busy=false}ui()}
 });
 $('gaussian-import').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';
  if(!f||busy||exporting)return;
  if(f.size>MAX_GAUSSIAN_ZIP_BYTES){status('请选择合规的 V2.2 高斯 ZIP 包。',true);return}
  const local=beginTask('import');
  let pkg,adopted=false;
  try{
   status('校验并加载本地高斯包…');await tick();
   pkg=await loadGaussianPackage(await f.arrayBuffer());
   if(!ownsSource(local)){pkg.binding.dispose();disposeAvatar(pkg.root);return;}
   const bones=new Map(), faceMeshes=[];
   pkg.root.traverse(o=>{if(o.isBone)bones.set(o.name,o);if(o.isMesh&&o.morphTargetDictionary)faceMeshes.push(o)});
   choose(undefined,'import');loadedPair=true;
   setAvatar({...pkg, provider:'gaussian-pair', quality:pkg.manifest.quality, bones, parts:{},
    setExpression(weights){for(const m of faceMeshes)for(const [n,v] of Object.entries(weights)){
     const i=m.morphTargetDictionary[n];if(i!==undefined)m.morphTargetInfluences[i]=v;
    }}
   });
   adopted=true;
   $('gaussian-quality').value=pkg.manifest.quality;
   gaussian.connect(pkg.root,{existingBinding:pkg.binding});
   $('gaussian-mode').value='hybrid';changed=true;
   status('高斯包已从本机打开，可复查绑定、动作与表情。不包含原图。');
  }catch(e){
   if(pkg&&!adopted){pkg.binding.dispose();disposeAvatar(pkg.root)}
   if(adopted){$('gaussian-mode').value='mesh';changed=true}
   if(ownsSource(local)||adopted)status(e.message??'无法打开高斯包。',true)
  }finally{if(task===local){task=undefined;busy=false}ui()}
 });
 $('receipt').addEventListener('click',()=>{if(receipt)save(avatar?.provider==='identity-cpu-mesh'?'Alan-V2.5-identity.receipt.json':'Alan-G4-fitted.receipt.json',JSON.stringify(receipt,null,2)+'\n','application/json')});
 addEventListener('pagehide',e=>{
  if(e.persisted)return;task?.abort();cancelAnimationFrame(frame);ro.disconnect();clearAvatar();
  if(imageUrl)URL.revokeObjectURL(imageUrl);controls.dispose();ground.geometry.dispose();ground.material.dispose();env.dispose();renderer.dispose();
 },{once:true});
 describeRecommendation(true);ui();
 const unified=import.meta.env.VITE_ALAN_UNIFIED_V51==='1';
 const nativeGaussian=unified&&import.meta.env.VITE_ALAN_GAUSSIAN_V53==='1';
 const workflow=mountStudioWorkflow(root,{...playback,stayOnGenerate:unified,staticGaussian:nativeGaussian});
 if(unified){
  mountUnifiedV51(root,{nativeGaussian});
  if(nativeGaussian)mountNativeGaussianV53(root,workflow);
 }
 const modeObserver=new MutationObserver(ui);modeObserver.observe(root,{attributes:true,attributeFilter:['data-mode']});
 addEventListener('pagehide',e=>{if(!e.persisted)modeObserver.disconnect()},{once:true});
}
