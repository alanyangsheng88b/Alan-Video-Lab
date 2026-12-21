import {mediaInsertState,mediaStateMessage,watchMediaInsertState,bindMediaInsertCard} from './media-insert-readiness.mjs';
import {planMotionLayerFade,canPlanMotionLayerFade} from './motion-layer-fade.mjs';
import {nativeMotionAppendPlan} from './one-pro-character-motion.mjs';
import {readOneNativeCap,planOneNativeCap} from './one-pro-character-cap.mjs';
import {readOneNativeFootwear,planOneNativeFootwear} from './one-pro-character-footwear.mjs';
import {lastRenderFrameTime} from './browser-export-plan.mjs';
import {sceneTransformVector} from './one-three-transform.mjs';
import {createCloudActorWriteGate,nativeTierReadback} from './one-pro-character-tiers.mjs';
import {planPrecisionTrim} from './precision-trim.mjs';
import {canNudgePaintedPresenter,nudgePresenterPlacement,adjustPresenterFraming} from './presenter-placement.mjs';
import {appendElectronicsSpecimen} from './electronics-compose.mjs';
import {mountElectronicsShelf} from './electronics-shelf.js';
import {appendAssetPreview,claudeEditorEnabled,installClaudeMainEditor} from './claude-main-editor.js';
import {mountClaudeMediaLibrary} from './claude-media-library.js';
import {TRACK_VIEW,installTimelineMenu} from './semantic-timeline.js';
import {overlappingTimelineClips,overlapClipLabel} from './timeline-overlaps.mjs';
import {candidateTrackView,installCandidateTimeline} from './claude-timeline.js';
import {installBuildVersionDialog} from './build-version-dialog.js';
import {stagePerformance} from './performance-director.mjs';
import {previewStamp,previewIsCurrent,previewTicket,shouldScheduleInitialPreview} from './preview-frame.mjs';
import {planFrameLayers} from './frame-layer-plan.mjs';
import {sampleGeneratedActorLayer,sceneFrameIR} from './presenter-frame-sample.mjs';
import {PROJECT_SCHEMA,prepareEditableProject,createProjectExport,matchMediaFile} from './project-document.mjs';
import {reviewCadHandoff} from './cad-lineage-review.mjs';
import {hydrateLocalRenderPicture} from './local-render-media-bridge.mjs';
import nativeVoiceSource from './assets/native-motion-gan.mp3?inline';
import {drawMotion} from './alan-motion.mjs';
import {createMotionScene,readMotionExample,placementForMotionExample,featuredMotionLayout,motionPcm,nativeVoiceAsset} from './motion-studio-project.mjs';
import {installNativeMotionShelf,pickNativeMotionLayer,selectNativeMotionLayer,renderNativeMotionInspector} from './native-motion-ui.js';
import {isMotionTextLayer,withMotionLayerTitle} from './motion-layer-title.mjs';
import {prepareMotionText} from './native-motion-fonts.js';
import {createCharacterTiers} from './character-tiers.mjs';
import {installCharacterStudio} from './character-studio.js';
import {installOneMobile} from './one-mobile.js';
import {editorRoute,installOneWorkspace} from './one-workspace.js';
import {installOneModules} from './one-modules.js';
import {installOneGuide} from './one-guide.js';
import {installCreationModes} from './one-ai-controls.js';
import {createProductionStudio} from './production-studio.mjs';
import {installProductionWorkspace} from './production-ui.js';
import {connectCatalogRefresh} from './cad-catalog-refresh.mjs';
import {installFaceProWorkspace} from './face-pro-workspace.js';
import {capabilitiesForFace} from './face-pro-commands.mjs';
import './face-pro-entry.css';
import {installMotionLibraryWorkspace} from './motion-library-workspace.js';
import "./motion-library-entry.css";
import {applyCinematicSet,cinematicSets,cinematicSetOf} from './cinematic-sets.mjs';
import {createCinematicQuality} from './cinematic-quality.mjs';
import {naturalPerformanceScene} from './natural-performance.mjs';
import {studioShowcase} from './studio-showcase.mjs';
import {stepScene,readStepInWorker} from './step-import.mjs';
import {cadPartSize,catalogEntry,filterCatalog,translateCADGroup} from './cad-library.mjs';
import {assemblyPartIds} from './cad-assembly.mjs';
import {makeCADThumbnail} from './cad-thumbnail.js';
import {listCAD,putCAD,deleteCAD,addPortableCAD} from './storage';
import {exportCadPortable,importCadPortable,CAD_PORTABLE_MAX_BYTES} from './cad-portable.mjs';
import {importCAD} from './cad-import.js';
import {createScultaSceneAdapter} from './sculta-scene.mjs';
import {importTexture,MAP_TYPES} from './texture-pro.js';
import {MAX_TEXTURE_EDGE,SCENE_TEXTURE_BYTES,textureBytes} from './texture-budget.mjs';
import {assemblyTracks,cameraMove} from './assembly-pro.mjs';
import {packageShowcase} from './package-showcase.mjs';
import {lightGains} from './cinematic-grades.mjs';
import {importEnvironment,environmentSource} from './environment-source.js';
import {MATERIALS,qualityStep} from './render-profiles.mjs';
import {componentGraspScene,cadGraspScene} from './component-grasp-scene.mjs';
import {installCameraDirector} from './camera-director-ui.js';
import {installMaterialStudio} from './material-studio-ui.js';
import {meshGraspCandidates} from './component-grasp.mjs';
import {HAND_POSES,HAND_LABELS,HAND_DIGITS,fingerCurl,handChannel} from './natural-motion.mjs';
import './style.css';
import './mobile-studio.css';
import {installReviewMarks} from './review-marks.js';
import {validateMarks} from './review-marks.mjs';
import {installFaceStudio} from './face-studio.js';
let faceStudio,motionLibraryPro,faceProStudio,faceAudition=false,faceAudioKey=null,reviewFaceCamera=false;
import {installMobileStudio} from './mobile-studio.js';
import {version as studioVersion} from '../package.json';
import {tracks,active,localTime,endTime,split,canSplit,clamp,template,recipe,fadeAt} from './core';
import {clipPoint,clipPointerTime,fitTimelineZoom,stepTime,trimDelta,marksAfterMove,marksAfterSplit,duplicateStart,timelineDropStart,resolveClipDrop,canCommitClipMove,shortcut} from './timeline-interaction.mjs';
import {createTimelineFeedback,labelClip,cutPoint} from './timeline-ui.js';
import {makeRuntime,names,overlay} from './scenes';
import sceneSource from './scenes.js?raw';
import {validateScene,sourceModule,sample} from './scene-ir.mjs';
import {planNarration,directorTake,extractTake} from './animation-director.mjs';
import {makeGeneratedRuntime,generatedOverlay} from './generated-runtime.js';
import sarDemo from './sar-demo.json';
import {dynamicsScene} from './dynamics.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {initialMotion,advanceMotion,MOTION_STEP,MAX_TAKE,MOTION_LIBRARY,authorMotion,concatenateMotion,sampleTake,naturalPerformanceTake} from './motion-controller.mjs';
import {ganCinemaProject} from './gan-cinema.mjs';
import {chipFilmProject} from './chip-film.mjs';
import {ELECTRONICS,electronicsScene,classifyTopic} from './electronics-library.mjs';
import {createScienceFilm} from './science-film.mjs';
import {installGuidedScience} from './guided-science-ui.js';
import {installExportControls} from './export-controls.js';
import {installWorkspaceLayoutV3} from './workspace-layout-v3.mjs';
import './workspace-layout-v3.css';
import {usePresenterAsset,presenterAssetRevision,clearPresenterAsset} from './presenter.js';
import {REVIEWED_ACTOR_KEY,verifyReviewedActor,reviewActorSize,isReviewedActorCapable} from './local-reviewed-actor.mjs';
import {cloudActorPreference,configuredDefaultActor,DEFAULT_ACTOR_META,loadCloudActorAvailability,loadCloudReviewedActor,projectCloudActorKey,readCloudActorPreference} from './cloud-reviewed-actor.mjs';
import {createEditCommands} from './edit-commands.mjs';
import {describeFace,parseFaceTrack} from './face-channels.mjs';
import {visemeTimeline,mergeCueKeys} from './facial-rig.mjs';
import {timingTools} from './face-timing-ui.js';
import {mountCueVoice} from './production-cue-ui.js';
import {writeCaption,clearVoicedCaptions,prepareCue,cueBlock,cueVoices,keepVoiceBlock,acknowledgeCue,voiceRetained} from './production-cue.mjs';
import {ganScene,taskText,inspectFrame,rigScene} from './procedural.mjs';
import './inspector.css';
import {createContextInspector} from './production-context-ui.js';
import {saveProject as writeStore,loadProject as readStore} from './storage';
import {sampleWorkspace,playFromGesture,audioClock} from './private-sample.mjs';
import {createSinglePreviewAudio,singlePreviewAudio} from './ordinary-preview-audio.mjs';
import './private-sample.css';
import {installAlpha2Shell} from './alpha2-shell.js';
import {alpha3Entry} from './alpha3-route.mjs';
import {openAlpha3Character} from './alpha3-character.js';
import {mountAlpha3Motion} from './alpha3-motion.js';
import {installAlpha3Catalog} from './alpha3-catalog.js';
import {projectId,projectTitle,recordProject} from './alpha2-project-index.mjs';
import './alpha2-editor.css';
const entryQuery=new URLSearchParams(location.search);
const alpha3=alpha3Entry(location.search);
let documentId=projectId(entryQuery);
let slotKey=documentId?'alan-v2-project:'+documentId:undefined;
// Revisions are local-store metadata, independent of portable JSON.
const knownLocalRevisions=new Map(),observedLocalReads=new WeakMap();
async function readEditorStore(key){
 const scope=!key||key==='current'?slotKey??'current':key;
 const state=await readStore(scope);
 if(scope==='current'||scope.startsWith('alan-v2-project:')){
  if(state&&typeof state==='object')observedLocalReads.set(state,{scope,revision:state.__alanLocalSaveRevision});
  else if(state==null&&!knownLocalRevisions.has(scope))knownLocalRevisions.set(scope,null);
 }
 return state;
}
function rememberHydratedRevision(raw){
 const scope=localSaveScope(),observed=observedLocalReads.get(raw);
 if(observed?.scope===scope)knownLocalRevisions.set(scope,observed.revision);
 else knownLocalRevisions.delete(scope);
}
const packagedEditor=sampleWorkspace({read:readEditorStore,write:(p,key,guard)=>writeStore(p,key??slotKey,guard),loadActor:usePresenterAsset,homeWhenUnspecified:true});
const {saveProject,loadProject}=packagedEditor;
const stagedActorDefault=document.querySelector('meta[name="'+DEFAULT_ACTOR_META+'"]')?.content;
let openingDefaultActor=!packagedEditor.enabled&&stagedActorDefault!==undefined;
const localSaveScope=()=>slotKey??'current';
// The private example and its owner-only default workspace retain their
// earlier separate persistence rules. Native local current and named slots
// use the same small revision guard.
const eligibleLocalScope=scope=>!packagedEditor.example&&
 (scope==='current'?!packagedEditor.enabled:scope.startsWith('alan-v2-project:'));
let initialProjectReady=Promise.resolve(),alpha2Shell=null,openAsNew=false;
const $=id=>document.getElementById(id);
const app=$('app');
const alpha2HomeEntry=entryQuery.get('studio')==='home'||(!entryQuery.has('studio')&&!entryQuery.has('workspace')&&packagedEditor.enabled);
let currentSummaryId=packagedEditor.example?'example':documentId??'current';
const workspaceRoute=editorRoute(location.search,packagedEditor.enabled);
if(workspaceRoute==='native')app.dataset.oneWorkspace='true';
app.innerHTML=`<header><div class="brand" data-testid="studio-brand"><b>A</b><div>大A科普视频工作室<small>ALAN VIDEO LAB · V${studioVersion.replace(/^(\d+\.\d+)\.0-alpha\./,'$1 α ')}</small></div></div><button id="new">新建</button><button id="open">打开</button><button id="save">保存</button><button id="undo">撤销</button><button id="redo">重做</button><select id="ratio"><option>16:9</option><option>4:3</option><option>9:16</option><option>1:1</option></select><select id="frameRate" aria-label="帧率"><option value="30">30 fps</option><option value="60">60 fps</option></select><button id="theme">亮 / 暗</button><select id="quality" aria-label="导出分辨率"><option value="1080">1080P</option><option value="720">720P</option></select><button class="primary" id="export">导出 MP4</button></header>
<main><aside class="library"><h3>素材与场景</h3><input id="search" placeholder="搜索科学动画"><button id="import" class="primary">＋ 导入本地素材</button><input type="file" id="file" multiple accept="video/*,audio/*,image/*" hidden><p class="muted">电子科普模板 · 拖入时间轴</p><div id="templates"></div><h3>本地素材</h3><div id="assets"></div><button id="jsonOut">导出工程 JSON</button><button id="jsonIn">导入工程 JSON</button><input id="jsonFile" type="file" accept=".json" hidden></aside>
<section class="center"><div class="bar"><span>实时预览 / 主时间轴</span><span id="status">就绪</span></div><details id="animationInspector"><summary>走进动画 · 技术拆解</summary><div class="inspect-toolbar"><label>渲染通道 <select id="renderPass"><option value="beauty">最终彩色</option><option value="normal">法线</option><option value="depth">深度</option><option value="id">对象 ID（编码）</option><option value="ink">黑白工程上墨</option><option value="wire">线框</option><option value="lighting">白模光照</option></select></label><button id="orbitReset">重置视角</button><label>水平 <input id="orbitYaw" type="range" min="-3.14" max="3.14" step=".01" value="0"></label><label>俯仰 <input id="orbitPitch" type="range" min="-.9" max=".9" step=".03" value="0"></label><label>距离 <input id="orbitZoom" type="range" min=".5" max="1.8" step=".02" value="1"></label></div><div class="inspect-code"><div><b>01 PERF · 动作与采样</b><pre id="perfCode"></pre></div><div><b>02 INK · 材质 / 通道</b><pre id="materialCode"></pre></div><div><b>03 DATA · 当前帧</b><pre id="frameData"></pre></div></div><small>源码映射，不是逐行执行跟踪；调试通道与视角仅影响预览，不改变导出。对象 ID / 法线 / 深度及上墨使用不透明几何诊断。深度为相机空间线性距离 / far。上墨为法线、深度、对象边界与光照联合计算。</small><div id="frameEvents"></div></details><div class="viewport-tools" role="toolbar" aria-label="三维视口工具"><button id="viewSelect" aria-pressed="true">选择 / 拖动</button><button id="viewOrbit" aria-pressed="false">旋转视角</button><button id="viewReset">重置视角</button><button id="viewMeasure" aria-pressed="false" hidden>两点测距</button><label class="gizmo-snap"><input id="showSkeleton" type="checkbox" checked> 骨骼</label><output id="footSlipStatus" aria-live="off" hidden></output><button id="viewBone" aria-pressed="false">骨骼 FK</button><button id="viewIK" aria-pressed="false">角色 IK</button><button id="ikCapture" hidden>保存姿势</button><button id="viewMove" aria-pressed="false">移动 XYZ</button><button id="viewRotate" aria-pressed="false">旋转</button><button id="viewScale" aria-pressed="false">缩放</button><select id="gizmoSpace" aria-label="变换坐标"><option value="world">世界</option><option value="local">局部</option></select><label class="gizmo-snap"><input id="gizmoSnap" type="checkbox"> 吸附</label><label class="gizmo-snap"><input id="directAutoKey" type="checkbox"> 记录关键帧</label><span id="viewHint">点击或拖动三维对象</span></div><div class="stage"><canvas id="screen" width="1280" height="720"></canvas><div id="previewFailure" class="preview-failure" hidden><p id="previewFailureMessage" role="status"></p><button type="button" id="retryPreview">重试预览</button></div></div><div class="transport"><button id="back">−1 帧</button><button id="play">▶ 播放</button><button id="forward">＋1 帧</button><span id="clock">00:00.00</span><input id="seek" type="range" min="0" max="10" step=".033333" value="0"><button id="full">全屏</button></div></section>
<aside class="assistant"><h3>AI 创作助手</h3><small id="mode">本地模板模式 · 未连接 AI</small><textarea id="prompt" placeholder="生成一个30秒的 MOSFET 科普动画">生成一个10秒的 MOSFET 科普动画</textarea><label>生成方式<select id="provider"><option value="local">本地参数化模板（非 AI）</option><option value="ai">真实 AI · 自由三维场景</option></select></label><button id="rigDemo">机械臂 FK · Scene IR 2.0 示例（非 AI）</button><button id="ikDemo">Two-Bone IK · 动作实验</button><button id="fabrikDemo">FABRIK · 多关节实验</button><button id="xpbdDemo">XPBD · 柔性网格</button><button id="pbdDemo">PBD · 对比实验</button><button id="alanPresenter">大A三维讲解员 · 四肢 IK</button><details id="motionStudio" open><summary>大A角色操控与录制</summary><p class="muted">空工程可直接自由演练，不写入时间轴；按住 WASD 或方向按钮，Shift 奔跑，Z 挥手，句号跳跃。停止后可从主时间轴播放、裁剪或分割。</p><div class="motion-actions"><button id="motionRecord" class="primary">● 开始录制</button><button id="motionStop" disabled>■ 停止</button></div><div id="motionJoystick" class="motion-joystick" role="group" aria-label="二维虚拟摇杆"><span class="stick-cross"></span><span id="motionKnob" class="stick-knob"></span><span class="stick-label">拖动移动</span></div><div class="motion-pad"><button data-motion="up" aria-label="向前">↑</button><button data-motion="left" aria-label="向左">←</button><button data-motion="down" aria-label="向后">↓</button><button data-motion="right" aria-label="向右">→</button></div><div class="motion-actions"><button data-motion="run">按住奔跑</button><button data-action="wave">挥手</button><button data-action="jump">跳跃</button></div><output id="motionStatus" aria-live="polite">自由演练就绪（空工程） · 录制上限 60 秒</output><small>记录位置、朝向、步态相位和动作状态；四肢 IK 回放时重算。非全骨骼动捕。</small></details><button id="alanWalk">大A · 程序化行走</button><button id="alanWave">大A · 挥手</button><button id="ganCinema">载入 GaN 60 秒分镜初稿</button><button id="ganDemo">载入 GaN 30 秒程序化示例（非实时 AI）</button><details id="chatBridge"><summary>免费 Chat / Codex / WorkBuddy 文件协作</summary><p class="muted">不自动调用账号、不使用私有接口。生成任务 → 手动交给客户端 → 导入验证后的 JSON。Codex 本机授权模式：终端运行 npm run ai:codex -- status 或 generate workspace "创作指令"；结果保存至 scenes，再导入。需要主动启动，不保证套餐无限额度。</p><button id="copyTask">复制完整创作任务</button><button id="saveTask">下载创作任务 .txt</button><textarea id="chatResult" placeholder="粘贴 Scene IR JSON"></textarea><button id="importChat">验证并插入</button><button id="importChatFile">导入 Scene IR 文件</button><input id="chatFile" type="file" accept=".json,application/json" hidden><button id="repairTask">复制验证错误与修复任务</button></details><button id="sarDemo">载入 SAR ADC 示例（非实时 AI）</button><button id="providerTest">检查本机 Provider 配置</button><button id="generate" class="primary">生成科学动画</button><button id="revise">修改选中动画</button><h3>场景对象编辑</h3><div id="sceneObjects">选择 AI 场景后编辑</div><details><summary>Scene IR / 关键帧 / 科学审查</summary><textarea id="irEditor" spellcheck="false"></textarea><button id="applyIR">验证并应用 Scene IR</button><div id="scienceReview"></div></details><h3>片段属性</h3><div id="properties">选择时间轴片段</div><details><summary>Three.js 场景模块（只读，可复制）</summary><textarea id="source" readonly></textarea></details></aside></main>
<section class="timeline"><div class="bar"><b>多轨时间轴</b><div><button id="addText">＋ 中文标注</button><button id="addSubtitle">＋ 字幕</button><button id="snap" aria-pressed="true">吸附 ✓</button><button id="split">分割</button><button id="duplicate">复制</button><button id="timelineContextMore" type="button" aria-haspopup="menu" disabled>片段更多</button><button id="delete">删除</button><button id="zoomOut">−</button><button id="fitTimeline">适应全片</button><button id="zoomIn">＋</button></div></div><div id="ruler"></div><div id="lanes"></div></section><footer><span>本地素材不上传 · 理想化科学示意</span><span id="notice"></span><button id="cancel" hidden>取消导出</button></footer>`;
let clips=[],selected=null,time=0,playing=false,exporting=false,ratio='16:9',frameRate=30,zoom=28,history=[],future=[],assetMap=new Map(),muted=new Set(),locked=new Set(),abort=null,runtime=null,drawBusy=false,saveTimer,previewError='',snapping=true,dirty=true,generatedRuntime=null,objectId='',generationBusy=false;
let debugPass='beauty',orbit={yaw:0,pitch:0,zoom:1},lastInspector='',chatError='',viewportMode='select',cadPending=null,visibleScene=null,viewGesture=null,gizmoHit=null,ikHit=null,rehearsalPose=null;
const screen=$('screen'),ctx=screen.getContext('2d'),id=()=>crypto.randomUUID();
$('source').value=sceneSource;
const timelineFeedback=createTimelineFeedback();
document.addEventListener('keydown',e=>{
 if(e.target?.closest?.('#characterStudio,#a3Motion,#alpha3Catalog,#a3-draft-confirm,#timelineContextMenu')||app.dataset.a3Special||app.inert||exporting||takeSession||viewGesture)return;
 const action=shortcut(e);
 if(!action)return;
 e.preventDefault();
 if(action==='back'||action==='forward')stepHead((action==='back'?-1:1)*(e.shiftKey?frameRate:1));
 else $(action).click();
});
const say=s=>{$('notice').textContent=s};
let annotations=[],productionPaint=null,oneWorkspace=null,oneExportConsent=null;
const reviewData=()=>annotations.length?{annotations}:{};
// Selection and playhead are memory-only history, never project file fields.
const snap=()=>JSON.stringify({clips,ratio,fps:frameRate,...reviewData(),selected,time,objectId,locks:[...locked],mutes:[...muted]});
function change(fn){if(exporting)return;history.push(snap());if(history.length>50)history.shift();future=[];fn();refresh();scheduleSave()}
function restore(s,save=true){const p=JSON.parse(s);annotations=validateMarks(p.annotations);clips=p.clips;if(clips.some(c=>c.kind==='audio'&&c.asset===nativeVoiceAsset))ensureNativeVoice();ratio=p.ratio;frameRate=p.fps??30;$('frameRate').value=String(frameRate);$('ratio').value=ratio;
 playing=false;time=p.time;selected=p.selected;objectId=p.objectId;
 if(p.locks)locked=new Set(p.locks);if(p.mutes)muted=new Set(p.mutes);
 dimensions(screen);refresh();
 if(save)scheduleSave();else{editEpoch++;clearTimeout(saveTimer);saveTimer=null}
}
let editEpoch=0,projectSequence=0,projectMediaRefs=[];
function scheduleSave(){
 editEpoch++;invalidateCadReview();if(app.dataset.a3Special==='motion')queueMicrotask(()=>alpha2Shell?.refresh());
 clearTimeout(saveTimer);saveTimer=null;
 if(pendingFinalDelete?.scope===localSaveScope()&&!pendingFinalDelete.failed){
  // A quick Undo/Redo (or another edit) supersedes the pending receipt.
  // Queue its ordered snapshot now, not after the ordinary debounce.
  protectFinalDelete(pendingFinalDelete.clip,clips.length>0);
 }else saveTimer=setTimeout(()=>persist().catch(e=>say('自动保存失败：'+e.message)),600);
}
let saveQueue=Promise.resolve(),pendingFinalDelete=null;
function warnPendingFinalDelete(e){e.preventDefault();e.returnValue=''}
function clearFinalDeleteProtection(receipt){
 if(pendingFinalDelete!==receipt)return;
 pendingFinalDelete=null;window.removeEventListener('beforeunload',warnPendingFinalDelete);
}
function protectFinalDelete(clip,restoring=false){
 const receipt={scope:localSaveScope(),clip,clipId:clip.id,epoch:editEpoch,generation:projectSequence};
 pendingFinalDelete=receipt;
 window.addEventListener('beforeunload',warnPendingFinalDelete);
 say(restoring?'正在保存最新工程状态…':'已删除选中片段 · 正在保存到本机…');
 persist().then(()=>{
  if(localSaveScope()===receipt.scope&&editEpoch===receipt.epoch&&!pendingFinalDelete)
   say(restoring?'最新工程状态已保存到本机':'已删除并保存到本机 · 可撤销');
 },e=>{
  receipt.failed=true;
  if(pendingFinalDelete===receipt&&localSaveScope()===receipt.scope&&editEpoch===receipt.epoch)
   say('删除尚未保存：'+e.message);
 });
}
function persist(){clearTimeout(saveTimer);saveTimer=null;
 const scope=localSaveScope(),summaryId=currentSummaryId;
 const protectedDelete=pendingFinalDelete?.scope===scope?pendingFinalDelete:null;
 const validLocal=eligibleLocalScope(scope);
 const revision=validLocal?crypto.randomUUID():null;
 const snapshot=structuredClone({projectSchema:PROJECT_SCHEMA,mediaRefs:projectMediaRefs,clips,ratio,fps:frameRate,...reviewData(),assets:[...assetMap].map(([key,a])=>({key,file:a.file})),muted:[...muted],locked:[...locked]});
 if(validLocal)snapshot.__alanLocalSaveRevision=revision;
 let photo;
 if(alpha2Shell&&snapshot.clips.length&&Number(screen.dataset.paintedTime)===time&&!drawBusy&&screen.width){
  try{const out=document.createElement('canvas');out.width=176;out.height=99;
   const g=out.getContext('2d');g.fillStyle='#0a172a';g.fillRect(0,0,176,99);
   const scale=Math.min(176/screen.width,99/screen.height),w=screen.width*scale,h=screen.height*scale;
   g.drawImage(screen,(176-w)/2,(99-h)/2,w,h);
   const data=out.toDataURL('image/webp',.67);
   if(data.length<32000)photo=data;
  }catch{} }
 const job=saveQueue.catch(()=>{}).then(async()=>{
  const expected=knownLocalRevisions.get(scope);
  if(protectedDelete&&protectedDelete.generation!==projectSequence)
   throw Error('工程已切换，未保存本次删除');
  if(protectedDelete&&!knownLocalRevisions.has(scope))
   throw Error('当前存档尚未核验，请重新打开工程');
  if(protectedDelete&&expected===undefined)
   throw Error('旧版存档没有可核验版本，请重新打开并先保存一次');
  await saveProject(snapshot,scope,protectedDelete?{revision:expected,clipId:protectedDelete.clipId}:undefined);
  if(validLocal)knownLocalRevisions.set(scope,revision);
  if(protectedDelete)clearFinalDeleteProtection(protectedDelete);
  if(alpha2Shell)try{recordProject(localStorage,{id:summaryId,title:projectTitle(snapshot.clips),duration:endTime(snapshot.clips),
    clips:snapshot.clips.length,savedAt:Date.now(),thumbnail:photo})}catch{}
 });saveQueue=job;return job}
function node(tag,label){const e=document.createElement(tag);if(label!=null)e.textContent=label;return e}
function makeAsset(key,file){const url=URL.createObjectURL(file),kind=file.type.startsWith('video')?'video':file.type.startsWith('audio')?'audio':'image';const el=document.createElement(kind==='image'?'img':kind);if(kind!=='image'){el.preload='auto';el.muted=true;el.playsInline=true}const asset={file,url,kind,el};
 watchMediaInsertState(asset,()=>{if(assetMap.get(key)===asset)asset.refreshInsertCard?.()});
 el.src=url;if(kind==='audio')decodePeaks(asset).then(()=>mountDecodedWaves(key,asset)).catch(()=>{});return asset
}

async function decodePeaks(asset){
 const C=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!C||asset.file.size>64*1024*1024)return;
 const audio=await new C(1,1,44100).decodeAudioData(await asset.file.arrayBuffer());
 const n=512,peaks=new Float32Array(n),step=Math.max(1,Math.floor(audio.length/n));
 for(let channel=0;channel<audio.numberOfChannels;channel++){const data=audio.getChannelData(channel);for(let i=0;i<n;i++){const from=Math.min(data.length,Math.floor(i*data.length/n)),to=Math.min(data.length,Math.ceil((i+1)*data.length/n));let max=0;for(let j=from;j<to;j+=Math.max(1,Math.floor(step/256)))max=Math.max(max,Math.abs(data[j]));peaks[i]=Math.max(peaks[i],max)}}
 asset.peaks=peaks;asset.peakDuration=audio.duration;
}
// Only the current clip's raster is retained. History and project saves stay data-only.
const waveViews=new WeakMap();
function mountDecodedWaves(key,asset){
 if(assetMap.get(key)!==asset||!asset.peaks)return;
 for(const c of clips){
  if(c.asset!==key)continue;
  const pending=waveViews.get(c);
  if(pending?.button?.isConnected)drawAudioWave(c,pending.button,pending.offset,pending.duration);
 }
 asset.refreshLibraryThumbnail?.();
 faceProStudio?.refresh();
}
function drawAudioWave(c,button,offset=c.offset,duration=c.duration){
 const a=assetMap.get(c.asset);
 if(!a)return;
 if(!a.peaks||!a.peakDuration){
  // A trim or lane rebuild may occur before decoding resolves.
  waveViews.set(c,{button,offset,duration});
  return;
 }
 const {peaks,peakDuration}=a,width=Math.round(clamp(duration*zoom,24,1024));
 const previous=waveViews.get(c);
 const canvas=previous?.canvas??node('canvas');
 if(!previous?.canvas){
  canvas.className='clip-waveform';canvas.height=24;
  canvas.setAttribute('aria-label','真实音频波形');
 }
 if(canvas.parentNode!==button)button.insertBefore(canvas,button.querySelector('.trim-handle'));
 if(previous?.peaks===peaks&&previous.peakDuration===peakDuration&&
    previous.offset===offset&&previous.duration===duration&&canvas.width===width)return;
 if(canvas.width!==width)canvas.width=width;
 const g=canvas.getContext('2d');
 g.clearRect(0,0,width,24);g.fillStyle='#9be9dd';
 for(let x=0;x<width;x++){
  const start=(offset+x/width*duration)/peakDuration,end=(offset+(x+1)/width*duration)/peakDuration;
  if(start>=1)continue;
  const from=Math.max(0,Math.floor(start*peaks.length)),to=Math.min(peaks.length-1,Math.floor(end*peaks.length));
  let p=0;
  for(let i=from;i<=to;i++)p=Math.max(p,peaks[i]);
  const h=Math.max(1,p*22);
  g.fillRect(x,(24-h)/2,1,h);
 }
 waveViews.set(c,{canvas,peaks,peakDuration,offset,duration});
}
// Keep native drag-and-drop for library assets. Only existing clips have a grab point.
let clipDrag=null;
function dropTime(raw,exclude){
 return timelineDropStart(raw,clips,exclude,{snapping,time,zoom,fps:frameRate});
}
function bindClipDrag(b,c,body){
 b.draggable=!locked.has(c.track);
 b.ondragstart=e=>{
  if(exporting||takeSession||locked.has(c.track)){e.preventDefault();return}
  playing=false;clipDrag={clip:c,offset:(e.clientX-body.getBoundingClientRect().left)/zoom-c.start};
  e.dataTransfer.setData('text/plain','clip:'+c.id);
 };
 b.ondragend=()=>{clipDrag=null};
}
function moveClip(c,at,index){
 if(!canCommitClipMove(clips,c,at,index,locked,exporting||takeSession))return;
 playing=false;
 change(()=>{
  annotations=marksAfterMove(annotations,c,at,index);
  c.start=at;c.track=index;selected=c.id;time=at;
 });
}
function dropOnTrack(e,body,index){
 e.preventDefault();
 const drag=clipDrag;clipDrag=null;
 if(exporting||takeSession||locked.has(index))return;
 const payload=e.dataTransfer.getData('text/plain'),colon=payload.indexOf(':');
 if(colon<0)return;
 const kind=payload.slice(0,colon),key=payload.slice(colon+1);
 const raw=(e.clientX-body.getBoundingClientRect().left)/zoom;
 if(kind==='clip'){
  const c=resolveClipDrop(clips,drag,key,index,locked);if(!c)return;
  const at=dropTime(raw-drag.offset,c);
  moveClip(c,at,index);
  return;
 }
 const at=dropTime(raw);
 if(kind==='scene'&&index===1)addScene(key,at);
 if(kind==='nativeMotion'&&index===2){const [preset,format,overlay]=key.split(',');if(['landscape','portrait'].includes(format))insertNativeMotion(preset,format,overlay==='1',at)}

 if(kind==='motion'&&(index===7||index===1))insertMotion(key,at);
 if(kind==='asset'){
  const a=assetMap.get(key);
  if(a&&(a.kind==='audio'?[5,6].includes(index):index===0))addAsset(key,at,index);
 }
}
function touchMoveClip(b,c){
 let gesture=null,ignoreClick=false,paintFrame=0;
 const stopPaint=()=>{if(paintFrame)cancelAnimationFrame(paintFrame);paintFrame=0;b.style.transform='';b.removeAttribute('data-moving')};
 const paint=()=>{paintFrame=0;if(!gesture?.moved)return;
  gesture.at=dropTime(gesture.raw,c);
  b.style.transform='translateX('+((gesture.at-gesture.start)*zoom)+'px)';
  b.dataset.moving='true';
 };
 b.addEventListener('pointerdown',e=>{if(gesture||e.pointerType!=='touch'||!e.isPrimary||e.target.closest('.trim-handle,.timeline-key,.motion-transition')||exporting||takeSession||locked.has(c.track))return;ignoreClick=false;gesture={id:e.pointerId,x:e.clientX,start:c.start,moved:false};b.setPointerCapture(e.pointerId)});
 b.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x;if(Math.abs(dx)>8){gesture.moved=true;playing=false}if(gesture.moved){gesture.raw=gesture.start+dx/zoom;if(!paintFrame)paintFrame=requestAnimationFrame(paint)}});
 b.addEventListener('pointerup',e=>{
  const d=gesture;
  if(!d||d.id!==e.pointerId)return;
  gesture=null;stopPaint();
  if(!d.moved)return;
  ignoreClick=true;
  const at=dropTime(d.start+(e.clientX-d.x)/zoom,c);
  if(exporting||takeSession||locked.has(c.track)||Math.abs(at-d.start)<1e-9)return;
  moveClip(c,at,c.track);
 });
 for(const type of ['pointercancel','lostpointercapture'])b.addEventListener(type,e=>{if(gesture?.id===e.pointerId){gesture=null;stopPaint()}});
 b.addEventListener('click',e=>{if(ignoreClick){ignoreClick=false;e.preventDefault();e.stopImmediatePropagation()}},true);
}
function releaseAssets(){projectSequence++;for(const a of assetMap.values()){a.el.pause?.();a.el.removeAttribute('src');if(a.kind!=='image')a.el.load();URL.revokeObjectURL(a.url)}assetMap.clear()}
function selectedClip(){return clips.find(c=>c.id===selected)}
function duration(){return endTime(clips)}
function select(c,scope='clip'){contextInspector.request(scope);selected=c.id;playing=false;if(!active(c,time))seek(c.start);refresh()}
const localRender=["localhost","127.0.0.1"].includes(location.hostname)&&new URLSearchParams(location.search).get("alan-render")==="1";
const motionAdvanced=new Set(), motionFontsReady=new WeakMap();
async function insertNativeMotion(kind,orientation,overlay,at=time){
 try{
  if(app.inert||exporting||takeSession)throw Error('请先停止录制或导出');
  const epoch=editEpoch, project=projectSequence;
  const full=kind==='unified'||kind==='mixed';
  let sample;
  if(kind==='unified'){
   const {createUnifiedMix}=await import('./unified-mix.mjs');
   sample=await createUnifiedMix(featuredMotionLayout(orientation,ratio,clips.length));
  }else if(kind==='mixed')sample=readMotionExample(kind+'-'+orientation);
  else{
   const ir=createMotionScene(kind,orientation,overlay);
   sample={ratio:orientation==='portrait'?'9:16':'16:9',clips:[{kind:'scene',scene:'generated',track:2,name:ir.title,start:0,duration:ir.duration,offset:0,ir}]};
  }
  if(epoch!==editEpoch||project!==projectSequence||exporting||takeSession||app.inert)throw Error('工程已有变化，请再次添加示例');
  const next=placementForMotionExample(sample,{time:kind==='unified'&&clips.length?Math.max(at,duration()):at,fps:frameRate,locked,nextId:()=>id()});
  if(next.clips.some(c=>c.asset===nativeVoiceAsset))ensureNativeVoice();
  playing=false;
  change(()=>{
   if(!clips.length){ratio=sample.ratio;$('ratio').value=ratio;dimensions(screen)}
   clips.push(...next.clips);selected=next.selected;objectId='';time=next.at;
  });
  say((full?'可编辑示例已加入统一时间轴':'动效已加入统一时间轴')+' · 选择图层继续编辑');
  oneWorkspace?.refresh();
  const props=$('oneProperties');
  if(props&&props.getAttribute('aria-expanded')!=='true')props.click();
  if(!matchMedia('(max-width: 750px)').matches)document.querySelector('.center .bar')?.scrollIntoView({block:'start',behavior:'instant'});
 }catch(e){say(e.message)}
}
function addScene(scene,at=time,params={}){if(locked.has(params.track??1))return say('目标轨道已锁定');const c={id:id(),track:1,kind:'scene',name:names[scene],scene,start:Math.max(0,at),duration:10,offset:0,voltage:scene==='buck'?12:5,speed:1,opacity:1,resistance:1000,capacitance:2000,inductance:10,current:2,duty:50,threshold:2.5,drainVoltage:5,cameraZoom:1,fadeIn:0,fadeOut:0,...params};change(()=>{clips.push(c);selected=c.id})}
function addAsset(key,at=time,track,expected=null){
 const a=assetMap.get(key);if(!a||(expected&&a!==expected)||timelineBusy())return;
 const {state,duration}=mediaInsertState(a.kind,a.el);
 if(state!=='ready')return say(mediaStateMessage[state]);
 const k=a.kind,target=k==='audio'?(track===6?6:5):0;
 if(locked.has(target))return say('目标轨道已锁定');
 const c={id:id(),kind:k,track:target,name:a.file.name,asset:key,start:Math.max(0,at),duration,offset:0,gain:1};
 change(()=>{clips.push(c);selected=c.id});
}
function retryShelfMedia(key,expected){
 const a=assetMap.get(key);
 if(!a||a!==expected||a.kind==='image'||timelineBusy()||playing)return say('请先暂停或结束当前操作再重试。');
 a.el.load();a.refreshInsertCard?.();
}
let claudeMediaLibrary=null;
function canAppendElectronic(){
 const c=selectedClip();
 return Boolean(c?.scene==='generated'&&c.track===1&&!locked.has(1)&&!exporting&&
  ((c.ir?.electronicsInstances?.length>0&&c.ir.electronicsInstances.length<4)||c.ir?.electronics));
}
function appendElectronic(ir){
 const c=selectedClip();
 if(!canAppendElectronic())throw Error('请先选中已有电子器件的 3D 片段');
 const at=Math.max(0,Math.min(c.ir.duration-.01,localTime(c,Math.max(c.start,time))));
 updateIR(c,appendElectronicsSpecimen(c.ir,ir,{start:at}));
 say('已将电子器件加入同一镜头，保留独立拆装进度');
}
function insertElectronicScene(ir){
 if(exporting||locked.has(1))throw Error('3D 场景轨道已锁定或正在导出');
 const at=time;addScene('generated',at,{name:ir.title,ir,duration:ir.duration});seek(at);say('已插入已锁定版本的电子资产至 3D 时间轴');
}
async function insertElectronicLesson(ir){
 if(exporting||locked.has(1)||locked.has(4)||locked.has(5))throw Error('请解锁 3D、人声和字幕轨，或等待导出完成');
 const previous=projectSequence+':'+editEpoch;
 const response=await fetch('/electronics/lesson.json',{credentials:'same-origin'});
 if(!response.ok||!response.headers.get('content-type')?.includes('json'))throw Error('本预览未提供授权的中文科普示例');
 const data=await response.json();
 if(data.schema!==1||!Array.isArray(data.lines)||data.lines.length!==5||data.lines.some(l=>!Number.isFinite(l.start)||!Number.isFinite(l.end)||l.start<0||l.end<=l.start||l.end>30||typeof l.text!=='string'||l.text.length>80)||!(/^[0-9a-f]{64}$/).test(data.sha256))throw Error('电子科普示例格式错误');
 const audio=await fetch('/electronics/narration.wav',{credentials:'same-origin'});
 const bytes=await audio.arrayBuffer();
 if(!audio.ok||bytes.byteLength!==data.bytes||bytes.byteLength>6*1024*1024)throw Error('中文人声音频丢失或长度不符');
 const dg=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(dg!==data.sha256)throw Error('中文人声未通过完整性校验');
 if(previous!==projectSequence+':'+editEpoch||exporting||locked.has(1)||locked.has(4)||locked.has(5))throw Error('工程已变化；请重新载入示例');
 const start=clips.length?Math.max(...clips.map(x=>x.start+x.duration)):0;
 const key=id(),clipId=id(),file=new File([bytes],'ESP32 科普普通话讲解.wav',{type:'audio/wav'});
 const board={id:clipId,kind:'scene',track:1,scene:'generated',name:'ESP32 开发板内部究竟有什么？',start,duration:30,offset:0,speed:1,opacity:1,ir};
 const vo={id:id(),kind:'audio',track:5,asset:key,name:file.name,start,duration:30,offset:0,gain:1};
 const captions=data.lines.map(l=>({id:id(),kind:'text',track:4,name:l.text,text:l.text,start:start+l.start,duration:l.end-l.start,offset:0}));
 change(()=>{assetMap.set(key,makeAsset(key,file));clips.push(board,vo,...captions);selected=clipId});seek(start);say('已插入可编辑的 30 秒电子科普示例（标准普通话，非 Alan 专属音色）');
}
const mountElectronicAssets=host=>mountElectronicsShelf(host,{insert:insertElectronicScene,notice:say,lesson:insertElectronicLesson,openStandard:(entry,record)=>{
 if(!window.alanSculta?.openElectronics)throw Error('原 Sculta 工作台仍在加载，请稍后重试。');
 return window.alanSculta.openElectronics(entry,record);
}});
function renderLibrary(){const holder=$('templates');
 if(!localRender&&!$('electronicsShelf'))mountElectronicAssets(holder.parentElement);

 if(!localRender&&!$('motionShelf'))installNativeMotionShelf(holder,{insert:insertNativeMotion,notice:say});
 holder.replaceChildren();for(const [key,name] of Object.entries(names)){if(!name.toLowerCase().includes($('search').value.toLowerCase()))continue;const b=node('button',name+'  ＋');b.className='asset';b.draggable=true;b.ondragstart=e=>e.dataTransfer.setData('text/plain','scene:'+key);b.onclick=()=>addScene(key);holder.append(b)}
 const a=$('assets');
 if(alpha3&&claudeEditorEnabled()){
  claudeMediaLibrary??=mountClaudeMediaLibrary({host:a,upload:$('file'),preview:appendAssetPreview,insert:(key,x)=>addAsset(key,time,undefined,x),retry:retryShelfMedia});
  claudeMediaLibrary.sync(assetMap);return;
 }
 a.replaceChildren();for(const [key,x] of assetMap){
  const b=node('button',x.file.name+'  ＋'),label=node('small');b.className='asset';b.append(label);
  x.refreshInsertCard=bindMediaInsertCard(b,x,{stateLabel:label,insert:()=>addAsset(key,time,undefined,x),
   retry:()=>retryShelfMedia(key,x),drag:e=>e.dataTransfer.setData('text/plain','asset:'+key)});
  a.append(b)
 }
}
function renderNlaPanel(host,c){
 if(c.track!==7)return;const box=node('details');box.open=true;box.append(node('summary','NLA · 非线性动作混合'));const set=(key,value)=>change(()=>{c.nla={...c.nla,[key]:value}});const disabled=locked.has(7)||exporting;
 for(const [key,label,choices] of [['mode','混合方式',[['replace','覆盖 / 交叉混合'],['add','叠加（相对首帧）']]],['mask','骨骼遮罩',[['all','全身'],['upper','上半身'],['lower','下半身'],['hands','仅手指']]]]){const l=node('label',label),s=node('select');s.id='nla'+key;s.append(...choices.map(([v,n])=>new Option(n,v)));s.value=c.nla?.[key]??choices[0][0];s.disabled=disabled;s.onchange=()=>set(key,s.value);l.append(s);box.append(l)}
 for(const [key,label,initial,max] of [['weight','权重',1,1],['blendIn','混入(s)',.3,5],['blendOut','混出(s)',.3,5],['layer','动作层级',0,7]]){const l=node('label',label),input=node('input');input.id='nla'+key;input.type='number';input.min=0;input.max=max;input.step=.05;input.value=c.nla?.[key]??initial;input.disabled=disabled;input.onchange=()=>set(key,key==='layer'?Math.round(clamp(Number(input.value)||0,0,max)):clamp(Number(input.value)||0,0,max));l.append(input);box.append(l)}
 const bones=node('select');bones.id='nlaBone';const names=generatedRuntime?.presenterDiagnostics?.bones?.map(b=>b.name)??['Hips','Spine','Head','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot'];for(const name of new Set([...names,...Object.keys(c.nla?.boneWeights??{})]))bones.append(new Option(name,name));const influence=node('input');influence.id='nlaBoneWeight';influence.type='number';influence.min=0;influence.max=1;influence.step=.05;const show=()=>influence.value=c.nla?.boneWeights?.[bones.value]??1;bones.onchange=show;show();influence.disabled=disabled;influence.onchange=()=>set('boneWeights',{...c.nla?.boneWeights,[bones.value]:clamp(Number(influence.value)||0,0,1)});const bl=node('label','逐骨骼权重');bl.append(bones,influence);box.append(bl);
 const kv=node('input');kv.type='number';kv.min=0;kv.max=1;kv.step=.05;kv.value=String(c.nla?.weightKeys?.length?sample(c.nla.weightKeys,clamp(time-c.start,0,c.duration)):c.nla?.weight??1);kv.id='nlaKeyValue';kv.disabled=disabled;const kl=node('label','权重关键帧值');kl.append(kv);box.append(kl);const wk=node('button','＋ 当前时间权重关键帧');wk.id='nlaWeightKey';wk.disabled=disabled;wk.onclick=()=>{const t=Math.round(clamp(time-c.start,0,c.duration)*1000)/1000,keys=(c.nla?.weightKeys??[]).filter(k=>k.time!==t),value=clamp(Number(kv.value)||0,0,1);if(!keys.length&&t>0)keys.push({time:0,value:1});keys.push({time:t,value});keys.sort((a,b)=>a.time-b.time);if(keys.length>50)return say('最多50个权重关键帧');change(()=>{c.nla={...c.nla,weight:1,weightKeys:keys}})};box.append(wk);const keys=c.nla?.weightKeys??[];if(keys.length){const graph=node('canvas');graph.width=240;graph.height=80;drawKeyCurve(graph,keys,c.duration);box.append(graph);for(const k of keys){const d=node('button',k.time.toFixed(2)+'s · '+k.value.toFixed(2)+' ×');d.disabled=disabled;d.onclick=()=>set('weightKeys',keys.filter(x=>x!==k));box.append(d)}}
 renderNlaTransition(box,c,disabled,set);
 box.append(node('small','动作层级决定叠加顺序；首个有效片段为基底，后续使用片段权重、逐骨骼权重和过渡曲线。'));host.append(box);
}
function renderNlaTransition(box,c,blocked,set){
 const cv=node('canvas');cv.id='nlaTransition';cv.width=240;cv.height=100;const h=(c.nla?.transition??[.25,.25,.75,.75]).slice();const W=216,H=76,p=12,x=v=>p+v*W,y=v=>p+(1-v)*H;let drag=-1;
 function paint(){const g=cv.getContext('2d');g.fillStyle='#0a1421';g.fillRect(0,0,240,100);g.strokeStyle='#344b5e';g.strokeRect(p,p,W,H);g.strokeStyle='#80dcce';g.beginPath();g.moveTo(x(0),y(0));g.bezierCurveTo(x(h[0]),y(h[1]),x(h[2]),y(h[3]),x(1),y(1));g.stroke();for(let i=0;i<2;i++){g.fillStyle='#ffc66d';g.beginPath();g.arc(x(h[i*2]),y(h[i*2+1]),6,0,Math.PI*2);g.fill()}}
 const coords=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width*240,(e.clientY-r.top)/r.height*100]};cv.onpointerdown=e=>{if(blocked)return;const [a,b]=coords(e),ds=[0,1].map(i=>Math.hypot(a-x(h[i*2]),b-y(h[i*2+1])));drag=ds[0]<ds[1]?0:1;if(ds[drag]>22){drag=-1;return}cv.setPointerCapture(e.pointerId);e.preventDefault()};cv.onpointermove=e=>{if(drag<0)return;const [a,b]=coords(e);h[2*drag]=clamp((a-p)/W,drag?h[0]:0,drag?1:h[2]);h[2*drag+1]=clamp(1-(b-p)/H,0,1);paint()};cv.onpointerup=()=>{if(drag<0)return;drag=-1;set('transition',h.slice())};cv.onpointercancel=()=>{drag=-1;refresh()};box.append(node('small','拖动混入 / 混出曲线控制柄'),cv);paint()
}
const contextInspector=createContextInspector({
 read:()=>{
  const clip=selectedClip();
  return {clip,clips,objectId,fps:frameRate,time,epoch:editEpoch,
   asset:assetMap.get(clip?.asset),locked:locked.has(clip?.track),muted:muted.has(clip?.track),
   linked:clip&&annotations.some(n=>n.clipId===clip.id),
   blocked:app.inert||playing||exporting||generationBusy||!!takeSession||!!viewGesture};
 },
 select,seek,say,
 replace(c,file,duration){
  const key=id(),asset=makeAsset(key,file);
  change(()=>{assetMap.set(key,asset);Object.assign(c,{asset:key,name:file.name,duration,offset:0})});
 }
});
function renderProps(){buildClipProps();const m=$('motionInspector');if(m)$('properties').prepend(m);contextInspector.refresh()}
function buildClipProps(){const p=$('properties');p.replaceChildren();const c=selectedClip();if(!c){p.textContent='选择时间轴片段';return}p.append(node('strong',c.name));renderNlaPanel(p,c);const prop=(title,key,type,min,max,step)=>{const label=node('label',title);const inp=node('input');inp.type=type;inp.dataset.param=key;if(min!=null)inp.min=min;if(max!=null)inp.max=max;if(step!=null)inp.step=step;inp.value=c[key]??({resistance:1000,capacitance:2000,inductance:10,current:2,duty:50,threshold:2.5,drainVoltage:5,cameraZoom:1,fadeIn:0,fadeOut:0}[key]??'');inp.disabled=locked.has(c.track);inp.onchange=()=>change(()=>{if(type==='text')c[key]=inp.value;else {const n=Number(inp.value);if(Number.isFinite(n))c[key]=clamp(n,min??0,max??3600)}});if(type==='range'){const value=node('output',inp.value);label.append(value);inp.oninput=()=>{value.textContent=inp.value;dirty=true};}label.append(inp);p.append(label)};
 prop('开始时间 / s','start','number',0,3600,.1);prop('持续时间 / s','duration','number',.1,3600,.1);prop('源片段偏移 / s','offset','number',0,3600,.1);
 if(c.kind==='scene'&&c.scene==='generated'&&!c.ir.motion){const style=node('select');style.id='generatedStyle';style.append(new Option('科技彩色','beauty'),new Option('黑白工程上墨','ink'),new Option('法线','normal'),new Option('线性深度','depth'),new Option('对象 ID','id'),new Option('白模光照','lighting'),new Option('线框','wire'));style.value=c.style??'beauty';style.disabled=locked.has(c.track);style.onchange=()=>change(()=>c.style=style.value);p.append(style)}if(c.kind==='scene'&&c.scene!=='generated'){prop('驱动电压 / V','voltage','range',0,20,.1);prop('动画速度','speed','range',.1,4,.1);prop('镜头缩放','cameraZoom','range',.65,1.4,.05);if(c.scene==='mosfet'){prop('阈值电压 / V','threshold','range',.5,5,.1);prop('漏源电压 / V','drainVoltage','range',0,20,.1);prop('栅极透明度','opacity','range',.1,1,.05)}if(c.scene==='capacitor'){prop('电阻 / Ω','resistance','number',10,100000,10);prop('电容 / μF','capacitance','number',1,100000,1)}if(c.scene==='inductor'){prop('电感 / mH','inductance','number',.01,1000,.01);prop('峰值电流 / A','current','range',0,10,.1)}if(c.scene==='buck')prop('PWM 占空比 / %','duty','range',5,95,1);const style=node('select');for(const [val,name] of [['blue','科技蓝'],['white','实验室白'],['metal','工业金属']]){const op=node('option',name);op.value=val;style.append(op)}style.value=c.style??'blue';style.disabled=locked.has(c.track);style.onchange=()=>change(()=>c.style=style.value);p.append(style)}if(c.kind!=='audio'){prop('淡入 / s','fadeIn','number',0,c.duration,.1);prop('淡出 / s','fadeOut','number',0,c.duration,.1)}
 if(c.kind==='text'){
  prop('中文内容','text','text');
  if(c.track===4)mountCueVoice(p,c,{
   say,read:()=>({...sentenceVoiceState(),notes:annotations,selected:selectedClip(),revision:productionKey(),blocked:productionBlocked()}),
   edit:text=>change(()=>writeCaption(c,text,clips)),
   commit:({key,file,clips:next})=>{
    const asset=makeAsset(key,file);
    change(()=>{assetMap.set(key,asset);clips=next});seek(c.start);
   }
  });
 }
 if(c.kind==='audio')prop('音量','gain','range',0,1,.01);
}
function renderMotionSubtrack(button,c){
 const take=c.ir.presenter.take,bar=node('span');bar.className='motion-subtrack';bar.title='角色动作段 · 拖动紫色过渡区调整混合时长';
 const sections=take.filter((f,i)=>!i||take[i-1].mode!==f.mode);
 for(let i=0;i<sections.length;i++){
  const f=sections[i],start=Math.max(c.offset,f.time),end=Math.min(c.offset+c.duration,sections[i+1]?.time??c.ir.duration);
  if(end<=start)continue;
  const seg=node('span',MOTION_LIBRARY.find(x=>x.id===f.mode)?.label??f.mode);
  seg.className='motion-segment';seg.style.left=(start-c.offset)/c.duration*100+'%';seg.style.width=(end-start)/c.duration*100+'%';
  bar.append(seg);
  if(!i||f.time<c.offset)continue;
  const mix=node('span');mix.className='motion-transition';
  mix.style.left=(f.time-c.offset)/c.duration*100+'%';
  mix.title='点击选中人物片段 · 拖动调整过渡时长';
  bindBlend(mix,button,c);bar.append(mix);
 }
 button.append(bar);
}
function bindBlend(mix,button,c){
 const paint=v=>mix.style.width=v/c.duration*100+'%';
 paint(c.ir.presenter.blendDuration??.3);
 if(locked.has(c.track))return; // A locked clip may still be selected.
 mix.onclick=e=>e.stopPropagation();
 mix.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||exporting||takeSession||locked.has(c.track))return;
  e.preventDefault();e.stopPropagation();
  const id=e.pointerId,x=e.clientX,initial=c.ir.presenter.blendDuration??.3;
  const slop=e.pointerType==='touch'?6:3;
  const value=ev=>Math.round(clamp(initial+(ev.clientX-x)/zoom,.1,1)*100)/100;
  let moved=false;
  mix.setPointerCapture(id);
  mix.onpointermove=ev=>{
   if(ev.pointerId!==id)return;
   if(Math.abs(ev.clientX-x)>=slop)moved=true;
   if(moved)paint(value(ev));
  };
  mix.onpointerup=mix.onpointercancel=mix.onlostpointercapture=ev=>{
   if(ev.pointerId!==id)return;
   mix.onpointermove=mix.onpointerup=mix.onpointercancel=mix.onlostpointercapture=null;
   paint(initial);
   if(ev.type!=='pointerup'||!mix.isConnected||exporting||takeSession||locked.has(c.track))return;
   // A transition can cover the centre of an Alan clip. A tap must select
   // the same target as the clip body, not write a redundant scene revision.
   if(!moved&&Math.abs(ev.clientX-x)<slop)return selectTimelineAt(c,button.parentElement,ev.clientX,button);
   const next=value(ev);
   if(next===initial)return;
   const raw=structuredClone(c.ir);raw.presenter.blendDuration=next;
   const ir=validateScene(raw);
   playing=false;
   change(()=>{c.ir=ir;selected=c.id;if(!active(c,time))time=c.start});
   say('骨骼混合过渡 '+next+' 秒');
  };
 };
}
function bindTrim(b,c,side){
 const handle=node('span'),left=side==='left';
 handle.className='trim-handle '+side;
 handle.title=left?'裁剪起点':'裁剪终点';
 handle.onclick=e=>e.stopPropagation();
 handle.onpointerdown=e=>{
  e.preventDefault();e.stopPropagation();
  if(!e.isPrimary||e.button!==0||exporting||takeSession||locked.has(c.track))return;
  const {start,duration:d,offset}=c;
  // A split may already be shorter than the normal trim minimum.
  const x=e.clientX,id=e.pointerId,sourceEnd=assetMap.get(c.asset)?.el.duration;
  const shiftAt=ev=>trimDelta(c,left,(ev.clientX-x)/zoom,frameRate,sourceEnd);
  let waveFrame=null,waveShift=0;
  const paintWave=()=>{
   waveFrame=null;
   if(b.isConnected)drawAudioWave(c,b,left?offset+waveShift:offset,left?d-waveShift:d+waveShift);
  };
  const paint=(shift,restore=false)=>{
   b.style.left=(left?start+shift:start)*zoom+'px';
   b.style.width=Math.max(12,(left?d-shift:d+shift)*zoom)+'px';
   if(c.kind!=='audio')return;
   waveShift=shift;
   if(restore)paintWave();
   else waveFrame??=requestAnimationFrame(paintWave);
  };
  handle.setPointerCapture(id);
  handle.onpointermove=ev=>{if(ev.pointerId===id)paint(shiftAt(ev))};
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=ev=>{
   if(ev.pointerId!==id)return;
   handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null;
   if(waveFrame!==null)cancelAnimationFrame(waveFrame);
   const shift=ev.type==='pointerup'?shiftAt(ev):0;
   if(!shift||!b.isConnected||exporting||takeSession||locked.has(c.track)){paint(0,true);return}
   playing=false;
   change(()=>{
    if(left){c.start=start+shift;c.offset=offset+shift;c.duration=d-shift}
    else c.duration=d+shift;
    selected=c.id;
    if(!active(c,time))time=clipPoint(c,left?c.start:c.start+c.duration,frameRate);
   });
  };
 };
 b.append(handle);
}
function selectTimelineAt(c,body,x,button){
 if(exporting||takeSession)return;
 if(c.id===selected&&x!=null){
  const t=clipPointerTime(c,x,body.getBoundingClientRect().left,zoom,frameRate,button.getBoundingClientRect());
  playing=false;seek(t);
  // This was a different playhead position, not a different selection.
  contextInspector.request('clip');contextInspector.refresh();
  return;
 }
 select(c);
}
function bindClipSelection(b,c,body){
 labelClip(b,c,c.id===selected,locked.has(c.track),voiceRetained(c,sentenceVoiceState()));
 b.onclick=e=>{
  e.stopPropagation();
  selectTimelineAt(c,body,e.detail?e.clientX:null,b);
  if(!e.detail)$('lanes').querySelector('.clip.selected')?.focus({preventScroll:true});
 };
}
function seekLane(e,body){
 if(e.target!==body||exporting||takeSession)return;
 playing=false;seek(Math.round((e.clientX-body.getBoundingClientRect().left)*frameRate/zoom)/frameRate);
}
const timelineLanes=$('lanes');
const timelineBusy=()=>app.inert||exporting||!!takeSession||!!viewGesture||generationBusy;
function setTimelineTrackFlag(index,which){
 if(timelineBusy())return;
 const set=which==='lock'?locked:muted;
 const enabled=!set.has(index);
 change(()=>{if(enabled)set.add(index);else set.delete(index)});
 say(which==='lock'?(enabled?'轨道已锁定':'轨道已解锁'):(enabled?'轨道已隐藏或静音':'轨道已恢复'));
}
function pickTimelineTarget(c,scope='clip'){
 if(timelineBusy()||!clips.includes(c))return false;
 selected=c.id;playing=false;contextInspector.request(scope);return true;
}
function timelineDestination(c,tool){
 if(!pickTimelineTarget(c))return;
 refresh();
 if(tool==='motion-library'||tool==='background-library'){
  $('openMotionLibrary')?.click();return;
 }
 if(alpha2Shell){alpha2Shell.openModule(tool);return}
 if(tool==='voice')$('faceMouth')?.scrollIntoView({block:'center'});
}
function resolveTimelineContext(el,e){
 const reason=timelineBusy()?'请先结束录制、导出或当前操作':'';
 if(el.matches('[data-background-clip]')){
  const c=clips.find(x=>x.id===el.dataset.backgroundClip);
  if(!c)return null;
  return {title:'背景 · 来自三维场景',items:[['打开场景与灯光',()=>timelineDestination(c,'scene'),reason]]};
 }
 if(el.matches('.clip')){
  const c=clips.find(x=>x.id===el.dataset.clipId);if(!c)return null;
  const blocked=reason||(locked.has(c.track)?'轨道已锁定':'');
  const overlaps=overlappingTimelineClips(clips,c);
  const chooseOverlap=id=>{
   const target=clips.find(x=>x.id===id);
   if(timelineBusy()||!target||!clips.includes(c)||!overlappingTimelineClips(clips,c).includes(target))return;
   select(target);
   [...timelineLanes.querySelectorAll('.clip')].find(b=>b.dataset.clipId===id)?.focus({preventScroll:true});
  };
  const invoke=(id)=>()=>{if(!locked.has(c.track)&&pickTimelineTarget(c))$(id).click()};
  const items=[
   ['在播放头处分割',invoke('split'),blocked||(!canSplit(c,cutPoint(time,frameRate))?'播放头须位于片段内部':'')],
   ['复制到本轨空位',invoke('duplicate'),blocked],
   ['删除片段（保留空位）',invoke('delete'),blocked],
   ['查看片段属性',()=>{if(pickTimelineTarget(c))refresh()},reason]
  ];
  if(c.track===7)items.unshift(['打开人物工作台',()=>timelineDestination(c,'character'),reason],['打开场景与动作库',()=>timelineDestination(c,'motion-library'),reason]);
  if(c.track===1&&c.scene==='generated')items.unshift(['打开场景与灯光',()=>timelineDestination(c,'scene'),reason]);
  if(c.track===2&&c.ir?.motion)items.unshift(['打开动效编辑',()=>timelineDestination(c,'motion'),reason]);
  if(c.track===4||c.track===5)items.unshift(['前往人声与表演',()=>timelineDestination(c,'voice'),reason]);
  items.unshift(...overlaps.map((other,i)=>[overlapClipLabel(other,i,overlaps.length),()=>chooseOverlap(other.id),reason]));
  return {title:c.name,items};
 }
 const idx=Number(el.closest('.lane[data-track]')?.dataset.track);
 if(!Number.isInteger(idx))return null;
 const name=TRACK_VIEW.find(([i])=>i===idx)?.[2]??tracks[idx];
 if(el.matches('.tracklabel'))return {title:name+' · 轨道',items:[
  [locked.has(idx)?'解锁轨道':'锁定轨道',()=>setTimelineTrackFlag(idx,'lock'),reason],
  [([5,6].includes(idx)?muted.has(idx)?'取消静音':'静音轨道':muted.has(idx)?'显示轨道内容':'隐藏轨道内容'),()=>setTimelineTrackFlag(idx,'mute'),reason]
 ]};
 const at=e.type==='contextmenu'&&e.clientX?clamp(Math.round((e.clientX-el.getBoundingClientRect().left)*frameRate/zoom)/frameRate,0,duration()):time;
 const items=[['将播放头移到这里',()=>{if(!timelineBusy()){playing=false;seek(at)}},reason]];
 if([3,4].includes(idx))items.push([idx===4?'在这里添加字幕':'在这里添加标注',()=>{if(!timelineBusy()&&!locked.has(idx)){playing=false;seek(at);addText(idx)}},reason||(locked.has(idx)?'轨道已锁定':'')]);
 return {title:name+' · 空白区',items};
}
const timelineMenu=installTimelineMenu({lanes:timelineLanes,more:$('timelineContextMore'),resolve:resolveTimelineContext,selected:selectedClip});
function backgroundTimelineRow(total){
 const row=node('div');row.className='background-proxy';row.dataset.timelineGroup='background';
 const label=node('div');label.className='tracklabel';
 const name=node('button','背景');name.className='track-name';name.title='跟随三维场景，不是独立媒体轨道';
 name.onclick=()=>{if(!timelineBusy())$('openMotionLibrary')?.click()};
 label.append(name);
 const body=node('div');body.className='trackbody';body.style.width=total+'px';
 body.style.backgroundSize=zoom+'px 100%';
 body.onclick=e=>seekLane(e,body);
 for(const c of clips.filter(c=>c.track===1&&c.scene==='generated')){
  const b=node('button','布景 · '+c.name);b.type='button';b.dataset.backgroundClip=c.id;b.style.left=c.start*zoom+'px';b.style.width=Math.max(12,c.duration*zoom)+'px';b.title='场景背景 · 随场景保存';
  b.onclick=()=>timelineDestination(c,'scene');body.append(b);
 }
 const cursor=node('div');cursor.className='background-proxy-playhead';cursor.setAttribute('aria-hidden','true');body.append(cursor);
 row.append(label,body);return row;
}
let paintedHead=null;
// External intents may wake a parked monitor, but never enqueue its next
// frame while the main draw or a delegated compositor holds the renderer.
function wakeBlockedPreview(){
 if(app.dataset.cloudActorState!=='blocked')return;
 // Invalidate unsafe pixels immediately, even if a decode is still pending.
 if(clearBlockedActorPreview(previewSampleTime(time)))return;
 if(!drawBusy)timelineFrame.request(true);
}
// The comparison and guide borrow the actual compositor. An external seek
// during that lease may be the only intent to leave a parked actor frame.
function releasePreviewBorrow(){
 drawBusy=false;dirty=true;
 wakeBlockedPreview();
}
function refresh(){if(cadPending&&(cadPending.clip!==selectedClip()||cadPending.ir!==selectedClip()?.ir))cadPending=null;if(viewportMode==='measure'&&!selectedClip()?.ir?.cad)setViewMode('select');$('viewMeasure').hidden=!selectedClip()?.ir?.cad;dirty=true;lastInspector='';renderSceneObjects();time=clamp(time,0,duration());renderLibrary();renderProps();$('seek').max=duration();$('seek').step=String(1/frameRate);renderTimeline();wakeBlockedPreview()}
function renderTimeline(){const lanes=timelineLanes;clipDrag=null;paintedHead=null;timelineMenu.close();lanes.replaceChildren();const total=Math.max(600,duration()*zoom+60);const summary='时间标尺 · '+duration().toFixed(1)+' s · '+Math.round(zoom)+' px/s';$('ruler').dataset.summary=summary;if(!$('cineScale'))$('ruler').textContent=summary;const candidate=candidateTrackView(app);if(!candidate)lanes.append(backgroundTimelineRow(total));(candidate??TRACK_VIEW).forEach(([index,group,name])=>{if(index===null){lanes.append(backgroundTimelineRow(total));return}const row=node('div');row.className='lane';const label=node('div');label.className='tracklabel';row.dataset.track=String(index);row.dataset.timelineGroup=group;row.toggleAttribute('data-track-locked',locked.has(index));if(index===7)row.title='Alan 与三维画面共用场景深度，可以被前景遮挡';const trackName=node('button',name);trackName.className='track-name';trackName.onclick=()=>{const list=clips.filter(c=>c.track===index);const c=list.find(c=>active(c,time))??list[0];if(c)select(c)};label.append(trackName);for(const [set,txt] of [[muted,'静音'],[locked,'锁定']]){const b=node('button',set.has(index)?'✓'+txt:txt);b.onclick=()=>setTimelineTrackFlag(index,set===locked?'lock':'mute');label.append(b)}const body=node('div');body.className='trackbody';body.tabIndex=0;body.setAttribute('aria-label',name+'轨道空白区');body.style.width=total+'px';body.style.backgroundSize=zoom+'px 100%';body.onclick=e=>seekLane(e,body);body.ondragover=e=>e.preventDefault();body.ondrop=e=>dropOnTrack(e,body,index);const ends=[];for(const c of clips.filter(c=>c.track===index).sort((a,b)=>a.start-b.start)){const b=node('button',c.name);if(index===7){let lane=ends.findIndex(end=>end<=c.start);if(lane<0)lane=ends.length;ends[lane]=c.start+c.duration;b.style.top=(3+lane*30)+'px';b.style.height='27px';b.dataset.nlaRow=String(lane);b.dataset.nlaLayer=String(c.nla?.layer??0);if(c.nla?.disabled)b.style.opacity='.4';b.title='NLA '+(c.nla?.mode??'replace')+' · 权重 '+(c.nla?.weight??1)}b.className='clip type-'+c.kind+(c.id===selected?' selected':'');b.style.left=c.start*zoom+'px';b.style.width=Math.max(12,c.duration*zoom)+'px';bindClipDrag(b,c,body);bindClipSelection(b,c,body);body.append(b);if(c.ir?.presenter?.take)renderMotionSubtrack(b,c);if(c.kind==='audio')drawAudioWave(c,b);if(!locked.has(index))touchMoveClip(b,c);if(c.id===selected&&c.ir){for(const tr of [...c.ir.tracks.filter(t=>t.object===objectId),...(viewportMode==='bone'?(c.ir.presenter?.boneTracks??[]).filter(t=>t.bone===selectedBone).map(t=>({...t,property:'骨骼 '+t.bone})):[])]){for(const key of tr.keys){const at=key.time-c.offset;if(at<0||at>c.duration)continue;const mark=node('span','◆');mark.className='timeline-key';mark.style.left=(at/c.duration*100)+'%';mark.title=tr.property+' · '+key.time.toFixed(2)+'s';mark.setAttribute('aria-label',mark.title);mark.onclick=e=>{e.stopPropagation();playing=false;seek(Math.min(c.start+c.duration-.001,c.start+at));renderSceneObjects()};b.append(mark)}}}if(!locked.has(index)){bindTrim(b,c,'left');bindTrim(b,c,'right')}}if(index===7){body.style.height=Math.max(34,ends.length*30+6)+'px';row.style.minHeight=body.style.height}const cursor=node('div');cursor.className='cursor';cursor.style.left='0px';body.append(cursor);row.append(label,body);lanes.append(row)});
 const target=selectedClip();
 const more=$('timelineContextMore'),overlaps=overlappingTimelineClips(clips,target).length;
 more.disabled=!target;
 more.textContent=overlaps?'片段更多 · '+overlaps+' 个重叠':'片段更多';
 more.setAttribute('aria-label','片段更多');
 if(overlaps)more.setAttribute('aria-description','同轨另有 '+overlaps+' 个重叠片段，可在菜单中选择');
 else more.removeAttribute('aria-description');
 timelineFeedback.refresh(target,locked.has(target?.track),clips.length,frameRate,history.length,future.length);$('fitTimeline').disabled=!clips.length;
 updateClock()
}
installCandidateTimeline(app,renderTimeline);
function setTimelineZoom(next,fit=false){
 const body=timelineLanes.querySelector('.trackbody'),label=timelineLanes.querySelector('.tracklabel');
 if(!body||!label)return;
 const width=timelineLanes.clientWidth-label.getBoundingClientRect().width;
 if(width<=0)return;
 const offset=timelineLanes.scrollLeft;
 const visibleHead=time*zoom-offset;
 const anchor=visibleHead>=0&&visibleHead<=width?visibleHead:width/2;
 const anchorTime=(offset+anchor)/zoom;
 const scale=fit?fitTimelineZoom(width,duration()):clamp(next,1,150);
 if(scale!==zoom){zoom=scale;renderTimeline()}
 timelineLanes.scrollLeft=fit?0:Math.max(0,anchorTime*zoom-anchor);
}
function updateClock(){
 timelineFeedback.position(time);
 const slider=$('seek'),clock=$('clock');
 if(slider.valueAsNumber!==time)slider.value=time;
 const label=(time/60|0).toString().padStart(2,'0')+':'+(time%60).toFixed(2).padStart(5,'0');
 if(clock.textContent!==label)clock.textContent=label;
 const px=time*zoom;
 if(px===paintedHead)return;
 paintedHead=px;
 timelineLanes.style.setProperty('--timeline-head-x',px+'px');
}
const mobilePreview=matchMedia('(max-width: 900px) and (pointer: coarse)').matches||/iPhone|iPad|iPod/.test(navigator.userAgent);let lodMode='auto',previewScale=null,autoScale=mobilePreview?1/3:2/3,renderCount=0,renderClock=performance.now(),renderMs=0,contextRecoveries=0,previewRetryAt=0,previewFailures=0,qualityChanged=false,perfPlaying=false,peakRenderMs=0;let qualityState={scale:autoScale,bad:0,good:0};
const cinematicQuality=window.alanCinematic=createCinematicQuality(mobilePreview,quality=>{
 dirty=true;window.dispatchEvent(new CustomEvent('alan:quality',{detail:{quality}}));
});
function configureQuality(runtime,strict){
 const tier=strict?'final':cinematicQuality.quality();
 runtime.setQuality(tier);
 runtime.setLODPreview(tier!=='final'&&lodMode==='auto',!playing?objectId:null);
}
function dimensions(canvas,full=false){const [w,h]=ratio==='9:16'?[1080,1920]:ratio==='1:1'?[1080,1080]:ratio==='4:3'?[1440,1080]:[1920,1080];const scale=full?Number($('quality').value)/1080:previewScale??autoScale;const width=Math.round(w*scale/2)*2,height=Math.round(h*scale/2)*2;if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}dirty=true}
let characterRendererLease=false;
function recoverMainPreview(){
 if(exporting||drawBusy)return;
 playing=false;generatedRuntime?.dispose();generatedRuntime=null;
 runtime?.dispose?.();runtime=null;
 previewFailures=0;previewRetryAt=0;contextRecoveries++;dirty=true;
 autoScale=mobilePreview?1/3:2/3;dimensions(screen);
 say('正在重新尝试预览，工程未修改');
}
$('retryPreview').onclick=recoverMainPreview;
function mainRuntime(){if(!generatedRuntime){generatedRuntime=makeGeneratedRuntime({mobile:mobilePreview,assetQuality:localRender?'original':mobilePreview?'1024':'2048',onContextLost:()=>{playing=false;previewRetryAt=performance.now()+1200;dirty=true;$('status').textContent='WebGL 恢复中';say('GPU 上下文丢失，已暂停预览并保留工程')},onContextRestored:()=>{contextRecoveries++;previewFailures=0;previewRetryAt=0;dirty=true}})}return generatedRuntime}
function seek(t,{duringFrame=false}={}){
 const next=clamp(t,0,duration());
 if(time!==next){time=next;dirty=true;updateClock()}
 if(!duringFrame)wakeBlockedPreview();
}
async function seekMedia(el,t){if(el.readyState<2)await new Promise((r,j)=>{const timer=setTimeout(()=>{clean();j(Error('素材读取超时'))},5000);const clean=()=>{clearTimeout(timer);el.removeEventListener('loadeddata',ok);el.removeEventListener('error',bad)};const ok=()=>{clean();r()};const bad=()=>{clean();j(Error('素材无法解码'))};el.addEventListener('loadeddata',ok);el.addEventListener('error',bad)});
 const target=clamp(t,0,Math.max(0,el.duration-.001));if(Math.abs(el.currentTime-target)<.012&&!el.seeking)return;await new Promise((r,j)=>{const timer=setTimeout(()=>{clean();j(Error('视频定位超时'))},5000);const clean=()=>{clearTimeout(timer);el.removeEventListener('seeked',ok);el.removeEventListener('error',bad)};const ok=()=>{clean();r()};const bad=()=>{clean();j(Error('视频定位失败'))};el.addEventListener('seeked',ok);el.addEventListener('error',bad);el.currentTime=target})}
function fit(g,img,w,h){const iw=img.videoWidth||img.naturalWidth,ih=img.videoHeight||img.naturalHeight;if(!iw||!ih)return;const s=Math.min(w/iw,h/ih);g.drawImage(img,(w-iw*s)/2,(h-ih*s)/2,iw*s,ih*s)}
function drawCaption(g,text,w,h,subtitle=true){
 const font=Math.round(Math.min(w*.035,h*.046));g.save();g.font='600 '+font+'px "PingFang SC","Noto Sans CJK SC",sans-serif';g.textAlign='center';g.textBaseline='middle';
 const lines=[];let line='';for(const char of Array.from(String(text))){if(char==='\n'||g.measureText(line+char).width>w*.86){if(line)lines.push(line);line=char==='\n'?'':char}else line+=char}if(line)lines.push(line);
 const step=font*1.38,top=h*(subtitle?.965:.80)-lines.length*step-font*.4;g.fillStyle='#081326dd';g.fillRect(w*.045,top-font*.2,w*.91,lines.length*step+font*.4);g.fillStyle='#f5f9ff';lines.forEach((s,i)=>g.fillText(s,w/2,top+step*(i+.5)));g.restore()
}
async function paintNativeMotion(g,clip,t,w,h,strict){
 const motion=clip.ir.motion;
 if(!motionFontsReady.has(motion))motionFontsReady.set(motion,prepareMotionText(motion).catch(e=>{motionFontsReady.delete(motion);throw e}));
 await motionFontsReady.get(motion);
 // Use the same independent landscape/portrait layout on preview and export. Legacy
 // square and 4:3 choose landscape composition with a fitted viewport in the renderer.
 drawMotion(g,motion,t,w,h);
 if(!strict&&clip.id===selected&&!playing&&motion.safeArea>0){
  const k=motion.safeArea;g.save();g.setLineDash([6,5]);g.strokeStyle='#90eadd80';g.lineWidth=1;g.strokeRect(w*k,h*k,w*(1-2*k),h*(1-2*k));g.restore();
 }
}
async function draw(canvas,g,t,strict=false,comparisonClips=null,compareFace=false){const w=canvas.width,h=canvas.height;g.globalAlpha=1;g.fillStyle='#081326';g.fillRect(0,0,w,h);if(!strict){$('footSlipStatus').hidden=true;delete screen.dataset.collision;delete screen.dataset.grasp;const graspStatus=$('cadGraspDiagnostic');if(graspStatus)graspStatus.textContent='当前帧无抓握事件';delete screen.dataset.presenterPosition;delete screen.dataset.handPose;delete screen.dataset.nlaWeights;delete screen.dataset.selectedObject;delete screen.dataset.cadMeasurements;delete screen.dataset.cameraState;visibleScene=null;gizmoHit=null;ikHit=null;boneHit=null;delete screen.dataset.gizmoAxes;delete screen.dataset.ikControls}let any=false;const framePlan=planFrameLayers(comparisonClips??clips,t,muted),{actors,actor,base,drawOrder}=framePlan;if(!strict){screen.dataset.actorClip=actor?.id??'';screen.dataset.nlaCount=String(actors.length);screen.dataset.sceneClip=base?.id??''}for(const c of drawOrder){const lt=localTime(c,t);g.globalAlpha=fadeAt(t-c.start,c.duration,c.fadeIn,c.fadeOut);if(c.kind==='scene'){if(c.ir?.motion&&!c.ir.objects.length){await paintNativeMotion(g,c,lt,w,h,strict);any=true;g.globalAlpha=1;continue}if(c.scene==='generated'){mainRuntime();configureQuality(generatedRuntime,strict);await generatedRuntime.prepare(c.ir);const layer=sampleGeneratedActorLayer(c,framePlan,t,strict?null:viewGesture);if(layer)await generatedRuntime.prepare(layer.ir);const debug=!strict&&$('animationInspector').open;g.drawImage(generatedRuntime.render(sceneFrameIR(c,strict?null:viewGesture),lt,w,h,debug?debugPass:(['beauty','ink','normal','depth','id','lighting','wire'].includes(c.style)?c.style:'beauty'),compareFace||!strict&&reviewFaceCamera&&$('reviewMarks')?.open?{yaw:-.17,pitch:-.043,zoom:1,face:true}:!strict?{...orbit,hand:handCloseup}:null,!strict&&(takeSession?.clip===c||layer&&takeSession?.clip===actor)?takeSession.frames.at(-1):null,layer),0,0,w,h);if(!strict&&(c.ir.presenter||layer)&&generatedRuntime.presenterDiagnostics){screen.dataset.presenterPosition=JSON.stringify(generatedRuntime.presenterDiagnostics.rootPosition);screen.dataset.handPose=JSON.stringify(generatedRuntime.presenterDiagnostics.handPose??{});if(generatedRuntime.presenterDiagnostics.collision)screen.dataset.collision=JSON.stringify(generatedRuntime.presenterDiagnostics.collision);if(generatedRuntime.presenterDiagnostics.grasp){const gr=generatedRuntime.presenterDiagnostics.grasp;screen.dataset.grasp=JSON.stringify(gr);const out=$('cadGraspDiagnostic');if(out&&gr.meshContact)out.textContent=gr.phase+' · 指尖至候选表面点误差 '+gr.surfaceError.map(v=>v.toFixed(3)).join(' / ')+' 场景单位（'+(gr.tipProxy?'含估算指尖':'骨骼端点')+'，非皮肤接触）'+(gr.targetPinchGap==null?'':' · 目标夹距 '+gr.targetPinchGap.toFixed(3)+' / 实测 '+gr.pinchGap.toFixed(3)+' / 偏差 '+gr.pinchGapError.toFixed(3))+(gr.contactRefinement?' · 独立接触误差 '+gr.contactErrorBefore.toFixed(3)+' → '+gr.contactErrorAfter.toFixed(3):'')+(gr.inwardAxisOffset?' · 接触轴内偏 '+gr.inwardAxisOffset.map(v=>v.toFixed(3)).join(' / ')+'（非网格穿模深度）':'')+(gr.meshCollisionAfter?' · 网格点代理 '+gr.meshCollisionStatus+' / 最大内部深度 '+(gr.meshCollisionBefore?.maxDepth?.toFixed(4)??'未知')+' → '+(gr.meshCollisionAfter.maxDepth?.toFixed(4)??'未知')+' / 未知点 '+gr.meshCollisionAfter.unknown+' · 胶囊代理 '+gr.meshCollisionAfter.capsuleCount+'（蒙皮拟合 '+gr.meshCollisionAfter.fittedCapsuleCount+'）'+' / 表面重叠 '+(gr.meshCollisionBefore?.maxSurfaceOverlap?.toFixed(4)??'未知')+' → '+(gr.meshCollisionAfter.maxSurfaceOverlap?.toFixed(4)??'未知')+'（非皮肤穿透深度）'+(gr.collisionFallback?' · 保留初始姿态':''):'')}if(generatedRuntime.presenterDiagnostics.nla)screen.dataset.nlaWeights=JSON.stringify(generatedRuntime.presenterDiagnostics.nla.layers);const feet=generatedRuntime.presenterDiagnostics.footSlip;if(feet&&(viewportMode==='bone'||viewportMode==='ik')){const out=$('footSlipStatus');out.hidden=false;out.textContent=Object.entries(feet).map(([side,f])=>(side==='Left'?'左脚':'右脚')+' '+(f.locked?'锁定偏差 '+f.anchorError.toFixed(3)+(f.slipSpeed==null?'':' / 滑速 '+f.slipSpeed.toFixed(3)+'/s'):'未锁定')).join(' · ')}}if(!debug||debugPass==='beauty'||debugPass==='ink')generatedOverlay(g,c.ir,lt,w,h,generatedRuntime.projectLabels());if(c.ir.motion)await paintNativeMotion(g,c,lt,w,h,strict);if(c.inspect&&!debug)drawTechnicalOverlay(g,c.ir,lt,w,h);if(!strict){visibleScene={clip:c,actor:layer?actor:(c.ir.presenter?c:null),ir:c.ir,time:t};screen.dataset.cameraState=JSON.stringify(generatedRuntime.cameraState);if(c.id===selected)$('cameraDirector')?.__cameraUpdate?.(generatedRuntime.cameraState);if(!playing&&!takeSession&&(!debug||debugPass==='beauty')){const selectedActor=layer?actor:(c.ir.presenter?c:null);if(objectId==='@presenter'&&selectedActor?.id===selected&&viewportMode!=='measure')drawSelection(g,selectedActor,w,h);else if(c.id===selected){if(viewportMode!=='measure'&&objectId!=='@presenter')drawSelection(g,c,w,h);if(c.ir.cad)drawCADMeasurements(g,c,w,h)}}const poseClip=layer?(actors.find(a=>a.id===selected)??actor):c;if(viewportMode==='ik'&&poseClip.ir.presenter&&poseClip.id===selected&&!playing&&(!takeSession||takeSession.clip===poseClip)&&!locked.has(poseClip.track)&&(!debug||debugPass==='beauty'))drawIK(g,poseClip,w,h);if(viewportMode==='bone'&&poseClip.ir.presenter&&poseClip.id===selected&&!playing&&(!takeSession||takeSession.clip===poseClip)&&!locked.has(poseClip.track))drawBones(g,poseClip,w,h)}if(debug)showInspector(layer&&actor.id===selected?actor:c,layer&&actor.id===selected?layer.time:lt)}else{if(!strict)visibleScene=null;runtime??=makeRuntime();g.drawImage(runtime.render(c.scene,lt,c,w,h),0,0,w,h);overlay(g,c,lt,w,h);}any=true}else if(c.kind==='video'||c.kind==='image'){if(!strict)visibleScene=null;const a=assetMap.get(c.asset);if(!a){if(strict)throw Error('缺少素材：'+c.name);g.globalAlpha=1;continue}if(c.kind==='video'){if(strict||!playing)await seekMedia(a.el,lt);else if(a.el.readyState>=2&&Math.abs(a.el.currentTime-lt)>.2)a.el.currentTime=lt; }else if(!a.el.complete||!a.el.naturalWidth){if(strict)await a.el.decode();else {dirty=true;g.globalAlpha=1;continue}}fit(g,a.el,w,h);any=true}else if(c.kind==='text'){drawCaption(g,c.text||c.name,w,h,c.track===4);any=true}g.globalAlpha=1}
 if(!strict&&$('animationInspector').open&&!clips.some(c=>c.scene==='generated'&&active(c,t)&&!muted.has(c.track))){$('frameData').textContent='当前时间没有生成场景';$('frameEvents').replaceChildren();delete $('frameEvents').dataset.signature;lastInspector=''}if(!any&&!strict&&!clips.length){mainRuntime();configureQuality(generatedRuntime,strict);await generatedRuntime.prepare(welcomeScene);g.drawImage(generatedRuntime.render(!viewGesture?.clip&&viewGesture?.draft?viewGesture.draft:rehearsalPose??welcomeScene,0,w,h,'beauty',orbit,viewGesture?.direct&&!viewGesture.clip&&viewGesture.draft?{...rehearsalFrame,position:viewGesture.draft.presenter.position}:rehearsalFrame),0,0,w,h);screen.dataset.presenterPosition=JSON.stringify(generatedRuntime.presenterDiagnostics.rootPosition);screen.dataset.handPose=JSON.stringify(generatedRuntime.presenterDiagnostics.handPose??{});if(viewportMode==='ik')drawIK(g,null,w,h);any=true}if(!strict)showFaceCoverage(screen.dataset.presenterPosition?generatedRuntime?.presenterDiagnostics?.face:null,canvas);if(!any){g.fillStyle='#7e99b4';g.font=Math.round(w*.03)+'px sans-serif';g.textAlign='center';g.fillText('添加科学动画或本地素材',w/2,h/2);g.textAlign='left'}}

// Render two project revisions through the production compositor, without loading either
// into the editor. An existing preview draw finishes before we take the renderer lock.
async function renderEditComparison({before,after,note}){
 const fps=note.fps===60?60:30, at=Number.isFinite(note.frame)?note.frame/fps:note.time;
 if(playing||exporting||takeSession||viewGesture)throw Error('暂停播放或录制后再对比画面');
 if(!before?.length||!after?.length||!Number.isFinite(at)||at<0)throw Error('没有可对比的有效帧');
 const latest=Math.max(endTime(before),endTime(after));
 const frame=Math.max(0,Math.min(at,latest-1/fps));
 if([before,after].some(p=>p.some(c=>c.kind==='video'&&active(c,frame)&&!muted.has(c.track))))throw Error('此帧有实拍视频：为避免移动当前素材播放头，只显示参数对比');
 const waitUntil=performance.now()+2500;
 while(drawBusy&&performance.now()<waitUntil)await new Promise(resolve=>setTimeout(resolve,20));
 if(drawBusy||playing||exporting||takeSession||viewGesture)throw Error('预览正忙，请稍后重试');
 const scale=Math.min(1,640/Math.max(screen.width,screen.height));
 const out=node('canvas');
 out.width=Math.max(2,Math.round(screen.width*scale));
 out.height=Math.max(2,Math.round(screen.height*scale));
 const g=out.getContext('2d');
 if(!g)throw Error('当前浏览器无法创建画面对比画布');
 const firstProject=projectSequence,firstModel=presenterAssetRevision();
 const current=()=>{
  if(firstProject!==projectSequence||firstModel!==presenterAssetRevision())throw Error('人物模型或工程已变化，请重新比较。');
  requireBorrowedActor(frame,before,after);
 };
 current();
 drawBusy=true;
 try{
  await draw(out,g,frame,true,before,note.objectId==='@presenter');
  current();
  const beforeImage=out.toDataURL('image/png');
  await draw(out,g,frame,true,after,note.objectId==='@presenter');
  current();
  return {before:beforeImage,after:out.toDataURL('image/png'),time:frame};
 }finally{releasePreviewBorrow()}
}
function drawCADMeasurements(g,c,w,h){
 const fmt=n=>Number(n.toPrecision(5))+' mm',readings=[];g.save();g.globalAlpha=1;g.strokeStyle='#54e4eb';g.fillStyle='#54e4eb';g.lineWidth=Math.max(2,w/640);g.font='bold '+Math.max(12,Math.round(w*.016))+'px sans-serif';
 const dot=p=>{if(!p)return;g.beginPath();g.arc(p[0]*w,p[1]*h,Math.max(4,w/200),0,Math.PI*2);g.fill()};
 for(const [i,m] of (c.ir.cad.measurements??[]).entries()){const d=generatedRuntime.cadMeasurement(m.a,m.b);if(!d)continue;readings.push(d.mm);const out=$('cadMeasureValue'+i);if(out)out.textContent=fmt(d.mm);if(!d.a||!d.b)continue;g.beginPath();g.moveTo(d.a[0]*w,d.a[1]*h);g.lineTo(d.b[0]*w,d.b[1]*h);g.stroke();dot(d.a);dot(d.b);const x=(d.a[0]+d.b[0])*w/2,y=(d.a[1]+d.b[1])*h/2;g.fillStyle='#152637';g.fillRect(x-4,y-22,g.measureText(fmt(d.mm)).width+8,24);g.fillStyle='#54e4eb';g.fillText(fmt(d.mm),x,y-5)}
 if(cadPending?.clip===c&&cadPending.ir===c.ir){const d=generatedRuntime.cadMeasurement(cadPending.a);if(d)dot(d.a)}g.restore();screen.dataset.cadMeasurements=JSON.stringify(readings);const world=$('cadWorldSize'),size=generatedRuntime.cadWorldSize(objectId);if(world&&size)world.textContent='当前帧世界坐标包围盒：'+size.map(v=>Number(v.toPrecision(5))).join(' × ')+' mm';
}
function drawSelection(g,c,w,h){const b=objectId==='@presenter'?generatedRuntime.presenterBounds():generatedRuntime.objectBounds(objectId);if(!b)return;const l=Math.max(0,b.left*w),r=Math.min(w,b.right*w),top=Math.max(0,b.top*h),bottom=Math.min(h,b.bottom*h);if(r<=l||bottom<=top)return;g.save();g.globalAlpha=1;g.strokeStyle='#ffca61';g.lineWidth=Math.max(2,w/600);g.setLineDash([8,5]);g.strokeRect(l,top,r-l,bottom-top);g.setLineDash([]);g.font='bold '+Math.max(13,Math.round(w*.014))+'px sans-serif';const name=objectId==='@presenter'?'ALAN · 大A':c.ir.objects.find(o=>o.id===objectId)?.name??'';g.fillStyle='#192331';g.fillRect(l,Math.max(0,top-24),Math.min(w-l,g.measureText(name).width+12),24);g.fillStyle='#ffca61';g.fillText(name,l+5,Math.max(16,top-7));g.restore();screen.dataset.selectedObject=objectId;drawGizmo(g,c,w,h)}
const gizmoModes={move:'position',rotate:'rotation',scale:'scale'};
const axisColors=['#ff6868','#5dde94','#64aaff'];
function drawGizmo(g,c,w,h){
 if(!gizmoModes[viewportMode]||locked.has(c.track)||objectId==='@camera'||objectId==='@presenter')return;
 const space=viewportMode==='move' ? $('gizmoSpace').value:'local',a=generatedRuntime.transformAxes(objectId,space);
 if(!a)return;gizmoHit={clip:c,id:objectId,center:a.center,axes:a.axes,mode:viewportMode};screen.dataset.gizmoAxes=JSON.stringify({center:a.center,axes:a.axes.map(x=>x.end)});
 g.save();g.globalAlpha=1;g.lineWidth=Math.max(2,w/320);g.font='bold '+Math.max(14,w/52)+'px sans-serif';
 for(let i=0;i<3;i++){const [x,y]=a.center,[ex,ey]=a.axes[i].end;g.strokeStyle=g.fillStyle=axisColors[i];g.beginPath();g.moveTo(x*w,y*h);g.lineTo(ex*w,ey*h);g.stroke();g.beginPath();g.arc(ex*w,ey*h,Math.max(5,w/160),0,Math.PI*2);g.fill();g.fillText('XYZ'[i],ex*w+8,ey*h-8)}
 g.restore();
}
function canvasPoint(e){const r=screen.getBoundingClientRect(),s=Math.min(r.width/screen.width,r.height/screen.height),w=screen.width*s,h=screen.height*s;return {x:e.clientX-r.left-(r.width-w)/2,y:e.clientY-r.top-(r.height-h)/2,w,h}}
function beginDirect(e){
 const p=canvasPoint(e),shown=visibleScene;
 if(!generatedRuntime||drawBusy||p.w<=0||p.h<=0)return null;
 if(shown&&(!clips.includes(shown.clip)||shown.clip.ir!==shown.ir||Math.abs(shown.time-time)>.01))return null;
 if(!shown&&clips.length)return null;
 const hit=generatedRuntime.directHit(p.x/p.w,p.y/p.h);if(!hit)return null;
 const actor=hit.id==='@presenter',clip=actor?shown?.actor:shown?.clip;
 if(!clip&&(!actor||clips.length))return null;
 if(clip&&locked.has(clip.track)){say('轨道已锁定，无法拖动');return null}
 const raw=clip?.ir??rehearsalPose??welcomeScene,lt=clip?Math.round(clamp(localTime(clip,time),0,raw.duration)*1000)/1000:0;
 const obj=actor?raw.presenter:raw.objects.find(o=>o.id===hit.id);if(!obj)return null;
 const tr=actor?null:raw.tracks.find(t=>t.object===hit.id&&t.property==='position');
 objectId=hit.id;if(clip)select(clip,'object');else dirty=true;
 say('已选择：'+(actor?'ALAN · 大A':obj.name)+' · 拖动移动');
 return {direct:true,actor,clip,raw,hit,lt,base:actor&&!clip?rehearsalFrame.position.slice():(tr?sample(tr.keys,lt):obj.position).slice(),record:!actor&&$('directAutoKey').checked,startPX:p.x,startPY:p.y};
}
function dragDirect(d,e){
 if(!d.moved&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<(e.pointerType==='touch'?7:4))return;
 const p=canvasPoint(e),delta=d.hit.delta(p.x/p.w,p.y/p.h);if(!delta||!delta.every(Number.isFinite))return;
 d.moved=true;const raw=structuredClone(d.raw),snap=$('gizmoSnap').checked;
 const shift=delta.map(x=>snap?Math.round(x*10)/10:x);
 const offset=v=>v.map((x,i)=>clamp(x+shift[i],-30,30));
 if(d.actor){
  raw.presenter.position=offset(d.clip?raw.presenter.position:d.base);
  if(raw.presenter.take)for(const f of raw.presenter.take)f.position=offset(f.position);
 }else{
  const obj=raw.objects.find(o=>o.id===d.hit.id),tr=raw.tracks.find(t=>t.object===d.hit.id&&t.property==='position');
  if(d.record){
   const track=tr??{object:obj.id,property:'position',keys:d.lt>0?[{time:0,value:obj.position.slice()}]:[]};
   if(!tr)raw.tracks.push(track);
   track.keys=track.keys.filter(k=>k.time!==d.lt);track.keys.push({time:d.lt,value:offset(d.base)});track.keys.sort((a,b)=>a.time-b.time);
  }else{
   obj.position=offset(obj.position);
   if(tr)for(const k of tr.keys)k.value=offset(k.value);
  }
 }
 d.draft=raw;dirty=true;
}
function finishDirect(d){
 // A selection can paint while the pointer is held, leaving its editing
 // affordances disabled by viewGesture. Repaint after release even when
 // the user only selected an object and created no draft/history edit.
 dirty=true;if(!d.draft)return;
 try{
  if(d.clip){updateIR(d.clip,d.draft);say((d.actor?'ALAN 位置':d.record?'位置关键帧':'对象位置')+'已保存 · 可撤销')}
  else{const raw=structuredClone(d.draft);raw.title='大A · 自定义场景';raw.presenter.take=[{...rehearsalFrame,position:raw.presenter.position.slice(),time:0}];const ir=validateScene(raw);addScene('generated',0,{name:ir.title,ir,duration:ir.duration});rehearsalPose=null;say('ALAN 已加入工程 · 可撤销')}
 }catch(err){say(err.message)}
}
function beginGizmo(e){
 const a=gizmoHit;if(!a||a.mode!==viewportMode||a.clip!==selectedClip()||locked.has(a.clip.track))return null;
 const p=canvasPoint(e),[cx,cy]=a.center;let hit=null;
 for(let i=0;i<3;i++){const axis=a.axes[i],dx=(axis.end[0]-cx)*p.w,dy=(axis.end[1]-cy)*p.h,l=Math.hypot(dx,dy);if(l<12)continue;const x=p.x-cx*p.w,y=p.y-cy*p.h,u=(x*dx+y*dy)/(l*l),dist=Math.hypot(x-dx*Math.max(.35,Math.min(1,u)),y-dy*Math.max(.35,Math.min(1,u)));if(dist<18&&(!hit||dist<hit.dist))hit={axis,i,dx,dy,l,dist}}
 if(!hit)return null;
 const clip=a.clip,property=gizmoModes[a.mode],raw=clip.ir,obj=raw.objects.find(o=>o.id===a.id),lt=Math.round(clamp(localTime(clip,time),0,raw.duration)*1000)/1000,tr=raw.tracks.find(t=>t.object===a.id&&t.property===property);
 return {...hit,clip,raw,object:a.id,property,lt,base:(tr?sample(tr.keys,lt):obj[property]).slice(),keyed:!!tr,originX:e.clientX,originY:e.clientY,mode:a.mode};
}
function dragGizmo(d,e){
 const amount=((e.clientX-d.originX)*d.dx+(e.clientY-d.originY)*d.dy)/(d.l*d.l),v=d.base.slice(),snap=$('gizmoSnap').checked;
 const round=(x,s)=>snap?Math.round(x/s)*s:x;
 if(d.mode==='move'){const move=round(amount*d.axis.length,.1);for(let i=0;i<3;i++)v[i]=clamp(v[i]+d.axis.delta[i]*move,-30,30)}
 else if(d.mode==='rotate')v[d.i]=clamp(v[d.i]+round(amount,Math.PI/12),-100,100);
 else v[d.i]=clamp(v[d.i]+round(amount,.1),.02,20);
 const raw=structuredClone(d.raw),obj=raw.objects.find(o=>o.id===d.object);
 if(d.keyed){const tr=raw.tracks.find(t=>t.object===d.object&&t.property===d.property);tr.keys=tr.keys.filter(k=>k.time!==d.lt);tr.keys.push({time:d.lt,value:v});tr.keys.sort((a,b)=>a.time-b.time)}else obj[d.property]=v;
 d.draft=raw;dirty=true;
}
const ikNames={LeftHand:'左手',RightHand:'右手',LeftFoot:'左脚',RightFoot:'右脚',Hips:'骨盆',Head:'头部朝向'};
let selectedBone='Head',boneHit=null,boneGroup='all',poseClipboard=null,handCloseup=null;
function drawBones(g,clip,w,h){
 const points=generatedRuntime.presenterBones().filter(p=>!handCloseup||p.name.startsWith(handCloseup+'Hand'));boneHit={clip,points};screen.dataset.boneCount=String(points.length);
 const select=$('boneSelect');if(select&&boneGroup==='all'&&select.dataset.signature!==points.map(p=>p.name).join('|')){const names=generatedRuntime.presenterDiagnostics.bones.map(p=>p.name);select.replaceChildren(...names.map(n=>new Option(n,n)));select.value=selectedBone;select.dataset.signature=points.map(p=>p.name).join('|')}
 g.save();g.globalAlpha=1;g.strokeStyle='#6bb6e3aa';g.lineWidth=Math.max(1,w/650);for(const [a,b] of generatedRuntime.presenterSkeleton()){g.beginPath();g.moveTo(a[0]*w,a[1]*h);g.lineTo(b[0]*w,b[1]*h);g.stroke()}
 for(const p of points){const chosen=p.name===selectedBone;g.fillStyle=chosen?'#ffcf77':'#80d8f7';g.beginPath();g.arc(p.x*w,p.y*h,chosen?7:3,0,Math.PI*2);g.fill();if(chosen){g.font='bold '+Math.max(13,w/72)+'px sans-serif';g.fillText(p.name,p.x*w+10,p.y*h-8)}}g.restore();
}
function setBoneKey(raw,bone,t,value){
 raw.presenter.boneTracks??=[];let tr=raw.presenter.boneTracks.find(x=>x.bone===bone);if(!tr){tr={bone,keys:[]};raw.presenter.boneTracks.push(tr);if(t>0)tr.keys.push({time:0,value:[0,0,0]})}const old=tr.keys.find(k=>k.time===t);tr.keys=tr.keys.filter(k=>k.time!==t);tr.keys.push({...old,time:t,value});tr.keys.sort((a,b)=>a.time-b.time)
}
function beginBone(e){
 if(!boneHit||boneHit.clip!==selectedClip())return null;const p=canvasPoint(e),hit=boneHit.points.map(q=>({...q,d:Math.hypot(p.x-q.x*p.w,p.y-q.y*p.h)})).sort((a,b)=>a.d-b.d)[0];if(!hit||hit.d>(e.pointerType==='touch'?24:14))return null;
 const clip=boneHit.clip,raw=clip.ir,lt=Math.round(clamp(localTime(clip,time),0,raw.duration)*1000)/1000;selectedBone=hit.name;const tr=raw.presenter.boneTracks?.find(x=>x.bone===hit.name);dirty=true;renderSceneObjects();return {boneDrag:true,clip,raw,lt,bone:hit.name,base:tr?sample(tr.keys,lt):[0,0,0],startX:e.clientX,startY:e.clientY};
}
function dragBone(d,e){const raw=structuredClone(d.raw),v=d.base.slice();const dx=e.clientX-d.startX,dy=e.clientY-d.startY;if(Math.hypot(dx,dy)<2)return;const axis=$('boneAxis')?.value??'xy';if(axis==='z')v[2]=clamp(v[2]+dx*.012,-Math.PI,Math.PI);else{v[0]=clamp(v[0]+dy*.012,-Math.PI,Math.PI);v[1]=clamp(v[1]+dx*.012,-Math.PI,Math.PI)}if(takeSession)d.lt=takeSession.frames.at(-1).time;setBoneKey(raw,d.bone,d.lt,v);d.draft=raw;dirty=true;if(takeSession)recordPoseDraft(d)}
function renderHandPosePanel(holder,c,blocked){
 const panel=node('details');panel.id='handPoseEditor';panel.append(node('summary','手势编辑 · 原始手指骨骼'));
 const side=node('select');side.append(new Option('左手','Left'),new Option('右手','Right'),new Option('双手','Both'));side.setAttribute('aria-label','选择手');
 const style=node('select');for(const k of HAND_POSES)style.append(new Option(HAND_LABELS[k],k));style.setAttribute('aria-label','手势预设');
 const weight=node('input');weight.type='range';weight.min=0;weight.max=1;weight.step=.05;weight.value=1;weight.setAttribute('aria-label','手势强度');
 const manual=node('input');manual.type='checkbox';manual.setAttribute('aria-label','启用单指自定义');
 const manualLabel=node('label','自定义五指弯曲');manualLabel.prepend(manual);
 const digitControls=HAND_DIGITS.map((d,i)=>{const l=node('label',['拇指','食指','中指','无名指','小指'][i]),v=node('input');v.type='range';v.min=0;v.max=1;v.step=.05;v.setAttribute('aria-label',l.textContent);l.append(v);return {l,v,d}});
 const sync=()=>{for(const {v,d} of digitControls){v.value=clamp((fingerCurl(style.value,d,2)-fingerCurl('open',d,2))/Math.max(.001,fingerCurl('fist',d,2)-fingerCurl('open',d,2)),0,1);v.disabled=blocked||!manual.checked}};
 const read=()=>{const key=side.value==='Both'?'Left':side.value,h=c.ir.presenter.handPose?.[key];style.value=h?.style??'relax';weight.value=h?.weight??1;manual.checked=!!h?.digits;sync();if(h?.digits)digitControls.forEach(({v},i)=>v.value=h.digits[i]);const keys=c.ir.presenter.handTracks?.[key];if(keys?.length){const v=sample(keys,clamp(localTime(c,time),0,c.ir.duration));manual.checked=true;digitControls.forEach(({v:input},i)=>{input.value=v[i];input.disabled=blocked});weight.value=v[5]}};side.onchange=read;style.onchange=sync;manual.onchange=()=>{for(const {v} of digitControls)v.disabled=blocked||!manual.checked};read();
 const save=node('button','应用手势');save.id='handPoseApply';save.disabled=blocked;save.onclick=()=>{try{const raw=structuredClone(c.ir);raw.presenter.handPose??={};for(const k of side.value==='Both'?['Left','Right']:[side.value])raw.presenter.handPose[k]={style:style.value,weight:Number(weight.value),...(manual.checked?{digits:digitControls.map(({v})=>Number(v.value))}:{})};updateIR(c,raw);say('手势已写入角色片段，支持工程保存与撤销')}catch(e){say(e.message)}};
 const clear=node('button','恢复自动手势');clear.disabled=blocked;clear.onclick=()=>{try{const raw=structuredClone(c.ir);delete raw.presenter.handPose;updateIR(c,raw)}catch(e){say(e.message)}};
 const ease=node('select');ease.setAttribute('aria-label','手势曲线');for(const [v,n] of [['smooth','平滑'],['linear','线性'],['hold','保持'],['bezier','Bézier']])ease.append(new Option(n,v));const axis=node('select');axis.setAttribute('aria-label','手势曲线通道');for(const [i,n] of ['拇指','食指','中指','无名指','小指','混合权重','全部'].entries())axis.append(new Option(n,String(i)));axis.value='6';const handles=[.25,.1,.75,.9].map((n,i)=>{const v=node('input');v.type='range';v.min=0;v.max=1;v.step=.01;v.value=n;v.setAttribute('aria-label','曲线控制点 '+(i+1));return v});
 const key=node('button','＋ 当前帧手势关键帧');key.id='handPoseKey';key.disabled=blocked;key.onclick=()=>{try{const raw=structuredClone(c.ir),at=Math.round(clamp(localTime(c,time),0,raw.duration)*1000)/1000;raw.presenter.handTracks??={};for(const name of side.value==='Both'?['Left','Right']:[side.value]){const keys=raw.presenter.handTracks[name]??[];const value=handChannel(style.value,Number(weight.value),manual.checked?digitControls.map(({v})=>Number(v.value)):null);if(!keys.length&&at>0)keys.push({time:0,value:[0,0,0,0,0,0],ease:'smooth'});raw.presenter.handTracks[name]=[...keys.filter(k=>k.time!==at),(()=>{const old=keys.find(k=>k.time===at),curve=handles.map(v=>Number(v.value));if(curve[0]>curve[2])throw Error('Bézier X 控制点需递增');const k={time:at,value,ease:ease.value};if(ease.value==='bezier'){if(axis.value==='6')k.bezier=curve;else{k.axisBezier=old?.axisBezier?.slice()??Array(6).fill(null);k.axisBezier[Number(axis.value)]=curve;k.bezier=old?.bezier??[.25,.25,.75,.75]}}return k})()].sort((a,b)=>a.time-b.time)}updateIR(c,raw);say('手势独立关键帧已保存')}catch(e){say(e.message)}};
 const close=node('button',handCloseup?'退出手部特写':'三维手部特写');close.id='handCloseup';close.onclick=()=>{handCloseup=handCloseup?null:side.value==='Right'?'Right':'Left';if(handCloseup){selectedBone=handCloseup+'HandIndex1';document.querySelector('.assistant')?.classList.remove('drawer-open');$('viewBone').click()}else{$('viewSelect').click();refresh()}dirty=true;};
 const erase=node('button','清除选定手势动画');erase.disabled=blocked;erase.onclick=()=>{try{const raw=structuredClone(c.ir);for(const name of side.value==='Both'?['Left','Right']:[side.value])if(raw.presenter.handTracks)delete raw.presenter.handTracks[name];updateIR(c,raw)}catch(e){say(e.message)}};
 const keys=node('div');keys.className='hand-key-list';for(const [name,track] of Object.entries(c.ir.presenter.handTracks??{}))for(const frame of track){const jump=node('button',(name==='Left'?'左':'右')+' '+frame.time.toFixed(2)+'s');jump.onclick=()=>seek(c.start+frame.time-c.offset);keys.append(jump)}
 panel.open=!!handCloseup;panel.append(side,style,weight,manualLabel,...digitControls.map(x=>x.l),ease,axis,...handles,save,key,clear,erase,close,keys,node('small','独立手势关键帧覆盖手指弯曲，不改变步态。特写使用主视口，骨骼 FK 拖动仍写入 Graph Editor。'));holder.append(panel);
}
function renderBonePanel(holder,c,blocked){
 const ir=c.ir;if(!ir.presenter)return;renderHandPosePanel(holder,c,blocked);const panel=node('details');panel.open=viewportMode==='bone';panel.append(node('summary','骨骼 FK · 局部旋转关键帧'));const list=node('select');list.id='boneSelect';
 const names=generatedRuntime?.presenterDiagnostics?.bones?.map(b=>b.name)??['Hips','Spine','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];const group=node('select');group.id='boneGroup';for(const [v,n] of [['all','全部骨骼'],['body','躯干 / 头部'],['arms','手臂 / 手指'],['legs','腿 / 足']])group.append(new Option(n,v));group.value=boneGroup;group.onchange=()=>{boneGroup=group.value;refresh()};panel.append(group);const match=n=>boneGroup==='all'||(boneGroup==='body'?/Hips|Spine|Neck|Head/.test(n):boneGroup==='arms'?/Shoulder|Arm|Hand/.test(n):/Leg|Foot|Toe/.test(n));for(const n of new Set([...names,...(ir.presenter.boneTracks??[]).map(x=>x.bone),selectedBone]))if(match(n)||n===selectedBone)list.append(new Option(n,n));list.value=selectedBone;list.onchange=()=>{selectedBone=list.value;refresh()};panel.append(list);
 const axis=node('select');axis.id='boneAxis';axis.append(new Option('视口拖动 X/Y','xy'),new Option('视口拖动 Z','z'));panel.append(axis);
 const tr=ir.presenter.boneTracks?.find(x=>x.bone===selectedBone),lt=Math.round(clamp(localTime(c,time),0,ir.duration)*1000)/1000,v=tr?sample(tr.keys,lt):[0,0,0],inputs=[];
 for(let i=0;i<3;i++){const label=node('label','局部 '+ 'XYZ'[i]+' (°)'),input=node('input');input.type='number';input.min=-180;input.max=180;input.step=1;input.value=String(Math.round(v[i]*180/Math.PI*100)/100);input.disabled=blocked;input.dataset.boneAxis=String(i);inputs.push(input);label.append(input);panel.append(label)}
 const save=node('button','写入骨骼关键帧');save.id='boneKey';save.disabled=blocked;save.onclick=()=>{try{const raw=structuredClone(ir);setBoneKey(raw,selectedBone,lt,inputs.map(i=>clamp(Number(i.value)*Math.PI/180,-Math.PI,Math.PI)));updateIR(c,raw);say('骨骼关键帧已写入')}catch(e){say(e.message)}};panel.append(save);
 for(const key of tr?.keys??[]){const line=node('button',key.time.toFixed(2)+'s · '+key.value.map(n=>Math.round(n*180/Math.PI)).join(' / '));line.onclick=()=>{seek(c.start+key.time-c.offset);renderSceneObjects()};panel.append(line)}
 const clear=node('button','清除选中骨骼通道');clear.disabled=blocked||!tr;clear.onclick=()=>{const raw=structuredClone(ir);raw.presenter.boneTracks=raw.presenter.boneTracks.filter(x=>x.bone!==selectedBone);updateIR(c,raw)};panel.append(clear);renderPoseTools(panel,c,lt,blocked);renderBoneGraph(panel,c,tr,blocked);holder.append(panel);
}
function renderPoseTools(panel,c,lt,blocked){
 const ir=c.ir,buttons=node('div');buttons.className='pose-buttons';
 const collect=()=>Object.fromEntries((ir.presenter.boneTracks??[]).map(tr=>[tr.bone,sample(tr.keys,lt)]));
 const write=(values,mirror=false)=>{try{const raw=structuredClone(ir);for(const [name,v] of Object.entries(values)){const bone=mirror?name.startsWith('Left')?'Right'+name.slice(4):name.startsWith('Right')?'Left'+name.slice(5):name:name;setBoneKey(raw,bone,lt,mirror?[v[0],-v[1],-v[2]]:v.slice())}updateIR(c,raw);say(mirror?'已镜像局部 FK 偏移（左右骨骼）':'已粘贴姿势关键帧')}catch(e){say(e.message)}};
 for(const [id,label,action] of [['poseCopy','复制姿势',()=>{poseClipboard=collect();say('已复制当前 FK 通道姿势');refresh()}],['posePaste','粘贴姿势',()=>write(poseClipboard??{})],['poseMirror','镜像姿势',()=>write(collect(),true)]]){const b=node('button',label);b.id=id;b.disabled=blocked||(id==='posePaste'&&!poseClipboard);b.onclick=action;buttons.append(b)}panel.append(buttons);
 for(const [key,label,def] of [['ikWeight','IK / FK 权重（1 = IK）',1],['footLock','足部二次校正权重',0],['balanceStrength','身体平衡强度',.25],['collisionStrength','手腕碰撞代理校正',0]]){const l=node('label',label),v=node('input');v.type='range';v.id=key;v.min=0;v.max=1;v.step=.05;v.value=ir.presenter[key]??def;v.disabled=blocked;const out=node('output',String(v.value));v.oninput=()=>out.textContent=v.value;v.onchange=()=>{const raw=structuredClone(ir);raw.presenter[key]=Number(v.value);updateIR(c,raw)};l.append(out,v);panel.append(l)}
 const analyze=node('button','分析整个角色片段足滑');analyze.id='footAnalyze';analyze.disabled=blocked;const results=node('div');results.id='footAnalysis';analyze.onclick=async()=>{if(!generatedRuntime||exporting||takeSession)return;analyze.disabled=true;results.textContent='计算支撑脚误差…';try{const rows=await generatedRuntime.analyzeFeet(c.ir,c.offset,c.offset+c.duration);const canvas=node('canvas');canvas.width=300;canvas.height=120;const g=canvas.getContext('2d'),actualMax=Math.max(0,...rows.flatMap(r=>Object.values(r.feet).map(f=>f.anchorError??0))),max=Math.max(.001,actualMax),maxSpeed=Math.max(0,...rows.flatMap(r=>Object.values(r.feet).map(f=>f.slipSpeed??0)));g.fillStyle='#0b1521';g.fillRect(0,0,300,120);for(const [side,color] of [['Left','#78d8e9'],['Right','#f6c06c']]){g.strokeStyle=color;g.beginPath();let active=false;rows.forEach((r,i)=>{const v=r.feet[side].anchorError;if(v==null){active=false;return}const x=8+i/Math.max(1,rows.length-1)*284,y=108-v/max*94;active?g.lineTo(x,y):g.moveTo(x,y);active=true});g.stroke()}const all=rows.flatMap(r=>Object.values(r.feet)).filter(f=>f.locked),mean=all.reduce((a,f)=>a+f.anchorError,0)/Math.max(1,all.length);results.replaceChildren(node('b','10 Hz · 支撑脚水平误差（场景单位）'),canvas,node('small','锁定样本 '+all.length+' / 最大 '+actualMax.toFixed(4)+' / 平均 '+mean.toFixed(4)+' / 峰值滑速 '+maxSpeed.toFixed(4)+'/s · 青左 / 黄右'));results.dataset.samples=String(rows.length)}catch(e){results.textContent=e.message}finally{analyze.disabled=false}};panel.append(analyze,results);
}
function renderBoneGraph(panel,c,tr,blocked){
 if(!tr?.keys.length)return;const host=node('details');host.open=true;host.append(node('summary','Graph Editor · 骨骼 XYZ'));const cv=node('canvas');cv.id='boneGraph';cv.width=300;cv.height=150;host.append(cv);const axis=node('select');axis.id='graphAxis';axis.append(new Option('XYZ 全部','all'),new Option('X','0'),new Option('Y','1'),new Option('Z','2'));const zoomIn=node('input');zoomIn.type='range';zoomIn.min=1;zoomIn.max=8;zoomIn.step=.25;zoomIn.value=1;zoomIn.id='graphZoom';const pan=node('input');pan.type='range';pan.min=0;pan.max=1;pan.step=.01;pan.value=0;pan.id='graphPan';host.append(axis,node('small','时间缩放'),zoomIn,node('small','平移'),pan);
 const selectedKeys=new Set(),rows=node('div'),checks=new Map();let selectionBox=null;const range=()=>{const span=c.ir.duration/Number(zoomIn.value);return [Number(pan.value)*(c.ir.duration-span),span]};function paint(){const [from,span]=range();const g=cv.getContext('2d'),w=cv.width,h=cv.height,pad=8,axes=axis.value==='all'?[0,1,2]:[Number(axis.value)],vals=tr.keys.flatMap(k=>axes.map(a=>k.value[a])),lo=Math.min(...vals)-.05,hi=Math.max(...vals)+.05,px=t=>pad+(t-from)/span*(w-2*pad),py=v=>h-pad-(v-lo)/(hi-lo)*(h-2*pad);g.fillStyle='#0a1421';g.fillRect(0,0,w,h);g.save();g.beginPath();g.rect(pad,pad,w-2*pad,h-2*pad);g.clip();for(const a of axes){g.strokeStyle=['#ff7777','#71dd9e','#7ab5ff'][a];g.beginPath();for(let i=0;i<=w-2*pad;i++){const v=sample(tr.keys,from+i/(w-2*pad)*span)[a];i?g.lineTo(pad+i,py(v)):g.moveTo(pad+i,py(v))}g.stroke();for(const k of tr.keys){g.fillStyle=selectedKeys.has(k.time)?'#ffcf76':g.strokeStyle;g.fillRect(px(k.time)-3,py(k.value[a])-3,6,6)}}g.restore();if(selectionBox){g.strokeStyle='#ffcf76';g.strokeRect(selectionBox.x,selectionBox.y,selectionBox.x2-selectionBox.x,selectionBox.y2-selectionBox.y)}return {px,py,axes}}axis.onchange=()=>paint();zoomIn.oninput=pan.oninput=()=>paint();const coords=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width*cv.width,(e.clientY-r.top)/r.height*cv.height]};cv.onpointerdown=e=>{if(blocked)return;const [x,y]=coords(e);selectionBox={x,y,x2:x,y2:y};cv.setPointerCapture(e.pointerId);e.preventDefault()};cv.onpointermove=e=>{if(!selectionBox)return;[selectionBox.x2,selectionBox.y2]=coords(e);paint()};cv.onpointerup=()=>{if(!selectionBox)return;const b=selectionBox,{px,py,axes}=paint(),x0=Math.min(b.x,b.x2)-4,x1=Math.max(b.x,b.x2)+4,y0=Math.min(b.y,b.y2)-4,y1=Math.max(b.y,b.y2)+4;selectedKeys.clear();for(const k of tr.keys){if(px(k.time)>=x0&&px(k.time)<=x1&&axes.some(a=>py(k.value[a])>=y0&&py(k.value[a])<=y1))selectedKeys.add(k.time);if(checks.has(k.time))checks.get(k.time).checked=selectedKeys.has(k.time)}selectionBox=null;paint()};cv.onpointercancel=()=>{selectionBox=null;paint()};paint();for(const k of tr.keys){const label=node('label',k.time.toFixed(3)+'s · '+k.value.map(v=>Math.round(v*180/Math.PI)).join(' / ')),check=node('input');check.type='checkbox';checks.set(k.time,check);check.onchange=()=>{check.checked?selectedKeys.add(k.time):selectedKeys.delete(k.time);paint()};label.prepend(check);rows.append(label)}host.append(rows);
 const all=node('button','全选关键帧');all.onclick=()=>{for(const v of rows.querySelectorAll('input')){v.checked=true;v.dispatchEvent(new Event('change'))}};host.append(all);
 const shift=node('input');shift.type='number';shift.step=.1;shift.value='0.1';shift.setAttribute('aria-label','批量移动时间（秒）');host.append(shift);
 const apply=(action)=>{try{if(!selectedKeys.size)throw Error('请先选择关键帧');const raw=structuredClone(c.ir),keys=raw.presenter.boneTracks.find(t=>t.bone===tr.bone).keys;if(action==='delete'){const next=keys.filter(k=>!selectedKeys.has(k.time));if(next.length)raw.presenter.boneTracks.find(t=>t.bone===tr.bone).keys=next;else raw.presenter.boneTracks=raw.presenter.boneTracks.filter(t=>t.bone!==tr.bone)}else if(action==='shift'){for(const k of keys)if(selectedKeys.has(k.time))k.time=Math.round(clamp(k.time+Number(shift.value),0,raw.duration)*1000)/1000;keys.sort((a,b)=>a.time-b.time);if(new Set(keys.map(k=>k.time)).size!==keys.length)throw Error('关键帧时间重叠')}else for(const k of keys)if(selectedKeys.has(k.time))k.ease=action;updateIR(c,raw)}catch(e){say(e.message)}};
 for(const [label,action] of [['移动选中','shift'],['删除选中','delete'],['线性','linear'],['缓入缓出','smooth'],['Bézier','bezier']]){const b=node('button',label);b.disabled=blocked;b.onclick=()=>apply(action);host.append(b)}
 if(tr.keys.length>1){const editor=node('div');renderBezierEditor(editor,c,'@bone',tr,blocked);host.append(editor)}panel.append(host);
}
function drawIK(g,clip,w,h){
 const points=generatedRuntime.presenterControls();ikHit={clip,points};screen.dataset.ikControls=JSON.stringify(points.map(({name,x,y})=>({name,x,y})));
 g.save();g.globalAlpha=1;g.font='bold '+Math.max(15,w/65)+'px sans-serif';g.lineWidth=Math.max(2,w/450);if($('showSkeleton').checked){g.strokeStyle='#78c9ffba';for(const [a,b] of generatedRuntime.presenterSkeleton()){g.beginPath();g.moveTo(a[0]*w,a[1]*h);g.lineTo(b[0]*w,b[1]*h);g.stroke()}}
 for(const p of points){const x=p.x*w,y=p.y*h,r=Math.max(7,w/100);g.fillStyle='#102b43';g.strokeStyle=p.name==='Head'?'#ffd67a':'#55dfd0';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#e8ffff';g.fillText(ikNames[p.name],x+r+3,y-r-2)}
 g.restore();
}
function beginIK(e){
 const hit=ikHit;if(!hit||hit.clip&&hit.clip!==selectedClip())return null;
 const p=canvasPoint(e),point=hit.points.map(q=>({...q,distance:Math.hypot(p.x-q.x*p.w,p.y-q.y*p.h)})).sort((a,b)=>a.distance-b.distance)[0];
 if(!point||point.distance>(e.pointerType==='touch'?36:22))return null;
 const raw=hit.clip?.ir??rehearsalPose??welcomeScene,lt=hit.clip?Math.round(clamp(localTime(hit.clip,time),0,raw.duration)*1000)/1000:0;
 return {ikDrag:true,clip:hit.clip,raw,point,lt,startPX:p.x,startPY:p.y};
}
function dragIK(d,e){
 const p=canvasPoint(e),q=d.point,world=generatedRuntime.unprojectControl(q.x+(p.x-d.startPX)/p.w,q.y+(p.y-d.startPY)/p.h,q.depth).map(x=>clamp(x,-30,30));
 const raw=structuredClone(d.raw);if(takeSession)d.lt=takeSession.frames.at(-1).time;raw.presenter.targets??={};
 let target=raw.presenter.targets[q.name];
 if(!target){target='alanIK_'+q.name;let i=1;while(raw.objects.some(o=>o.id===target))target='alanIK_'+q.name+'_'+i++;raw.presenter.targets[q.name]=target;raw.objects.push({id:target,name:ikNames[q.name]+' IK 控制',shape:'sphere',position:q.world,rotation:[0,0,0],scale:[.05,.05,.05],color:'#55dfd0',opacity:0,metalness:0,roughness:.5})}
 const obj=raw.objects.find(o=>o.id===target);let tr=raw.tracks.find(t=>t.object===target&&t.property==='position');
 if(!tr&&d.lt>0){tr={object:target,property:'position',keys:[{time:0,value:obj.position.slice()}]};raw.tracks.push(tr)}
 if(tr){tr.keys=tr.keys.filter(k=>k.time!==d.lt);tr.keys.push({time:d.lt,value:world});tr.keys.sort((a,b)=>a.time-b.time)}else obj.position=world;
 d.draft=raw;dirty=true;if(takeSession)recordPoseDraft(d);
}
const welcomeScene=presenterScene('walk');welcomeScene.cinema={studio:true,exposure:1,shadow:true,focus:8,aperture:0,vignette:0};
let rehearsal=false, rehearsalFrame=initialMotion();
welcomeScene.tracks=[];welcomeScene.captions=[];welcomeScene.objects.find(o=>o.id==='pointTarget').opacity=0;
// The end playhead is an exclusive boundary. Hold the last encoded frame
// without rewinding the clock, changing internal cuts or affecting rehearsal.
function previewSampleTime(t){
 if(playing||!clips.length)return t;
 const end=duration();
 return t<end?t:lastRenderFrameTime(end,frameRate);
}
function needsOriginalActor(source,sampleTime){
 return source.some(c=>c.ir?.presenter&&active(c,sampleTime)&&!muted.has(c.track)&&!c.nla?.disabled);
}
function requireBorrowedActor(sampleTime,...sources){
 const state=app.dataset.cloudActorState;
 if((state==='blocked'||state==='loading')&&sources.some(source=>needsOriginalActor(source,sampleTime)))
  throw Error(state==='loading'?'原版 Alan 正在加载，请稍后重试。':'原版 Alan 暂不可用，未用其他模型替代。');
}
function clearBlockedActorPreview(sampleTime){
 if(app.dataset.cloudActorState!=='blocked'||(clips.length&&
    !needsOriginalActor(clips,sampleTime)))return false;
 // Never substitute Alan or leave the last safe frame visible on an unsafe
 // cut. Clear hit targets as well as pixels, so stale controls cannot edit it.
 playing=false;dirty=true;
 const play=$('play');if(play.textContent!=='▶ 播放')play.textContent='▶ 播放';
 if(!faceAudition)for(const {el} of assetMap.values())if(el.paused===false)el.pause?.();
 syncNativeAudio();
 $('status').textContent='原版 Alan 暂不可用';
 ctx.clearRect(0,0,screen.width,screen.height);
 committedCharacter=null;visibleScene=null;gizmoHit=null;ikHit=null;boneHit=null;
 for(const field of ['paintedTime','sceneClip','actorClip','nlaCount','nlaWeights','presenterPosition',
  'gizmoAxes','ikControls','handPose','facePose','boneCount','selectedObject','cadMeasurements','cameraState','collision','grasp'])
  delete screen.dataset[field];
 return true;
}
const previewBuffer=node('canvas'),previewCtx=previewBuffer.getContext('2d',{alpha:false});let last=performance.now(),lastPreviewAt=0;
const historyPageReplace=url=>window.history.replaceState(null,'',url);
const currentPreviewStamp=()=>previewStamp(projectSequence,editEpoch,presenterAssetRevision(),time,screen.width,screen.height);
let committedCharacter=null;
const timelineFrame=previewTicket(loop);
const ordinaryPreviewAudio=createSinglePreviewAudio();
const currentSingleAudio=()=>singlePreviewAudio(clips,assetMap,muted);
async function loop(now){const dt=Math.max(0,Math.min(.25,(now-last)/1000));last=now;
 // A staged original must win the first paint: never flash the older actor
 // or create its GPU resources while restoring the project's model choice.
 if(openingDefaultActor||app.dataset.cloudActorState==='loading'){committedCharacter=null;return;}
 if(document.hidden||app.hidden||characterRendererLease||app.dataset.a3Special==='motion'){timelineFrame.request();return}
 const measuredPlaying=!!(playing||takeSession);if(measuredPlaying!==perfPlaying){perfPlaying=measuredPlaying;renderClock=performance.now();renderCount=0;renderMs=0;peakRenderMs=0;qualityState={scale:autoScale,bad:0,good:0}}
 let advancing=playing&&!exporting;
 const singleAudio=advancing&&!packagedEditor.example&&app.dataset.cloudActorState!=='blocked'&&
  ordinaryPreviewAudio.hasIntent()&&ordinaryPreviewAudio.matches(currentSingleAudio());
 // More than one eligible occurrence transfers the run back to the
 // unchanged legacy mixer; don't interrupt a still-audible stem on handoff.
 if(!singleAudio)ordinaryPreviewAudio.finish(!advancing&&!faceAudition);
 if(advancing){
  const next=singleAudio?ordinaryPreviewAudio.sample(time,dt):
   {time:packagedEditor.example?audioClock(time,dt,clips,assetMap,muted):time+dt};
  seek(next.time,{duringFrame:true});
  if(next.error){
   ordinaryPreviewAudio.finish();playing=false;advancing=false;
   say('声音未能开始或继续播放，请检查素材或浏览器声音权限后重试。');
  }else if(next.hold){
   if($('play').textContent!=='Ⅱ 暂停')$('play').textContent='Ⅱ 暂停';
   timelineFrame.request();return;
  }
  if(time>=duration())playing=false;
 }
 const sampleTime=previewSampleTime(time);
 if(clearBlockedActorPreview(sampleTime))return;
 if(advancing){for(const [key,a] of assetMap){if(a.kind==='image'||a.kind==='audio'&&singleAudio)continue;const c=clips.find(c=>c.asset===key&&active(c,time)&&!muted.has(c.track));if(c){a.el.muted=c.kind==='video';a.el.volume=c.gain??1;if(Math.abs(a.el.currentTime-localTime(c,time))>.25)a.el.currentTime=localTime(c,time);if(a.el.paused)a.el.play().catch(()=>{})}else if(!a.el.paused)a.el.pause()}}else if(!faceAudition)for(const a of assetMap.values())if(a.el.paused===false)a.el.pause?.();
 const playLabel=playing?'Ⅱ 暂停':'▶ 播放';if($('play').textContent!==playLabel)$('play').textContent=playLabel;
 // Modal previews own their own view (CAD borrows the renderer). Keep
 // dirty set so dismissal restores the committed frame and live hit targets.
 const monitorCovered=!playing&&!takeSession&&!generatedRuntime?.contextLost&&
  ($('scultaDialog')?.open||faceProStudio?.isOpen()||$('motionLibraryPro')?.open);
 if(!monitorCovered&&!exporting&&!drawBusy&&(dirty||playing)&&now>=previewRetryAt&&(!playing||now-lastPreviewAt>=(mobilePreview?1000/30:1000/60)-2)){
  drawBusy=true;dirty=false;lastPreviewAt=now;try{
   if(generatedRuntime?.contextLost){generatedRuntime.dispose();generatedRuntime=null;contextRecoveries++;autoScale=Math.min(autoScale,1/3);dimensions(screen)}
   if(previewBuffer.width!==screen.width||previewBuffer.height!==screen.height){previewBuffer.width=screen.width;previewBuffer.height=screen.height}
   const start=performance.now(),stamp=currentPreviewStamp();await draw(previewBuffer,previewCtx,sampleTime);
   // An edit, selection or model transition can occur during media decode.
   // Recheck the current sampled frame before publishing any of these pixels.
   if(clearBlockedActorPreview(previewSampleTime(time)))return;
   if(app.dataset.cloudActorState==='loading'){committedCharacter=null;dirty=true;return;}
   if(!previewIsCurrent(stamp,currentPreviewStamp())){
    committedCharacter=null;dirty=true;visibleScene=null;gizmoHit=null;ikHit=null;boneHit=null;
    delete screen.dataset.handPose;delete screen.dataset.paintedTime;
   }else{
   ctx.globalAlpha=1;ctx.drawImage(previewBuffer,0,0);
   const paintedActor=visibleScene?.actor;
   committedCharacter=paintedActor&&{actor:paintedActor,ir:paintedActor.ir,stamp};
   screen.dataset.paintedTime=String(stamp.time);productionPaint?.();const frameMs=performance.now()-start;if(playing&&!takeSession&&document.visibilityState==='visible')cinematicQuality.observe?.(frameMs,performance.now());else if(!takeSession&&!localRender)document.dispatchEvent(new Event('alan:frame-painted'));renderMs+=frameMs;peakRenderMs=Math.max(peakRenderMs,frameMs);renderCount++;const elapsed=performance.now()-renderClock;
   if(elapsed>=1000){const fps=renderCount*1000/elapsed,ms=renderMs/renderCount,out=$('previewPerf');screen.dataset.previewPerf=JSON.stringify({fps:perfPlaying?fps:null,meanRenderMs:ms,peakRenderMs,sampleFrames:renderCount,playing:perfPlaying,width:screen.width,height:screen.height});if(out)out.textContent=(playing||takeSession?Math.round(fps)+' FPS':'静态')+' · '+ms.toFixed(1)+' ms · '+screen.width+'×'+screen.height;renderClock=performance.now();renderCount=0;renderMs=0;peakRenderMs=0;
    if(previewScale===null&&(playing||takeSession)){qualityState=qualityStep({...qualityState,scale:autoScale},{fps,ms,target:mobilePreview?30:60,max:mobilePreview?1/3:2/3});if(Math.abs(qualityState.scale-autoScale)>.001){autoScale=qualityState.scale;qualityChanged=true}}}
   if(qualityChanged){qualityChanged=false;dimensions(screen);ctx.drawImage(previewBuffer,0,0,screen.width,screen.height)}previewError='';previewFailures=0;previewRetryAt=0;$('previewFailure').hidden=true;$('status').textContent='实时预览';screen.dataset.webglRecoveries=String(contextRecoveries);if(generatedRuntime){const stats=generatedRuntime.stats;screen.dataset.renderStats=JSON.stringify(stats);const gpu=$('gpuPerf');if(gpu)gpu.textContent='GPU '+(stats.gpuFrameMs==null?({'unsupported':'不支持计时','waiting':'采样中','disjoint':'计时失效','context-lost':'上下文丢失'}[stats.gpuTimerStatus]??stats.gpuTimerStatus):stats.gpuFrameMs.toFixed(2)+' ms（最近有效样本）')+' · '+stats.drawCalls+' Draw Calls · '+stats.triangles+' 三角形 · '+(stats.importedTextureBytes/1048576).toFixed(2)+' MiB 贴图基级 · LOD '+(stats.lodActive?'高/中/低 '+[stats.lodFull,stats.lodMedium,stats.lodLow].join('/')+' · 几何减少 '+stats.lodTrianglesSaved+' 三角形':'全精度');const sd=$('sectionDiagnostic');if(sd){const message={'off':'未开启或切面处于边界','box cap':'箱体封口','mesh cap':'闭合三角网格封口','empty':'无交线'}[stats.sectionDiagnostic];sd.textContent='剖切诊断 · '+(message??('未封口：'+stats.sectionDiagnostic))}}
   }
  }catch(e){
   committedCharacter=null;
   if(clearBlockedActorPreview(previewSampleTime(time)))return;
   playing=false;previewFailures++;previewRetryAt=performance.now()+Math.min(5000,500*2**Math.min(previewFailures,3));if(previewError!==e.message){
   previewError=e.message;
   const graphicsUnavailable=/WebGL context/i.test(e.message)&&!generatedRuntime?.contextLost;
   $('previewFailureMessage').textContent=graphicsUnavailable
    ?'此浏览器未能启动 3D 预览。工程未修改。若重试仍失败，请检查浏览器图形加速或换一个支持 WebGL2 的浏览器。'
    :'当前帧未能渲染。工程未修改。请重试预览。';
   say('预览已暂停：'+e.message+'；工程仍保留');
  }
  $('previewFailure').hidden=false;
  if(previewFailures<=2)dirty=true;$('status').textContent=generatedRuntime?.contextLost?'WebGL 恢复中':'预览错误'}finally{drawBusy=false}
 }syncNativeAudio();timelineFrame.request(dirty&&!playing&&!exporting&&!monitorCovered&&!drawBusy&&now>=previewRetryAt)}

function download(blob,name){const u=URL.createObjectURL(blob),a=node('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function load(raw,{externalLocalAudio=false}={}){const p=prepareEditableProject(raw,names);annotations=p.annotations;projectMediaRefs=p.mediaRefs;playing=false;releaseAssets();for(const a of p.assets??[])if(a.file instanceof Blob)assetMap.set(a.key,makeAsset(a.key,a.file));clips=p.clips;if((!localRender||!externalLocalAudio)&&clips.some(c=>c.kind==='audio'&&c.asset===nativeVoiceAsset))ensureNativeVoice();ratio=p.ratio;frameRate=p.fps??30;$('frameRate').value=String(frameRate);$('ratio').value=ratio;muted=new Set(p.muted??[]);locked=new Set(p.locked??[]);history=[];future=[];selected=null;time=0;dimensions(screen);refresh();rememberHydratedRevision(raw)}
$('search').oninput=renderLibrary;$('import').onclick=()=>$('file').click();$('file').onchange=async e=>{for(const f of e.target.files){if(!/^(video|audio|image)\//.test(f.type))continue;const k=id();assetMap.set(k,makeAsset(k,f))}refresh();scheduleSave();e.target.value=''};
$('sarDemo').onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const ir=validateScene(sarDemo);addScene('generated',time,{name:ir.title,ir,duration:ir.duration});$('mode').textContent='内置原创 SAR 示例 · 非实时 AI';say('示例已插入，支持编辑与导出')}catch(e){say(e.message)}};
const aiOrigin='http://localhost:8787';
$('providerTest').onclick=async()=>{try{const r=await fetch(aiOrigin+'/status',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('HTTP '+r.status);const p=await r.json();say((p.configured?'本机已配置 '+p.provider+' / '+p.model:'LLM 未配置')+' · MiniMax '+(p.voiceConfigured?'已配置':'未配置')+'（尚未验证调用）')}catch(e){say('本机服务不可达：'+e.message)}};
function updateIR(c,raw,{preserveName=false}={}){if(exporting||locked.has(c.track)||!clips.includes(c))throw Error('片段不可修改');const ir=validateScene(raw);change(()=>{c.ir=ir;if(!preserveName)c.name=ir.title;c.scene='generated'})}
function motionTitleBlock(c,source,{allowPlayback=false}={}){
 if(!c?.ir?.motion||c.scene!=='generated'||c.kind!=='scene'||c!==selectedClip()||source!==c.ir)return '片段已变化，请重新选择。';
 if(app.inert||exporting||generationBusy||takeSession||viewGesture||(!allowPlayback&&playing)||production.pending())
  return '请先暂停并结束导出、录制或草稿审阅。';
 if(locked.has(c.track)||muted.has(c.track)||c.nla?.disabled)return '请先解锁并启用动效所在轨道。';
 return '';
}
function motionFadeTarget(c){
 return {visibleStart:c.offset,visibleEnd:c.offset+c.duration,fps:frameRate,
  playhead:c.offset+cutPoint(time,frameRate)-c.start};
}
function writeMotionTitle(c,source,layerId,title,{allowPlayback=false}={}){
 const reason=motionTitleBlock(c,source,{allowPlayback});
 if(reason)throw Error(reason);
 const next=withMotionLayerTitle(source,layerId,title);
 if(next===source)return false;
 playing=false;updateIR(c,next,{preserveName:true});
 say('已更新动效文字，可撤销。');
 return true;
}
function renderBezierEditor(host,c,property,tr,blocked){
 host.replaceChildren();if(!tr||tr.keys.length<2)return;const select=node('select');select.id=property==='@bone'?'boneBezierSegment':'bezierSegment';for(let i=0;i<tr.keys.length-1;i++)select.append(new Option(tr.keys[i].time.toFixed(2)+' → '+tr.keys[i+1].time.toFixed(2)+'s',String(i)));
 const channel=node('select');if(property==='@bone'){channel.id='boneBezierAxis';channel.append(new Option('全部轴','all'),new Option('X 轴','0'),new Option('Y 轴','1'),new Option('Z 轴','2'));host.append(channel)}const cv=node('canvas');cv.id=property==='@bone'?'boneBezierHandles':'bezierHandles';cv.width=240;cv.height=140;cv.setAttribute('aria-label','可拖动 Bézier 控制柄');const out=node('output');let handles,drag=-1;const pad=14,W=cv.width-pad*2,H=cv.height-pad*2;
 let yMin=0,yMax=1;const px=x=>pad+x*W,py=y=>pad+(yMax-y)/(yMax-yMin)*H;const free=node('label','自由切线范围 −2…3'),toggle=node('input');toggle.type='checkbox';free.prepend(toggle);toggle.onchange=()=>{yMin=toggle.checked?-2:0;yMax=toggle.checked?3:1;paint()};
 function paint(){const g=cv.getContext('2d');g.fillStyle='#0a1421';g.fillRect(0,0,cv.width,cv.height);g.strokeStyle='#32465b';g.strokeRect(pad,pad,W,H);g.strokeStyle='#647993';g.beginPath();g.moveTo(px(0),py(0));g.lineTo(px(handles[0]),py(handles[1]));g.moveTo(px(1),py(1));g.lineTo(px(handles[2]),py(handles[3]));g.stroke();g.strokeStyle='#80d9f0';g.lineWidth=2;g.beginPath();g.moveTo(px(0),py(0));g.bezierCurveTo(px(handles[0]),py(handles[1]),px(handles[2]),py(handles[3]),px(1),py(1));g.stroke();for(let i=0;i<2;i++){g.fillStyle='#ffc66d';g.beginPath();g.arc(px(handles[i*2]),py(handles[i*2+1]),6,0,Math.PI*2);g.fill()}out.textContent=handles.map(v=>v.toFixed(2)).join(' · ')}
 function reset(){const key=tr.keys[Number(select.value)];handles=((property==='@bone'&&channel.value!=='all'?key.axisBezier?.[Number(channel.value)]:null)??key.bezier??[.25,.1,.75,.9]).slice();toggle.checked=handles[1]<0||handles[1]>1||handles[3]<0||handles[3]>1;yMin=toggle.checked?-2:0;yMax=toggle.checked?3:1;paint()}select.onchange=reset;channel.onchange=reset;
 function coords(e){const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width*cv.width,(e.clientY-r.top)/r.height*cv.height]}
 cv.onpointerdown=e=>{if(blocked)return;const [x,y]=coords(e),dist=[0,1].map(i=>Math.hypot(x-px(handles[i*2]),y-py(handles[i*2+1])));drag=dist[0]<dist[1]?0:1;if(dist[drag]>22){drag=-1;return}e.preventDefault();cv.setPointerCapture(e.pointerId)};
 cv.onpointermove=e=>{if(drag<0)return;const [x,y]=coords(e),i=drag*2;handles[i]=clamp((x-pad)/W,drag?handles[0]:0,drag?1:handles[2]);handles[i+1]=clamp(yMax-(y-pad)/H*(yMax-yMin),yMin,yMax);paint()};
 cv.onpointerup=()=>{if(drag<0)return;drag=-1;try{const raw=structuredClone(c.ir),key=(property==='@bone'?raw.presenter.boneTracks.find(t=>t.bone===tr.bone):raw.tracks.find(t=>t.object===objectId&&t.property===property)).keys[Number(select.value)];if(property==='@bone'&&channel.value!=='all'){key.axisBezier??=[null,null,null];key.axisBezier[Number(channel.value)]=handles.slice()}else{key.ease='bezier';key.bezier=handles.slice()}updateIR(c,raw);say('Bézier 曲线已保存')}catch(e){say(e.message)}};cv.onpointercancel=()=>{drag=-1;reset()};host.append(select,free,cv,out);reset()
}
function drawKeyCurve(canvas,keys,duration){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;g.fillStyle='#0a1421';g.fillRect(0,0,w,h);g.strokeStyle='#30445c';for(let i=1;i<5;i++){g.beginPath();g.moveTo(i*w/5,0);g.lineTo(i*w/5,h);g.stroke()}if(!keys.length)return;
 const vector=Array.isArray(keys[0].value),values=keys.flatMap(k=>vector?k.value:[k.value]),min=Math.min(...values),max=Math.max(...values),span=Math.max(.001,max-min);
 for(let axis=0;axis<(vector?3:1);axis++){g.strokeStyle=['#ff7777','#71dd9e','#7ab5ff'][axis];g.lineWidth=1.5;g.beginPath();for(let i=0;i<=w;i++){const v=sample(keys,i/w*duration),n=vector?v[axis]:v,y=h-8-(n-min)/span*(h-16);i?g.lineTo(i,y):g.moveTo(i,y)}g.stroke();for(const key of keys){const n=vector?key.value[axis]:key.value;g.fillStyle=g.strokeStyle;g.fillRect(key.time/duration*w-2,h-10-(n-min)/span*(h-16),4,4)}}
}
function renderElectricalPanel(holder,c,blocked){
 const box=node('details');box.append(node('summary','电学联动 · 归一化教学模型'));const e=c.ir.electrical,at=Math.round(clamp(localTime(c,time),0,c.ir.duration)*1000)/1000;const edit=(key,value)=>{const raw=structuredClone(c.ir);raw.electrical[key]=value;updateIR(c,raw)};
 const make=(id,label,value,min,max,step,fn)=>{const l=node('label',label),input=node('input');input.id=id;input.type='number';input.min=min;input.max=max;input.step=step;input.value=value;input.disabled=blocked;input.onchange=()=>fn(clamp(Number(input.value)||0,min,max));l.append(input);box.append(l)};
 make('electricDrain','归一化漏极偏置',e.drain,0,1,.05,v=>edit('drain',v));make('electricSpeed','载流子示意速度',e.speed,0,10,.1,v=>edit('speed',v));make('electricGate','当前时间栅控关键帧',sample(e.gate,at),0,1,.05,v=>{const keys=e.gate.filter(k=>k.time!==at);keys.push({time:at,value:v});keys.sort((a,b)=>a.time-b.time);if(keys.length>120)return say('最多120关键帧');edit('gate',keys)});
 box.append(node('small','金色箭头＝常规电流 D→S；蓝色粒子＝电子示意；紫色箭头＝阻断场指示。全部为归一化概念模型。'));holder.append(box)
}
function renderCinemaPanel(holder,c,blocked){
 const box=node('details');box.append(node('summary','电影级渲染 · 光影 / 景深'));const config=c.ir.cinema??{exposure:1,shadow:true,focus:8,aperture:0,vignette:0};
 const set=(key,value)=>{const raw=structuredClone(c.ir);raw.cinema={...config,[key]:value};updateIR(c,raw)};
 const group=node('label','场景模板');group.className='cinematic-set-field';
 const setPicker=node('select');setPicker.id='cinematicSet';setPicker.setAttribute('aria-label','场景模板');
 setPicker.append(new Option('选择模板…',''),...Object.entries(cinematicSets).map(([id,label])=>new Option(label,id)));
 setPicker.value=cinematicSetOf(c.ir);setPicker.disabled=blocked;
 setPicker.onchange=()=>{const preset=setPicker.value;if(!preset)return;try{
  updateIR(c,applyCinematicSet(c.ir,preset));say('已应用'+cinematicSets[preset]+'，可撤销');
 }catch(error){setPicker.value=cinematicSetOf(c.ir);say(error.message)}};
 group.append(setPicker);if(c.track!==7)box.append(group);

 for(const [k,name,min,max,step] of [['exposure','曝光',.5,2,.05],['focus','焦点距离',.1,40,.1],['aperture','景深模糊',0,1,.05],['vignette','暗角',0,1,.05],['environment','环境反射',0,1,.05],['bloom','高亮光晕',0,1,.05],['grade','电影色彩',0,1,.05],['environmentRotation','环境旋转（弧度）',-6.28,6.28,.05],['ssao','屏幕空间遮蔽近似',0,1,.05]]){const l=node('label',name),v=node('input');v.type='range';v.id='cinema-'+k;v.min=min;v.max=max;v.step=step;v.value=config[k]??0;v.disabled=blocked;v.onchange=()=>set(k,Number(v.value));l.append(v);box.append(l)}
 // Only the base clip owns lighting when the presenter is composited.
 const source=c.ir;
 if(c.track===1)for(const [key,[name,min,max,neutral]] of Object.entries(lightGains)){
  const label=node('label',name),v=node('input'),value=node('output');
  v.type='range';v.id='cinema-'+key;v.min=min;v.max=max;v.step=.01;v.value=config[key]??neutral;v.disabled=blocked;
  label.htmlFor=v.id;value.setAttribute('for',v.id);
  const show=()=>{value.textContent=Math.round(v.valueAsNumber*100)+'%';v.setAttribute('aria-valuetext',value.textContent)};
  v.oninput=show;show();
  v.onchange=()=>{
   try{
    if(exporting||locked.has(c.track)||c.ir!==source||selectedClip()!==c)throw Error('片段已变化，请重新选择');
    if(v.valueAsNumber===(config[key]??neutral))return;
    const ir=validateScene({...source,cinema:{...config,[key]:v.valueAsNumber}});
    change(()=>{c.ir=ir});
    const next=$(v.id);
    if(next){next.closest('details').open=true;next.focus({preventScroll:true})}
   }catch(e){say(e.message);renderSceneObjects()}
  };
  label.append(value,v);box.append(label);
 }
 const s=node('input');s.type='checkbox';s.checked=config.shadow;s.disabled=blocked;s.onchange=()=>set('shadow',s.checked);const l=node('label','真实阴影');l.prepend(s);box.append(l);const studio=node('input');studio.type='checkbox';studio.id='cinema-studio';studio.checked=!!config.studio;studio.disabled=blocked;studio.onchange=()=>set('studio',studio.checked);const sl=node('label','电影工作室三点布光 · 接触阴影');sl.prepend(studio);box.append(sl);const fx=node('input');fx.type='checkbox';fx.checked=!!config.fxaa;fx.disabled=blocked;fx.onchange=()=>set('fxaa',fx.checked);const fl=node('label','FXAA 边缘抗锯齿');fl.prepend(fx);box.append(fl);const lut=node('select');lut.id='cinemaLut';for(const [v,n] of [['neutral','原始'],['warm','暖色'],['cool','冷色'],['film','电影对比']])lut.append(new Option(n,v));lut.value=config.lut??'neutral';lut.disabled=blocked;lut.onchange=()=>set('lut',lut.value);const ll=node('label','色彩 LUT');ll.append(lut);box.append(ll);const hdr=node('input');hdr.id='environmentHDR';hdr.type='file';hdr.accept='.hdr';hdr.disabled=blocked;hdr.onchange=async()=>{try{if(!hdr.files?.[0])return;const info=await importEnvironment(hdr.files[0]);const raw=structuredClone(c.ir);raw.cinema={...config,environmentSource:'local',environment:config.environment||.8};updateIR(c,raw);say('HDRI 已导入当前会话：'+info.name+'；重载需重新导入')}catch(e){say(e.message)}finally{hdr.value=''}};const hl=node('label','本地 HDRI（会话级，桌面高质量预览）');hl.append(hdr);box.append(hl);const reset=node('button','恢复程序化环境');reset.disabled=blocked;reset.onclick=()=>set('environmentSource','studio');box.append(reset);if(config.section){const s=node('input');s.id='sectionValue';s.type='range';s.min=0;s.max=1;s.step=.01;s.value=sample(config.section.keys,clamp(localTime(c,time),0,c.ir.duration));s.disabled=blocked;s.onchange=()=>{const at=Math.round(clamp(localTime(c,time),0,c.ir.duration)*1000)/1000,raw=structuredClone(c.ir),keys=raw.cinema.section.keys;raw.cinema.section.keys=[...keys.filter(k=>k.time!==at),{time:at,value:Number(s.value)}].sort((a,b)=>a.time-b.time);updateIR(c,raw)};const sl=node('label','动态剖切 · 当前帧');sl.append(s);box.append(sl)}if(c.ir.presenter){const f=c.ir.presenter.face??{blink:true,expression:'neutral',gaze:1},m=node('select');m.id='faceExpression';m.append(...[['neutral','自然'],['happy','愉快'],['curious','好奇'],['serious','严肃']].map(([v,n])=>new Option(n,v)));m.value=f.expression??'neutral';m.disabled=blocked;m.onchange=()=>{const raw=structuredClone(c.ir);raw.presenter.face={...f,expression:m.value};updateIR(c,raw)};box.append(node('small','面部表情仅驱动模型实际存在的 Morph'),m);const current=f.expressionKeys?.length?sample(f.expressionKeys,clamp(localTime(c,time),0,c.ir.duration)):[0,0,0,0],controls=['微笑','抬眉','左眼眨眼','右眼眨眼'].map((n,i)=>{const l=node('label',n),v=node('input');v.type='range';v.min=0;v.max=1;v.step=.05;v.value=current[i];v.disabled=blocked;l.append(v);box.append(l);return v});const k=node('button','＋ 面部表情关键帧');k.id='faceExpressionKey';k.disabled=blocked;k.onclick=()=>{try{const raw=structuredClone(c.ir),at=Math.round(clamp(localTime(c,time),0,raw.duration)*1000)/1000;raw.presenter.face??={blink:true};const keys=raw.presenter.face.expressionKeys??[];raw.presenter.face.expressionKeys=[...keys.filter(k=>k.time!==at),{time:at,value:controls.map(v=>Number(v.value))}].sort((a,b)=>a.time-b.time);updateIR(c,raw)}catch(e){say(e.message)}};box.append(k)}holder.append(box)
}
// A receipt review is session-only and bound to the exact live export bytes.
function invalidateCadReview(){
 const out=$('cadReviewResult');if(out){out.textContent='工程状态已变化，请重新核对';delete out.dataset.status}
}
function appendCadReview(holder,c){
 const details=node('details');details.append(node('summary','外部证据对照（只读）'));
 details.append(node('small','仅支持无外部媒体、单一来源自述片段的工程。请从独立可信渠道取得回执 SHA-256，不要使用回执内自述指纹。对照不改变来源自述或授权。'));
 const pin=node('input'),file=node('input'),check=node('button','核对当前工程'),out=node('output','待核对');
 pin.id='cadReviewPin';pin.maxLength=64;pin.type='text';pin.autocomplete='off';pin.spellcheck=false;
 const pl=node('label','独立回执 SHA-256');pl.append(pin);
 file.id='cadReviewFile';file.type='file';file.accept='.json,application/json';const fl=node('label','外部对照回执 JSON');fl.append(file);
 out.id='cadReviewResult';out.setAttribute('aria-live','polite');check.id='cadReviewCheck';
 let generation=0;
 const reset=()=>{generation++;out.textContent='待核对';delete out.dataset.status};
 pin.addEventListener('input',reset);file.addEventListener('change',reset);
 check.onclick=async()=>{
  const run=++generation,stamp=projectSequence+':'+editEpoch;
  out.textContent='核对中';delete out.dataset.status;check.disabled=true;
  try{
   const input=file.files?.[0],expectedReceiptSha=pin.value.trim();
   if(!input||input.size>65536)throw Error('请选择不超过 64 KiB 的外部回执');
   if(assetMap.size||projectMediaRefs.length)throw Error('本版只支持无媒体依赖的 CAD 工程');
   const raw=await createProjectExport(structuredClone({clips,ratio,fps:frameRate,...reviewData(),muted:[...muted],locked:[...locked],...(clips.some(c=>c.ir?.motion)?{motionProjectVersion:1}:{})}),[],[]);
   const projectText=JSON.stringify(raw,null,2);
   if(projectText.length>64*1024*1024)throw Error('工程文件大小超限');
   const result=await reviewCadHandoff({projectBytes:new TextEncoder().encode(projectText),receiptBytes:new Uint8Array(await input.arrayBuffer()),expectedReceiptSha,selectedClipId:c.id});
   if(run!==generation||stamp!==projectSequence+':'+editEpoch||selectedClip()!==c||!out.isConnected)return;
   out.dataset.status=result.status;out.textContent='外部证据对照一致 · '+result.partCount+' 个部件。来源仍未验证；不代表权属或发布授权。';
  }catch(e){
   if(run===generation&&stamp===projectSequence+':'+editEpoch&&out.isConnected){out.dataset.status='rejected';out.textContent='未通过对照：'+e.message}
  }finally{check.disabled=false}
 };
 details.append(pl,fl,check,out);holder.append(details);
}
function renderSceneObjects(){buildSceneObjects();contextInspector.arrangeObject()}
function buildSceneObjects(){
 const holder=$('sceneObjects'),c=selectedClip();holder.replaceChildren();$('scienceReview').replaceChildren();$('irEditor').disabled=true;$('applyIR').disabled=true;
 if(!c||c.scene!=='generated'){holder.textContent='选择 AI 场景后编辑';$('source').value=sceneSource;$('irEditor').value='';return}
 const ir=c.ir,blocked=locked.has(c.track)||exporting;
 $('source').value=sourceModule(ir);$('irEditor').value=JSON.stringify(ir,null,2);$('irEditor').disabled=blocked;$('applyIR').disabled=blocked;
 if(ir.motion){
  renderNativeMotionInspector(holder,c,{blocked:blocked||!!takeSession,advanced:motionAdvanced,notice:say,fps:frameRate,
   localTime:()=>Math.max(0,Math.min(ir.duration,Math.round(localTime(c,time)*frameRate)/frameRate)),
   seek:t=>{playing=false;seek(c.start+t-c.offset)},
   commitTitle:(layerId,title)=>writeMotionTitle(c,ir,layerId,title,{allowPlayback:true}),
   commit:raw=>{if(takeSession)throw Error('录制时不能编辑动效');playing=false;updateIR(c,raw)},
   save:template=>download(new Blob([JSON.stringify({motionProjectVersion:1,ratio:template.motion.orientation==='portrait'?'9:16':'16:9',fps:frameRate,clips:[{id:id(),kind:'scene',scene:'generated',track:2,start:0,offset:0,duration:template.duration,name:template.title,ir:template}]},null,2)],{type:'application/json'}),'alan-motion-template.json')
  });
  if(!ir.objects.length)return;
 }
 for(const note of ir.review)$('scienceReview').append(node('p',note));renderBonePanel(holder,c,blocked);if(ir.version===2)renderCinemaPanel(holder,c,blocked);if(ir.electrical)renderElectricalPanel(holder,c,blocked);
 const list=node('select');list.id='objectSelect';list.append(new Option('相机','@camera'));for(const o of ir.objects)list.append(new Option(o.name,o.id));
 if(ir.presenter)list.append(new Option('ALAN · 大A','@presenter'));if(!['@camera',...(ir.presenter?['@presenter']:[]),...ir.objects.map(o=>o.id)].includes(objectId))objectId=ir.objects[0].id;
 list.value=objectId;list.onchange=()=>choose(list.value);holder.append(list);
 const tree=node('details');tree.className='object-tree';tree.open=true;tree.append(node('summary','场景对象树 · '+ir.objects.length+' 个对象'));
 const choose=id=>{contextInspector.request('object');objectId=id;refresh()};
 const item=(obj,depth,host)=>{const row=node('div');row.className='object-tree-row';row.style.paddingLeft=(depth*12)+'px';const b=node('button',obj.name);b.dataset.objectId=obj.id;b.setAttribute('aria-pressed',String(objectId===obj.id));b.onclick=()=>choose(obj.id);row.append(b);host.append(row);const children=ir.objects.filter(x=>x.parent===obj.id);if(children.length){const branch=node('details');branch.open=true;branch.append(node('summary','子对象 · '+children.length));for(const child of children)item(child,depth+1,branch);host.append(branch)}};
 if(ir.presenter)item({id:'@presenter',name:'ALAN · 大A'},0,tree);for(const obj of ir.objects.filter(x=>!x.parent))item(obj,0,tree);holder.append(tree);if(objectId==='@presenter'){holder.append(node('strong','ALAN · 角色整体'),node('small','直接拖动人物可移动站位；姿态模式可编辑手脚。已有动作轨迹将整体平移。'));const pose=node('button','编辑手脚姿态');pose.disabled=blocked;pose.onclick=()=>setViewMode('ik');holder.append(pose);return}
 if(ir.cad?.assembly){const assembly=node('details');assembly.id='cadAssembly';assembly.open=true;assembly.className='keyframe-panel';assembly.append(node('summary','源 CAD 装配树'),node('small','原始节点与网格引用；编辑器网格变换保持独立。'));const nodes=ir.cad.assembly,used=new Set();function branch(i,host){const a=nodes[i],d=node('details');d.open=true;d.append(node('summary',a.name+' · '+assemblyPartIds(nodes,i).length+' 部件'));for(const part of a.parts){used.add(part);const o=ir.objects.find(v=>v.id===part),b=node('button',o.name);b.dataset.cadPart=part;b.setAttribute('aria-pressed',String(objectId===part));b.onclick=()=>choose(part);d.append(b)}for(let j=i+1;j<nodes.length;j++)if(nodes[j].parent===i)branch(j,d);const ids=assemblyPartIds(nodes,i);if(ids.length){const axis=node('select');axis.append(...['x','y','z'].map(v=>new Option(v.toUpperCase(),v)));const distance=node('input');distance.type='number';distance.step='any';distance.placeholder='移动 mm';distance.setAttribute('aria-label','装配组移动距离（毫米）');const move=node('button','移动装配组');move.dataset.cadGroup=String(i);move.disabled=blocked;move.onclick=()=>{try{updateIR(c,translateCADGroup(c.ir,i,axis.value,Number(distance.value)));say('装配组移动已保存 · 可撤销')}catch(e){say(e.message)}};const controls=node('div');controls.className='cad-group-controls';controls.append(axis,distance,move);d.append(controls)}host.append(d)}branch(0,assembly);const missing=ir.objects.filter(o=>o.shape==='mesh'&&!used.has(o.id));if(missing.length)assembly.append(node('small','未关联源节点：'+missing.map(o=>o.name).join('、')));holder.append(assembly)}
 const camera=objectId==='@camera',o=camera?ir.camera:ir.objects.find(x=>x.id===objectId);
 const edit=(label,key,axis,min,max,step,type='number')=>{const l=node('label',label),input=node('input');input.type=type;input.dataset.objectProp=key+(axis==null?'':axis);input.value=axis==null?o[key]:o[key][axis];input.min=min;input.max=max;input.step=step;input.disabled=blocked;input.onchange=()=>{try{const next=structuredClone(ir),v=camera?next.camera:next.objects.find(x=>x.id===objectId),val=type==='color'?input.value:Number(input.value);if(axis==null)v[key]=val;else v[key][axis]=val;updateIR(c,next);say('基础属性已修改；同属性关键帧优先')}catch(e){say(e.message);renderSceneObjects()}};l.append(input);holder.append(l)};
 for(const k of camera?['position','target']:['position','rotation','scale'])for(let i=0;i<3;i++)edit(({position:'位置',target:'观察目标',rotation:'旋转(rad)',scale:'缩放'}[k])+' '+['X','Y','Z'][i],k,i,k==='scale'?.02:k==='rotation'?-100:-30,k==='scale'?20:k==='rotation'?100:30,.1);
 if(camera){installCameraDirector(holder,ir,{blocked,at:()=>clamp(localTime(c,time),0,ir.duration),seek:t=>{playing=false;seek(c.start+t-c.offset)},commit:raw=>updateIR(c,raw),actual:()=>visibleScene?.clip===c&&visibleScene.ir===c.ir?generatedRuntime?.cameraState:null,aspect:screen.width/screen.height,say});edit('视角 FOV','fov',null,20,80,1);if(ir.version===2){const af=node('select');af.id='cameraAutoFocus';af.append(new Option('手动焦距',''));if(ir.presenter)af.append(new Option('角色头部','@presenter'));for(const o of ir.objects)af.append(new Option(o.name,o.id));af.value=ir.camera.autoFocus??'';af.disabled=blocked;af.onchange=()=>{const raw=structuredClone(ir);if(af.value)raw.camera.autoFocus=af.value;else delete raw.camera.autoFocus;updateIR(c,raw)};const l=node('label','自动对焦目标');l.append(af);holder.append(l);const track=node('select');track.id='cameraTrackObject';track.append(new Option('关闭物体跟踪',''));for(const o of ir.objects)track.append(new Option(o.name,o.id));track.value=ir.camera.trackObject??'';track.disabled=blocked;track.onchange=()=>{const raw=structuredClone(c.ir);if(track.value)raw.camera.trackObject=track.value;else delete raw.camera.trackObject;updateIR(c,raw)};const tl=node('label','镜头实时跟踪对象');tl.append(track);holder.append(tl)}if(ir.version===2&&ir.presenter){const label=node('label','镜头模式'),mode=node('select');mode.id='cameraFollow';for(const [v,n] of [['off','固定 / 关键帧'],['presenter','角色跟拍'],['compose','角色自动构图']])mode.append(new Option(n,v));mode.value=ir.camera.follow??'off';mode.disabled=blocked;mode.onchange=()=>{const raw=structuredClone(ir);raw.camera.follow=mode.value;updateIR(c,raw)};label.append(mode);holder.append(label);const shot=node('select');shot.id='cameraShot';for(const [v,n] of [['wide','全景 / 自定义'],['medium','角色中景'],['close','角色特写']])shot.append(new Option(n,v));shot.value=ir.camera.shot??'wide';shot.disabled=blocked;shot.onchange=()=>{const raw=structuredClone(ir);raw.camera.shot=shot.value;updateIR(c,raw)};const sl=node('label','镜头景别');sl.append(shot);holder.append(sl)}}else{if(ir.version===2){const material=node('select');material.id='pbrMaterial';material.append(new Option('自定义',''));for(const [v,n] of [['metal','金属'],['plastic','塑料'],['glass','玻璃'],['pcb','PCB 阻焊'],['package','环氧塑封'],['copper','铜'],['ceramic','陶瓷'],['solder','焊锡'],['silicon','硅晶圆（示意）'],['gold','镀金'],['emissive','自发光']])material.append(new Option(n,v));material.value=o.material??'';material.disabled=blocked;material.onchange=()=>{const raw=structuredClone(ir),obj=raw.objects.find(x=>x.id===objectId);if(material.value){obj.material=material.value;Object.assign(obj,MATERIALS[material.value])}else delete obj.material;updateIR(c,raw)};const ml=node('label','PBR 材质预设');ml.append(material);holder.append(ml);const detail=node('input');detail.id='materialDetail';detail.type='range';detail.min=0;detail.max=1;detail.step=.05;detail.value=o.detail??0;detail.disabled=blocked;detail.onchange=()=>{const raw=structuredClone(ir);raw.objects.find(x=>x.id===objectId).detail=Number(detail.value);updateIR(c,raw)};const dl=node('label','微表面细节（程序化纹理）');dl.append(detail);holder.append(dl)}edit('材质颜色','color',null,0,1,1,'color');edit('透明度','opacity',null,0,1,.05);edit('金属度','metalness',null,0,1,.05);edit('粗糙度','roughness',null,0,1,.05)}
 if(ir.version===2&&!camera){
 installMaterialStudio(holder,{scene:ir,object:o,blocked,commit:raw=>updateIR(c,raw),say,preview:async(raw,canvas,valid)=>{if(exporting||playing||takeSession)throw Error('请暂停播放后预览材质');while(drawBusy&&valid()&&!exporting&&!playing&&!takeSession)await new Promise(r=>setTimeout(r,20));if(!valid()||exporting||playing||takeSession)return false;drawBusy=true;try{const runtime=mainRuntime();if(runtime.contextLost)throw Error('请先恢复主预览');visibleScene=null;gizmoHit=null;ikHit=null;boneHit=null;runtime.setQuality(cinematicQuality.quality());runtime.setLODPreview(false);const output=runtime.render(raw,0,canvas.width,canvas.height);if(!valid())return false;canvas.getContext('2d').drawImage(output,0,0);return true}finally{drawBusy=false;dirty=true}}});
 const pro=node('details');pro.className='keyframe-panel';pro.append(node('summary','材质 / 剖切 / 装配 / 镜头 Pro'));
 const safe=fn=>()=>{try{updateIR(c,fn());say('已更新可编辑工程，可撤销')}catch(e){say(e.message)}};
 const mapTypes={baseColor:'基础颜色 sRGB',normal:'法线',roughness:'粗糙度',metallic:'金属度',ao:'环境遮蔽',emissive:'自发光 sRGB',height:'高度（凹凸）',orm:'ORM 合并（R/AO G/粗糙 B/金属）'};
 const mapType=node('select');mapType.id='pbrMapType';mapType.append(...MAP_TYPES.map(x=>new Option(mapTypes[x],x)));const mapInput=node('input');mapInput.id='pbrMapFile';mapInput.type='file';mapInput.accept='image/png,image/jpeg,image/webp';
 const mapButton=node('button','导入本地 PBR 贴图');mapButton.onclick=()=>mapInput.click();mapInput.hidden=true;const mapStatus=node('small',Object.entries(o.maps??{}).map(([k,m])=>mapTypes[k]+' '+m.width+'×'+m.height).join('、')||'尚无贴图 · 工程内嵌');const budget=node('small','场景贴图 '+(textureBytes(ir)/1048576).toFixed(2)+' / '+(SCENE_TEXTURE_BYTES/1048576)+' MiB（RGBA，不含 Base64）');const resolution=node('select');resolution.id='pbrMapResolution';resolution.append(new Option('512px 高清','512'),new Option('256px 均衡','256'),new Option('128px 节省','128'));resolution.value=mobilePreview?'256':'512';const targetId=o.id;
 mapInput.onchange=async()=>{const file=mapInput.files?.[0],kind=mapType.value;try{if(!file)return;const data=await importTexture(file,Number(resolution.value));if(!clips.includes(c)||locked.has(c.track)||exporting)throw Error('场景不可修改');const raw=structuredClone(c.ir),m=raw.objects.find(x=>x.id===targetId);if(!m)throw Error('对象已删除');if(m.shape==='mesh'&&!m.geometry.uvs)throw Error('该导入网格缺少 UV 坐标');m.maps={...m.maps,[kind]:data};updateIR(c,raw);say('贴图已内嵌工程：'+mapTypes[kind]+' '+data.width+'×'+data.height)}catch(e){say(e.message)}finally{mapInput.value=''}};
 const removeMap=node('button','移除选中贴图');removeMap.onclick=safe(()=>{const raw=structuredClone(ir),m=raw.objects.find(x=>x.id===objectId);if(m.maps)delete m.maps[mapType.value];return raw});pro.append(mapType,resolution,mapButton,mapInput,mapStatus,budget,removeMap);for(const x of [mapType,resolution,mapInput,mapButton,removeMap])x.disabled=blocked;for(const [k,label,max,def] of [['normal','法线强度',4,1],['height','凹凸强度',.2,.04],['ao','AO 强度',1,1],['emissive','自发光强度',4,1]]){const l=node('label',label),v=node('input');v.type='range';v.min=0;v.max=max;v.step=.01;v.value=o.mapStrength?.[k]??def;v.disabled=blocked;v.onchange=safe(()=>{const raw=structuredClone(ir),m=raw.objects.find(x=>x.id===objectId);m.mapStrength={...m.mapStrength,[k]:Number(v.value)};return raw});l.append(v);pro.append(l)}
 const uv=o.uvTransform??{repeat:[1,1],offset:[0,0],rotation:0};for(const [key,index,label,min,max] of [['repeat',0,'UV 平铺 U',.1,16],['repeat',1,'UV 平铺 V',.1,16],['offset',0,'UV 偏移 U',-8,8],['offset',1,'UV 偏移 V',-8,8],['rotation',null,'UV 旋转(rad)',-6.2832,6.2832]]){const l=node('label',label),v=node('input');v.type='number';v.min=min;v.max=max;v.step=.1;v.value=index===null?uv[key]:uv[key][index];v.disabled=blocked;v.onchange=safe(()=>{const raw=structuredClone(ir),m=raw.objects.find(x=>x.id===objectId);m.uvTransform=structuredClone(uv);if(index===null)m.uvTransform[key]=Number(v.value);else m.uvTransform[key][index]=Number(v.value);return raw});l.append(v);pro.append(l)}
 const physical=o.physical??{};for(const [k,n,min,max,def] of [['clearcoat','清漆',0,1,0],['transmission','透射',0,1,0],['ior','折射率',1,2.5,1.5],['thickness','厚度',0,5,0],['anisotropy','各向异性',0,1,0]]){const l=node('label',n),v=node('input');v.type='range';v.min=min;v.max=max;v.step=.05;v.value=physical[k]??def;v.disabled=blocked;v.onchange=safe(()=>{const raw=structuredClone(ir),m=raw.objects.find(x=>x.id===objectId);m.physical={...m.physical,[k]:Number(v.value)};return raw});l.append(v);pro.append(l)}
 const axis=node('select');axis.append(...['x','y','z'].map(a=>new Option(a.toUpperCase(),a)));const secondary=node('select');secondary.append(new Option('单平面',''),...['x','y','z'].map(a=>new Option('第二平面 '+a.toUpperCase(),a)));const col=node('input');col.type='color';col.value=ir.cinema?.section?.capColor??'#d69b59';const section=node('button','创建动态剖切（闭合网格封口）');section.id='sectionProCreate';section.onclick=safe(()=>{if(secondary.value===axis.value)throw Error('请选择不同剖切轴');const raw=structuredClone(ir);raw.cinema={...raw.cinema,section:{object:objectId,axis:axis.value,cap:o.shape==='box'||o.shape==='mesh',capColor:col.value,...(secondary.value?{secondaryAxis:secondary.value}:{}),keys:[{time:0,value:0},{time:raw.duration/2,value:.6},{time:raw.duration,value:0}]}};return raw});const sd=node('small','剖切诊断 · 等待预览');sd.id='sectionDiagnostic';pro.append(axis,secondary,col,section,sd);
 const assembly=node('button','自动分离未动画部件并装配');assembly.id='assemblyPro';assembly.onclick=safe(()=>assemblyTracks(ir,ir.objects.filter(x=>x.opacity>0&&!/floor|board|pointTarget|glass/i.test(x.id)).map(x=>x.id),{axis:axis.value}));pro.append(assembly);
 const cam=node('select');cam.append(new Option('环绕','orbit'),new Option('推进','push'),new Option('横移','truck'));const move=node('button','替换镜头轨迹（可撤销）');move.id='cameraMovePro';move.onclick=safe(()=>cameraMove(ir,objectId,cam.value));pro.append(cam,move);for(const x of [axis,secondary,col,section,assembly,cam,move])x.disabled=blocked;holder.append(pro)
 }
 if(ir.cad){const panel=node('details');panel.className='keyframe-panel';panel.open=true;panel.append(node('summary','CAD 尺寸与资产来源'));if(ir.cad.lineage){const l=ir.cad.lineage,receipt=node('div');receipt.id='cadLineage';receipt.style.overflowWrap='anywhere';receipt.append(node('strong','未验证来源自述'),node('small','导入时文件 SHA-256：'+l.importedSha256),node('small','自述原件 SHA-256：'+l.claim.sourceSha256),node('small','自述衍生 ID：'+l.claim.derivedId));const part=l.parts.find(x=>x.objectId===objectId);if(part)receipt.append(node('small','所选部件自述 ID：'+part.claimedSourcePartId));receipt.append(node('small','此记录不代表来源、权属或资产认证。'));panel.append(receipt);appendCadReview(receipt,c)}if(ir.cad.favoriteSnapshot){const f=ir.cad.favoriteSnapshot,receipt=node('div');receipt.id='cadFavoriteSnapshot';receipt.style.overflowWrap='anywhere';receipt.append(node('strong','未验证静态收藏快照'),node('small','导入时 GLB SHA-256：'+f.importedSha256),node('small','当前自述便携收藏 SHA-256：'+f.claim.sourceFavoriteSha256));if(f.claim.history){receipt.append(node('small','历史导入 GLB 自述 SHA-256：'+f.claim.history.importedSha256),node('small','历史便携收藏自述 SHA-256：'+f.claim.history.sourceFavoriteSha256));if(f.claim.history.earlier)receipt.append(node('small','更早导入 GLB 自述 SHA-256：'+f.claim.history.earlier.importedSha256),node('small','更早便携收藏自述 SHA-256：'+f.claim.history.earlier.sourceFavoriteSha256),node('small','v3 回流快照可在本机工程中编辑保存，不支持进一步便携交接。'))}const part=f.parts.find(x=>x.objectId===objectId);if(part)receipt.append(node('small','所选部件自述 ID：'+part.claimedFavoritePartId));if(part?.claimedHistoricalFavoritePartId)receipt.append(node('small','历史部件自述 ID：'+part.claimedHistoricalFavoritePartId));if(part?.claimedEarliestFavoritePartId)receipt.append(node('small','更早部件自述 ID：'+part.claimedEarliestFavoritePartId));receipt.append(node('small','仅记录导入时的静态几何来源；编辑不会改变历史指纹。当前网格或工程需独立核验；不代表原件、动画、来源权属或资产认证。'));panel.append(receipt)}const fmt=a=>a.map(v=>Number(v.toPrecision(5))).join(' × ')+' mm';panel.append(node('p','原始网格整体包围盒：'+fmt(ir.cad.dimensionsMm)));if(!camera){const s=cadPartSize(ir,objectId);if(s){const p=node('p','所选部件局部包围盒（含基础缩放）：'+fmt(s));p.id='cadPartSize';panel.append(p);const original=cadPartSize(ir,objectId,true);if(original)panel.append(node('p','导入部件原始局部尺寸：'+fmt(original)));const world=node('p','当前帧世界坐标包围盒：等待预览');world.id='cadWorldSize';panel.append(world)}}if(!camera&&o.shape==='mesh'&&!o.parent){const hand=node('select');hand.id='cadGraspHand';hand.append(new Option('左手','Left'),new Option('右手','Right'));const axis=node('select');axis.id='cadGraspAxis';axis.append(new Option('自动表面候选',''));for(const g of meshGraspCandidates(o.geometry))axis.append(new Option(['X','Y','Z'][g.axis]+' 方向',''+g.axis));const create=node('button','创建大A器件抓握分镜（10秒）');create.id='cadGraspCreate';create.disabled=blocked;create.onclick=()=>{try{if(exporting||takeSession||locked.has(1))throw Error('场景轨道不可修改');const shot=cadGraspScene(c.ir,objectId,{side:hand.value,axis:axis.value===''?null:Number(axis.value)}),at=duration();addScene('generated',at,{name:shot.title,ir:shot,duration:shot.duration,track:1});seek(at);say('已追加真实器件展示分镜，原 CAD 场景保留')}catch(e){say(e.message)}};panel.append(node('small','抓握副本：教学缩放，真实网格表面候选，不保证物理接触。'),hand,axis,create)}if(ir.presenter?.grasps?.some(g=>g.vertices)){const diag=node('output','等待抓握帧');diag.id='cadGraspDiagnostic';panel.append(diag);for(const event of ir.presenter.grasps.filter(g=>g.vertices)){const mesh=ir.objects.find(v=>v.id===event.object),candidate=node('select');candidate.append(...meshGraspCandidates(mesh.geometry).map(g=>new Option(['X','Y','Z'][g.axis]+' 方向 · '+g.vertices.join('/'),g.vertices.join(','))));candidate.value=event.vertices.join(',');candidate.disabled=blocked;candidate.onchange=()=>{try{const raw=structuredClone(c.ir);raw.presenter.grasps.find(g=>g.object===event.object).vertices=candidate.value.split(',').map(Number);updateIR(c,raw)}catch(e){say(e.message)}};const hand=node('select');hand.append(new Option('左手','Left'),new Option('右手','Right'));hand.value=event.side;const fields=[['抓取开始（秒）',event.start],['释放结束（秒）',event.end],...event.place.map((v,i)=>['释放 '+['X','Y','Z'][i],v])].map(([label,value])=>{const l=node('label',label),n=node('input');n.type='number';n.step='.05';n.value=value;n.disabled=blocked;l.append(n);panel.append(l);return n});const apply=node('button','应用抓握时序及落点');apply.id='cadGraspApply';apply.disabled=blocked;hand.disabled=blocked;apply.onclick=()=>{try{const raw=structuredClone(c.ir),g=raw.presenter.grasps.find(g=>g.object===event.object);g.side=hand.value;g.start=Number(fields[0].value);g.end=Number(fields[1].value);g.place=fields.slice(2).map(v=>Number(v.value));updateIR(c,raw);say('抓握参数已保存 · 可撤销')}catch(err){say(err.message)}};panel.append(candidate,hand,apply)}}const startMeasure=node('button','开始两点测距');startMeasure.id='cadMeasureStart';startMeasure.disabled=blocked;startMeasure.onclick=()=>{$('viewMeasure').click()};const snapLabel=node('label','顶点吸附（18px 内）'),snapBox=node('input');snapBox.type='checkbox';snapBox.id='cadVertexSnap';snapBox.checked=true;snapLabel.prepend(snapBox);panel.append(startMeasure,snapLabel,node('small','点击模型两个表面点；测量随部件变换更新，可保存、撤销，预览标注不烧录进影片。'));for(const [i,m] of (ir.cad.measurements??[]).entries()){const row=node('div'),out=node('output','等待当前帧');out.id='cadMeasureValue'+i;const del=node('button','删除测量 '+(i+1));del.disabled=blocked;del.onclick=()=>{const raw=structuredClone(c.ir);raw.cad.measurements.splice(i,1);updateIR(c,raw)};row.append(node('small','测量 '+(i+1)+' · '),out,del);panel.append(row)}panel.append(node('small','网格包围盒近似，不是 CAD 公差或精密测量。来源分类由用户填写，未独立核实。'));const fields={};for(const [k,n] of [['partNumber','原厂型号'],['source','来源链接或说明'],['license','授权信息']]){const l=node('label',n),v=node('input');v.value=ir.cad[k]??'';v.maxLength=240;v.disabled=blocked;l.append(v);panel.append(l);fields[k]=v}const cls=node('select');cls.append(new Option('未核实外形','unverified'),new Option('用户标注原厂外形','manufacturer-exterior'),new Option('用户标注教学模型','teaching'));cls.value=ir.cad.classification;cls.disabled=blocked;panel.append(cls);const save=node('button','保存来源与收藏到本机器件库');save.id='cadSaveAsset';save.disabled=blocked;save.onclick=async()=>{try{if(exporting||locked.has(c.track)||!clips.includes(c))throw Error('片段不可修改');const raw=catalogEntry(c.ir,{...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])),classification:cls.value});const old=await listCAD();if(old.length>=20)throw Error('本机资产库最多20项，请先删除旧项');await putCAD({id:id(),scene:raw,favorite:true});updateIR(c,raw);say('CAD 来源已写入工程并收藏至本机');document.dispatchEvent(new Event('cad-catalog-changed'))}catch(e){say(e.message)}};panel.append(save);holder.append(panel)}
 const keys=node('div');keys.className='keyframe-panel';keys.append(node('strong','关键帧 · 当前时间写入'));
 const propSelect=node('select');propSelect.id='keyProperty';for(const k of camera?['position','target']:['position','rotation','scale','opacity'])propSelect.append(new Option(({position:'位置',target:'观察目标',rotation:'旋转',scale:'缩放',opacity:'透明度'})[k],k));
 const listKeys=node('div'),value=node('input');const bezierHost=node('div');const curve=node('canvas');curve.id='keyCurve';curve.width=240;curve.height=90;curve.setAttribute('aria-label','关键帧动画曲线');value.id='keyValue';value.placeholder='数值或 X,Y,Z';value.disabled=blocked;
 function showKeys(){const k=propSelect.value,tr=ir.tracks.find(t=>t.object===objectId&&t.property===k),lt=clamp(localTime(c,time),0,ir.duration);value.value=String(tr?sample(tr.keys,lt):o[k]);listKeys.replaceChildren();drawKeyCurve(curve,tr?.keys??[],ir.duration);renderBezierEditor(bezierHost,c,k,tr,blocked);
  for(const key of tr?.keys??[]){const row=node('div');row.className='key-row';const go=node('button',key.time.toFixed(2)+'s · '+String(key.value));go.onclick=()=>{playing=false;seek(c.start+key.time-c.offset);value.value=String(key.value)};const del=node('button','删除');del.disabled=blocked;del.onclick=()=>{try{const n=structuredClone(ir),i=n.tracks.findIndex(t=>t.object===objectId&&t.property===k);n.tracks[i].keys=n.tracks[i].keys.filter(x=>x.time!==key.time);if(!n.tracks[i].keys.length)n.tracks.splice(i,1);updateIR(c,n)}catch(e){say(e.message)}};const ease=node('select');ease.setAttribute('aria-label','关键帧插值');for(const [v,n] of [['linear','线性'],['smooth','缓入缓出'],['hold','保持'],['bezier','Bézier']])ease.append(new Option(n,v));ease.value=key.ease??'linear';ease.disabled=blocked;ease.onchange=()=>{const raw=structuredClone(ir);raw.tracks.find(t=>t.object===objectId&&t.property===k).keys.find(x=>x.time===key.time).ease=ease.value;updateIR(c,raw)};row.append(go,ease,del);listKeys.append(row)}}
 const write=node('button','＋ 当前时间关键帧');write.id='addKeyframe';write.disabled=blocked;write.onclick=()=>{try{const k=propSelect.value,lt=Math.round(clamp(localTime(c,time),0,ir.duration)*1000)/1000,n=structuredClone(ir);if(!value.value.trim())throw Error('请输入关键帧值');const v=k==='opacity'?Number(value.value):value.value.split(/[,，]/).map(x=>x.trim()===''?NaN:Number(x));let tr=n.tracks.find(t=>t.object===objectId&&t.property===k);if(!tr){tr={object:objectId,property:k,keys:[]};n.tracks.push(tr);if(lt>0)tr.keys.push({time:0,value:o[k]})}tr.keys=tr.keys.filter(x=>x.time!==lt);tr.keys.push({time:lt,value:v});tr.keys.sort((a,b)=>a.time-b.time);updateIR(c,n);say('关键帧已写入')}catch(e){say(e.message)}};
 propSelect.onchange=showKeys;keys.append(propSelect,value,write,curve,bezierHost,listKeys);holder.append(keys);showKeys();
}
$('applyIR').onclick=()=>{try{const c=selectedClip();if(!c||c.scene!=='generated')throw Error('请选择 AI 场景');updateIR(c,JSON.parse($('irEditor').value));say('Scene IR 已验证并应用')}catch(e){say(e.message)}};

// The bridge accepts data only, and never runs model-supplied JS/Python.
function importChat(raw){if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');if(typeof raw!=='string'||raw.length>1000000)throw Error('JSON 文件过大');const ir=validateScene(JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'')));addScene('generated',time,{name:ir.title,ir,duration:ir.duration});$('mode').textContent='人工 Chat / 文件导入 · 来源未验证';chatError='';say('已验证并插入 Scene IR；科学内容仍需人工审核')}
function makeTask(){const c=selectedClip();return taskText($('prompt').value,c?.scene==='generated'?c.ir:null)}
async function copyText(value){try{await navigator.clipboard.writeText(value);say('任务已复制')}catch{download(new Blob([value],{type:'text/plain'}),'alan-chat-task.txt');say('剪贴板不可用，已尝试下载任务')}}
$('copyTask').onclick=()=>copyText(makeTask());
$('saveTask').onclick=()=>download(new Blob([makeTask()],{type:'text/plain'}),'alan-chat-task.txt');
$('importChat').onclick=()=>{try{importChat($('chatResult').value)}catch(e){chatError=e.message;say('验证失败：'+e.message)}};
$('importChatFile').onclick=()=>$('chatFile').click();
$('chatFile').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>1000000)throw Error('文件过大');importChat(await f.text())}catch(err){chatError=err.message;say('验证失败：'+err.message)}finally{e.target.value=''}};
$('repairTask').onclick=()=>copyText(makeTask()+'\n请修复上次验证错误：'+(chatError||'暂无具体错误')+'\n只返回完整 JSON。');
for(const [id,kind] of [['ikDemo','two-bone'],['fabrikDemo','fabrik'],['xpbdDemo','xpbd'],['pbdDemo','pbd']])$(id).onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const ir=validateScene(dynamicsScene(kind));addScene('generated',time,{name:ir.title,ir,duration:ir.duration});$('mode').textContent='内置真实数值求解 · 非实时 AI';say('已插入可编辑动力学工程；在 Scene IR 或关键帧面板修改参数')}catch(e){say(e.message)}};
$('rigDemo').onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const ir=rigScene();addScene('generated',time,{name:ir.title,ir,duration:ir.duration});$('mode').textContent='内置代码生成 · 非实时 AI';say('Scene IR 2.0 层级场景已插入')}catch(e){say(e.message)}};
for(const [id,motion] of [['alanWalk','walk'],['alanWave','wave']])$(id).onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const ir=presenterScene(motion);ir.title=motion==='walk'?'大A · 固定步态实验':'大A · 程序化挥手';addScene('generated',time,{name:ir.title,ir,duration:ir.duration});say('程序化动作，可逐帧检查四肢 IK')}catch(e){say(e.message)}};
$('alanPresenter').onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const ir=presenterScene();addScene('generated',time,{name:ir.title,ir,duration:ir.duration});$('mode').textContent='真实授权大A模型 · 程序化 IK';say('可编辑左右手目标及关键帧，打开走进动画查看四肢误差')}catch(e){say(e.message)}};

let takeSession=null,punchRequest=null,lastPunch=null;
const held=new Set(),touchHeld=new Map(),keyDir={KeyW:'up',KeyA:'left',KeyS:'down',KeyD:'right',ArrowUp:'up',ArrowLeft:'left',ArrowDown:'down',ArrowRight:'right',ShiftLeft:'run',ShiftRight:'run'};
let pendingAction=null,stickPointer=null,stickAxes={x:0,z:0};
function resetStick(){stickPointer=null;stickAxes={x:0,z:0};$('motionKnob').style.transform='translate(-50%,-50%)'}
function clearMotion(){held.clear();touchHeld.clear();pendingAction=null;resetStick()}
function readMotion(){const all=new Set([...held].map(k=>keyDir[k]).filter(Boolean).concat([...touchHeld.values()]));const input={...Object.fromEntries([...all].map(k=>[k,true])),...stickAxes,action:pendingAction};pendingAction=null;return input}
function canRehearse(){return !exporting&&!playing&&!clips.length&&!takeSession}
function rehearseTick(){if(!canRehearse()){if(rehearsal)clearMotion();rehearsal=false;return}if(!rehearsal)return;rehearsalFrame=advanceMotion(rehearsalFrame,readMotion());dirty=true;motionStatus('自由演练 · '+({idle:'待机',walk:'行走',run:'奔跑',wave:'挥手',jump:'跳跃'}[rehearsalFrame.mode])+' · 未写入工程');}
setInterval(rehearseTick,MOTION_STEP*1000);

function naturalPerformanceDemo(){
 if(exporting||takeSession||locked.has(7))return say('角色轨道不可修改');
 try{const at=time,ir=naturalPerformanceScene();addScene('generated',at,{track:7,name:ir.title,ir,duration:30});seek(at);say('已插入30秒连续表演，口型按字幕估算，未配音。可拖动时间轴检视和导出')}catch(e){say(e.message)}
}
function naturalMotionDemo(){
 if(exporting||takeSession||locked.has(7))return say('角色轨道不可修改');
 const at=time,actions=['idle','walk','run','wave','explain','point'];const next=[];let start=at;
 for(const action of actions){const ir=motionAssetIR(action,2,1,1);ir.title='自然动作 · '+MOTION_LIBRARY.find(x=>x.id===action).label;ir.camera.follow='compose';if(action==='point'){const target=ir.objects.find(o=>o.id===ir.presenter.target);target.position=[-.1,1.35,.35]}next.push({id:id(),track:7,kind:'scene',scene:'generated',name:ir.title,start,duration:2,offset:0,ir:validateScene(ir)});start+=2}
 change(()=>{clips.push(...next);selected=next[0].id});seek(at);say('已插入12秒自然动作检视：待机、行走、跑步、挥手、讲解、指向')
}
function motionAssetIR(key,seconds=2,speed=1,loops=1){
 const ir=presenterScene('walk');ir.title='大A · '+MOTION_LIBRARY.find(x=>x.id===key).label;ir.tracks=[];ir.captions=[];ir.labels=[];ir.objects.find(o=>o.id==='pointTarget').opacity=0;
 let take=authorMotion(key,{duration:seconds,speed});
 for(let i=1;i<loops;i++)take=concatenateMotion(take,authorMotion(key,{duration:seconds,speed}));
 ir.duration=Math.max(1,take.at(-1).time);ir.presenter.take=take;return validateScene(ir);
}
function motionOptions(){return {seconds:clamp(Number($('motionLength')?.value)||2,1,10),speed:clamp(Number($('motionSpeed')?.value)||1,.25,2),loops:Math.round(clamp(Number($('motionLoops')?.value)||1,1,5))}}
function insertMotion(key,at=time){
 if(exporting||takeSession||locked.has(7))return say('角色轨道不可修改');
 try{const {seconds,speed,loops}=motionOptions(),ir=motionAssetIR(key,seconds,speed,loops);addScene('generated',at,{track:7,name:ir.title,ir,duration:ir.duration});seek(at);say('已插入独立角色动画轨道')}catch(e){say(e.message)}
}
function appendMotion(key){
 try{const c=selectedClip();if(!c?.ir?.presenter?.take||c.offset!==0||Math.abs(c.duration-c.ir.duration)>.01)throw Error('请选择未裁剪的角色动作片段，再混合');
 const {seconds,speed,loops}=motionOptions(),next=motionAssetIR(key,seconds,speed,loops),raw=structuredClone(c.ir);
 raw.presenter.take=concatenateMotion(raw.presenter.take,next.presenter.take,raw.presenter.blendDuration??.3);raw.duration=raw.presenter.take.at(-1).time;const ir=validateScene(raw);
 if(exporting||takeSession||locked.has(c.track))throw Error('片段不可修改');
 change(()=>{c.ir=ir;c.duration=ir.duration;c.name=ir.title+' · 混合'});say('动作已接续并混合骨骼 · '+(raw.presenter.blendDuration??.3)+' 秒平滑过渡')
 }catch(e){say(e.message)}
}
function installScienceStudio(host){
 installGuidedScience(host,{
  notice:say,
  context(){
   if(exporting||takeSession||generationBusy)throw Error('请等待导出、录制或生成完成');
   playing=false;
   return {ratio,fps:frameRate,at:clips.length?duration():0};
  },
  insert({at},film,audio){
   if(exporting||takeSession||generationBusy||at!==(clips.length?duration():0)||film.ratio!==ratio||film.fps!==frameRate)
    throw Error('工程已改变，请重新打开向导');
   if([1,4,7,...(audio?[5]:[])].some(t=>locked.has(t)||muted.has(t)))
    throw Error('请先解锁并启用科学、字幕、角色及所需的旁白轨道');
   const batch=film.clips.map(c=>({...c,id:id(),start:at+c.start}));
   const key=audio?id():null;
   if(audio)batch.push({id:id(),kind:'audio',track:5,name:audio.file.name,asset:key,start:at,duration:audio.duration,offset:0,gain:1});
   change(()=>{
    if(audio)assetMap.set(key,makeAsset(key,audio.file));
    clips.push(...batch);selected=batch[0].id;
   });
   seek(at);
  }
 });
 const panel=node('details');panel.id='scienceStudio';panel.append(node('summary','科普电影工厂 · 一句话生成'));
 const prompt=node('textarea');prompt.id='sciencePrompt';prompt.rows=3;prompt.value='制作一部60秒的 GaN 氮化镓科普视频，解释异质结、2DEG 和高频开关。';
 const seconds=node('input');seconds.id='scienceSeconds';seconds.type='number';seconds.min=6;seconds.max=60;seconds.step=1;seconds.value=60;
 const model=node('select');model.id='scienceModel';model.append(...ELECTRONICS.map(([id,name])=>new Option(name,id)));
 const cut=node('input');cut.id='scienceSection';cut.type='range';cut.min=.15;cut.max=1;cut.step=.05;cut.value=1;
 const explode=node('input');explode.id='scienceExplode';explode.type='range';explode.min=0;explode.max=2;explode.step=.1;explode.value=0;
 const modelControls=node('section');modelControls.id='scienceModelControls';modelControls.setAttribute('aria-label','参数化科学模型');
 for(const [name,input] of [['成片时长（秒）',seconds],['科学模型',model],['剖切显示深度',cut],['爆炸分离',explode]]){const label=node('label',name);label.append(input);modelControls.append(label)}
 const drift=node('input');drift.id='scienceNMOSDrift';drift.type='checkbox';
 const driftLabel=node('label','演示电子漂移（定性）');driftLabel.append(drift);modelControls.append(driftLabel);
 function updateDrift(){
  const available=model.value==='mosfet';driftLabel.hidden=!available;drift.disabled=!available;
  driftLabel.style.display=available?'':'none';
  if(!available)drift.checked=false;
 }
 model.addEventListener('change',updateDrift);updateDrift();
 const make=node('button','＋ 插入参数化科学模型');make.id='scienceInsert';make.onclick=()=>{try{if(exporting||takeSession||generationBusy||viewGesture||app.inert)throw Error('请先结束当前操作');if(locked.has(1))throw Error('目标轨道已锁定');const ir=electronicsScene(model.value,{duration:Number(seconds.value),section:Number(cut.value),explode:Number(explode.value),carriers:!drift.disabled&&drift.checked});addScene('generated',time,{name:ir.title,ir,duration:ir.duration});say('可编辑科学模型已插入')}catch(e){say(e.message)}};
 modelControls.append(make);panel.append(modelControls);
 const film=node('button','生成完整科普影片');film.id='scienceFilm';film.className='primary';const status=node('output');status.id='scienceFilmStatus';
 film.onclick=()=>{try{if(exporting||takeSession||[1,4,7].some(i=>locked.has(i)))throw Error('请解锁科学、字幕、角色轨道');const p=createScienceFilm(prompt.value,{duration:Number(seconds.value),ratio,fps:frameRate}),at=time;change(()=>{for(const item of p.clips)clips.push({...item,id:id(),start:at+item.start});selected=clips.at(-p.clips.length).id});seek(at);status.textContent=p.duration+'秒 · '+p.narration.length+'段讲解 · '+p.clips.length+'个片段';say('可编辑影片已生成；可导出工程 JSON 和视频')}catch(e){say(e.message);status.textContent=e.message}};
 const voice=node('button','试听当前影片中文旁白');voice.id='scienceVoice';voice.onclick=()=>{if(!('speechSynthesis' in window))return say('浏览器不支持语音合成');const captions=clips.filter(c=>c.track===4&&c.kind==='text').sort((a,b)=>a.start-b.start);if(!captions.length)return say('请先生成影片');speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(captions.map(c=>c.text).join(' '));u.lang='zh-CN';u.rate=1.05;speechSynthesis.speak(u);say('系统语音试听（不录入导出音轨）')};
 const production=node('button','应用大A 4:3 / 60 fps 规格');production.id='scienceProduction';production.onclick=()=>change(()=>{ratio='4:3';frameRate=60;$('ratio').value=ratio;$('frameRate').value='60';dimensions(screen)});
 const ai=node('button','真实 AI 生成完整影片');ai.id='scienceAIFilm';ai.onclick=async()=>{if(generationBusy||exporting||takeSession||[1,4,7].some(i=>locked.has(i)))return say('当前不可生成');generationBusy=true;ai.disabled=true;const at=time;status.textContent='正在调用本机模型…';try{const res=await fetch(aiOrigin+'/film',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:prompt.value,duration:Number(seconds.value),ratio,fps:frameRate}),signal:AbortSignal.timeout(95000)});const p=await res.json();if(!res.ok||p.source!=='llm'||!Array.isArray(p.clips))throw Error(p.error??'无有效影片');const next=p.clips.map(item=>({...item,id:id(),start:at+item.start,...(item.ir?{ir:validateScene(item.ir)}:{})}));if(exporting||takeSession||[1,4,7].some(i=>locked.has(i)))throw Error('轨道已锁定或正在导出');change(()=>{clips.push(...next);selected=next[0].id});seek(at);status.textContent='真实模型 · '+p.narration.length+' 段分镜';say('AI 影片已生成，科学内容待审核')}catch(e){status.textContent='真实 AI 失败：'+e.message;say(status.textContent)}finally{generationBusy=false;ai.disabled=false}};
 const tts=node('button','生成 MiniMax 旁白并插入音轨');tts.id='scienceMiniMax';tts.onclick=async()=>{if(generationBusy||exporting||takeSession||locked.has(5))return say('当前不可配音');const source=clips.find(c=>c.track===7&&c.ir?.presenter&&active(c,time)),internal=source?.ir.captions?.find(k=>localTime(source,time)>=k.start&&localTime(source,time)<k.end),caption=clips.find(c=>c.track===4&&c.kind==='text'&&active(c,time))??(internal?{text:internal.text,start:source.start+internal.start-source.offset,duration:internal.end-internal.start,source}:null);if(!caption)return say('请将播放头移到需要配音的字幕片段');if(!confirm('将把当前字幕发送到 MiniMax，语音合成可能收费。确认已获得预算授权并继续？'))return;generationBusy=true;tts.disabled=true;try{const res=await fetch(aiOrigin+'/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:caption.text,confirmPaid:true}),signal:AbortSignal.timeout(95000)});if(!res.ok)throw Error('MiniMax 生成失败：'+res.status);const blob=await res.blob();const file=new File([blob],'ALAN-voice-'+Math.round(caption.start*1000)+'.mp3',{type:'audio/mpeg'}),key=id(),asset=makeAsset(key,file);await new Promise((ok,bad)=>{if(Number.isFinite(asset.el.duration))return ok();asset.el.onloadedmetadata=ok;asset.el.onerror=()=>bad(Error('音频解码失败'))});if(exporting||locked.has(5)||!(caption.source?clips.includes(caption.source):clips.includes(caption)))throw Error('字幕已改变');assetMap.set(key,asset);const audio={id:id(),kind:'audio',track:5,name:file.name,asset:key,start:caption.start,duration:asset.el.duration,offset:0,gain:1};const actor=caption.source??clips.find(c=>c.track===7&&c.ir?.presenter&&caption.start>=c.start-.001&&caption.start<c.start+c.duration);let revised=null;if(actor&&!locked.has(7)){const raw=structuredClone(actor.ir),d=raw.duration,offset=clamp(caption.start-actor.start+actor.offset,0,d),span=Math.min(d-offset,asset.el.duration);if(span<=0)throw Error('旁白超出角色片段');raw.presenter.face??={blink:true,gaze:1};raw.presenter.face.visemes=mergeCueKeys(raw.presenter.face.visemes,visemeTimeline(caption.text,span),offset,d,[0,0,0,0,0,0]);const ac=new AudioContext();try{const decoded=await ac.decodeAudioData(await file.arrayBuffer()),samples=decoded.getChannelData(0),keys=[];for(let i=0;i<=Math.ceil(span*10);i++){const t=Math.min(span,i/10),a=Math.floor(t*decoded.sampleRate),end=Math.min(samples.length,a+Math.floor(decoded.sampleRate*.06));let sum=0;for(let j=a;j<end;j++)sum+=samples[j]*samples[j];keys.push({time:t,value:end>a?Math.min(1,Math.sqrt(sum/(end-a))*5):0})}keys[keys.length-1].value=0;raw.presenter.face.speech=mergeCueKeys(raw.presenter.face.speech,keys,offset,d,0);revised=validateScene(raw)}finally{await ac.close()}}change(()=>{clips.push(audio);if(revised&&clips.includes(actor))actor.ir=revised;selected=audio.id});say(asset.el.duration>caption.duration+.05?'真实 MiniMax 旁白已完整插入；音频超过分镜，请调整后续片段避免重叠':'真实 MiniMax 旁白已插入')}catch(e){say(e.message)}finally{generationBusy=false;tts.disabled=false}};
 const face=node('input');face.type='file';face.accept='.glb,.zip';face.id='facialGlb';
 const faceStatus=node('output','请先载入角色');faceStatus.id='faceCapabilities';
 face.onchange=async()=>{
  let release;
  try{
   if(exporting||takeSession)throw Error('请先停止录制或导出');
   const file=face.files?.[0];if(!file)return;
   let source=file;
   if(file.name.toLowerCase().endsWith('.zip')){
    if(file.size>70*1024*1024)throw Error('角色 ZIP 过大');
    const {loadCharacterPackage}=await import('../packages/alan-character-sdk/index.mjs');
    release=await loadCharacterPackage(await file.arrayBuffer());
    if(exporting||takeSession)throw Error('请先停止录制或导出');
    source=new File([release.actor.getSourceBytes()],'Alan Studio 已校验源模型.glb',{type:'model/gltf-binary'});
   }
   const lockedCloud=()=>['loading','blocked'].includes(app.dataset.cloudActorState)||
    app.dataset.cloudActorState==='ready'&&app.dataset.cloudActorMode!=='default';
   if(lockedCloud())throw Error('此工程已锁定人物版本；请在「人物 → 模型」明确切换。');
   const caps=await usePresenterAsset(source,{qualify:()=>!lockedCloud()&&!exporting&&!takeSession});
   if(release)app.dataset.studioSdkAsset=release.sha256;else delete app.dataset.studioSdkAsset;
   faceStatus.textContent=describeFace(caps);app.dataset.actorSource='imported';app.dataset.motionDisplayModel=release?'Alan · SDK 发布包':'Alan · 本机模型';dirty=true;
   clearCloudActorStatus();
   say(release?'SDK 已校验并载入角色；当前视频时间轴未被替换。':'面部模型已在当前会话载入');
  }catch(e){say(e.message)}finally{release?.dispose();face.value=''}
 };
 const faceLabel=node('label','载入本机授权角色 GLB / Studio ZIP');faceLabel.append(face);
 const shapes=node('input');shapes.id='faceTrackFile';shapes.type='file';shapes.accept='.json';
 shapes.onchange=async()=>{
  try{
   const c=selectedClip(),file=shapes.files?.[0];if(!file)return;
   if(!c?.ir?.presenter)throw Error('请先选择角色片段');
   if(file.size>2000000)throw Error('面部曲线文件过大');
   const data=JSON.parse(await file.text());
   if(c!==selectedClip()||locked.has(c.track)||exporting||takeSession)throw Error('请先选择可编辑的角色片段');
   const raw=structuredClone(c.ir),track=parseFaceTrack(data,raw.duration);
   raw.presenter.face??={blink:true,gaze:1};raw.presenter.face.arkitTrack=track;
   updateIR(c,raw);say('已导入 '+track.channels.length+' 条面部曲线，实际驱动数以当前模型为准');
  }catch(e){say(e.message)}finally{shapes.value=''}
 };
 const clear=node('button','移除面部曲线');clear.id='clearFaceTrack';
 clear.onclick=()=>{
  const c=selectedClip();
  if(!c?.ir?.presenter?.face?.arkitTrack||locked.has(c.track)||exporting||takeSession)return say('请先选择有面部曲线的可编辑角色片段');
  const raw=structuredClone(c.ir);delete raw.presenter.face.arkitTrack;updateIR(c,raw);say('已移除面部曲线');
 };
 const details=node('details'),trackLabel=node('label','导入 ARKit 权重 JSON');
 trackLabel.append(shapes);
 details.append(node('summary','面部曲线 · ARKit'),node('small','只驱动模型已有的有效形变，左右按人物自身。示例（秒）：[{"time":0,"value":{"eyeBlinkLeft":1}}]'),trackLabel,clear);
 const timingLabel=timingTools({
  context:()=>{
   const actor=selectedClip();
   return {actor,clips,assets:assetMap,muted,blocked:playing||exporting||takeSession||locked.has(actor?.track)};
  },commit:updateIR,say
 });
 panel.prepend(prompt);panel.append(production,film,ai,voice,tts,status,faceLabel,faceStatus,details,timingLabel,node('small','本地模板与真实 AI 分开；真实 AI / MiniMax 需要本机服务及授权凭据，可能产生费用。MiniMax 对当前字幕生成独立音频。'));host.append(panel);
}
function showFaceCoverage(face,preview){
 // Use the pixels that match the projected bones; screen still holds the previous frame.
 faceStudio?.(face,generatedRuntime,preview);
 const status=$('faceCapabilities');if(!status)return;
 if(!face){delete screen.dataset.facePose;if(status.textContent!=='当前没有角色')status.textContent='当前没有角色';return}
 const {arkitCount,visemeCount,canBlink,canGaze,mouth,trackCount,drivenCount,visemeWeights}=face;
 const report={arkitCount,visemeCount,blink:canBlink,gaze:canGaze,mouth,trackCount,drivenCount,visemeWeights,expressionLayerCount:face.expressionLayerCount??0};
 screen.dataset.facePose=JSON.stringify(report);
 const line=describeFace(report)+(trackCount?' · 轨道匹配 '+drivenCount+'/'+trackCount:'');
 if(status.textContent!==line)status.textContent=line;
}
function installDirector(host){
 const panel=node('details');panel.id='animationDirector';panel.append(node('summary','智能动画导演 · 文案 / 分镜'));const ta=node('textarea');ta.id='directorScript';ta.rows=4;ta.placeholder='输入中文科普文案，例如：大家好！我们看看栅极。为什么需要控制电压？';const info=node('div');info.id='directorPlan';const source=node('button','读取当前字幕');source.id='directorCaptions';source.onclick=()=>{const c=selectedClip();ta.value=clips.filter(x=>x.track===4&&x.kind==='text').sort((a,b)=>a.start-b.start).map(x=>x.text).join('\n')||c?.ir?.captions?.map(x=>x.text).join('\n')||''};
 const plan=node('button','生成分镜预览');plan.id='directorPreview';const apply=node('button','写入角色与字幕轨道');apply.id='directorApply';apply.disabled=true;let pending=null;
 plan.onclick=()=>{try{const base=clips.find(c=>c.track===1&&c.scene==='generated'&&active(c,time)),at=time,template=presenterScene('walk'),objects=base?.ir.objects??template.objects;const result=planNarration(ta.value,objects,base?Math.min(60,base.start+base.duration-at):60);pending={...result,at,base,template};info.replaceChildren(node('b',result.shots.length+' 个分镜 · '+result.duration.toFixed(2)+' 秒（规则匹配与估算时长）'));for(const s of result.shots)info.append(node('p',s.start.toFixed(2)+'s · '+s.motion+' · '+(s.target?.name??'全景讲解')+' · '+s.caption));if(result.truncated)info.append(node('small','文案超出当前场景时长，已截取可容纳分镜'));apply.disabled=false}catch(e){pending=null;apply.disabled=true;say(e.message)}};
 apply.onclick=()=>{try{if(!pending||exporting||takeSession||locked.has(7)||locked.has(4)||(!pending.base&&locked.has(1)))throw Error('请先生成分镜并解锁目标轨道');const {shots,at,duration,base,template}=pending;if(base&&!clips.includes(base))throw Error('原场景已变更，请重新生成分镜');const next=[];if(!base){const raw=structuredClone(template);raw.duration=duration;delete raw.presenter;raw.tracks=[];raw.captions=[];raw.labels=[];raw.objects.find(o=>o.id==='pointTarget').opacity=0;raw.title='智能导演 · 科学演示场景';next.push({id:id(),track:1,kind:'scene',scene:'generated',name:raw.title,start:at,duration,offset:0,ir:validateScene(raw)})}
 for(const s of shots){const ir=directorTake(template,s);next.push({id:id(),track:7,kind:'scene',scene:'generated',name:ir.title,start:at+s.start,duration:s.duration,offset:0,ir,nla:{layer:0}});next.push({id:id(),track:4,kind:'text',name:'导演字幕',text:s.caption,start:at+s.start,duration:s.duration,offset:0})}change(()=>{clips.push(...next);selected=next.find(x=>x.track===7).id});seek(at);say('分镜已写入独立角色、镜头与字幕轨道');pending=null;apply.disabled=true}catch(e){say(e.message)}};
 panel.append(ta,source,plan,apply,info,node('small','本地规则导演，不调用外部 AI；优先匹配当前生成场景的对象名称。字幕时长为估算，生成后可编辑。'));host.append(panel)
}
function installMotionLibrary(host){
 const panel=node('details');panel.id='motionLibrary';panel.append(node('summary','时间轴动作工具 · 拖拽与收藏'));
 const strip=node('div');strip.className='motion-library-strip';const controls=node('div');controls.className='motion-library-controls';
 let selectedMotion='idle',thumbRuntime=null,timer=null,epoch=0,busy=false,closeEpoch=0,borrowed=false;const cards=new Map();
 const option=(title,id,min,max,step,value)=>{const label=node('label',title),input=node('input');input.id=id;input.type='number';input.min=min;input.max=max;input.step=step;input.value=value;label.append(input);controls.append(label)};
 option('时长(s)','motionLength',1,10,.1,2);option('速度','motionSpeed',.25,2,.25,1);option('循环','motionLoops',1,5,1,1);
 const insert=node('button','＋ 插入时间轴');insert.id='motionInsert';insert.onclick=()=>insertMotion(selectedMotion);
 const append=node('button','接续混合');append.id='motionAppend';append.onclick=()=>appendMotion(selectedMotion);controls.append(insert,append);const savePose=node('button','收藏当前姿势');savePose.id='savePoseAsset';const saved=node('select');saved.id='savedPoseSelect';const addPose=node('button','插入收藏');addPose.id='insertPoseAsset';let poses=[];try{poses=JSON.parse(localStorage.getItem('alan-pose-library')??'[]').filter(p=>p?.ir?.presenter).slice(0,20)}catch{}const refreshPoses=()=>{saved.replaceChildren(new Option('选择收藏姿势',''));poses.forEach((p,i)=>saved.append(new Option(p.name,String(i))))};refreshPoses();savePose.onclick=()=>{try{const c=selectedClip(),source=c?.ir?.presenter?c.ir:rehearsalPose;if(!source)throw Error('请先编辑角色姿势');const raw=structuredClone(source),t=c?clamp(localTime(c,time),0,raw.duration):0;for(const tr of raw.tracks){const o=tr.object==='@camera'?raw.camera:raw.objects.find(x=>x.id===tr.object);if(o)o[tr.property]=sample(tr.keys,t)}raw.tracks=[];raw.operators=[];raw.captions=[];raw.duration=2;if(raw.presenter.face?.clips)delete raw.presenter.face.clips;raw.title='大A · 收藏姿势 '+(poses.length+1);if(raw.presenter.take){const f=raw.presenter.take.filter(x=>x.time<=t).at(-1)??raw.presenter.take[0];raw.presenter.take=[{...f,time:0,mode:'idle'}]}else if(!c)raw.presenter.take=[{...rehearsalFrame,time:0,mode:'idle'}];poses.push({name:raw.title,ir:validateScene(raw)});poses=poses.slice(-20);localStorage.setItem('alan-pose-library',JSON.stringify(poses));refreshPoses();saved.value=String(poses.length-1);say('收藏姿势已保存至本机')}catch(e){say(e.message)}};addPose.onclick=()=>{try{if(saved.value==='')throw Error('请选择收藏姿势');const ir=validateScene(poses[Number(saved.value)].ir);addScene('generated',time,{track:7,name:ir.title,ir,duration:ir.duration})}catch(e){say(e.message)}};controls.append(savePose,saved,addPose);
 const status=node('small','展开后实时渲染真实蒙皮模型；点击卡片预览，拖入三维轨道');status.id='motionLibraryStatus';
 for(const asset of MOTION_LIBRARY){const card=node('button');card.className='motion-card';card.dataset.motionAsset=asset.id;card.draggable=true;card.setAttribute('aria-pressed',String(asset.id===selectedMotion));const canvas=node('canvas');canvas.width=160;canvas.height=100;card.append(canvas,node('span',asset.label));card.ondragstart=e=>e.dataTransfer.setData('text/plain','motion:'+asset.id);card.onclick=()=>{selectedMotion=asset.id;epoch=performance.now();for(const [k,v] of cards)v.card.setAttribute('aria-pressed',String(k===selectedMotion))};cards.set(asset.id,{card,canvas,ir:motionAssetIR(asset.id)});strip.append(card)}
 async function frame(key,t){const item=cards.get(key);if(!thumbRuntime||!item)return;await thumbRuntime.prepare(item.ir);if(!panel.open||!thumbRuntime)return;const output=thumbRuntime.render(item.ir,t,160,100);item.canvas.getContext('2d').drawImage(output,0,0);thumbRuntime.previewFence.submit();item.canvas.dataset.rendered='true'}
 function releaseThumbs(){clearInterval(timer);timer=null;closeEpoch++;if(!busy){if(!borrowed)thumbRuntime?.dispose();thumbRuntime=null;borrowed=false}}
 panel.ontoggle=async()=>{if(!panel.open){releaseThumbs();return}if(busy)return;busy=true;const generation=++closeEpoch;try{if(mobilePreview){while(drawBusy&&panel.open&&generation===closeEpoch)await new Promise(r=>setTimeout(r,25));if(!panel.open||generation!==closeEpoch)return;drawBusy=true;borrowed=true;thumbRuntime=mainRuntime()}else thumbRuntime??=makeGeneratedRuntime({mobile:true,assetQuality:'1024'});thumbRuntime.setFastPreview(true);thumbRuntime.setLODPreview(false);for(const k of cards.keys()){if(!panel.open||generation!==closeEpoch)break;await frame(k,.5);await new Promise(r=>setTimeout(r,0))}if(!panel.open||generation!==closeEpoch)return;status.textContent=mobilePreview?'移动端静态动作缩略图 · 节省 GPU 资源':'真实 GLB 动态预览 · 选中动作循环播放';epoch=performance.now();if(!mobilePreview){clearInterval(timer);timer=setInterval(()=>{if(!panel.open||document.hidden||exporting||playing||drawBusy||busy||dirty||!thumbRuntime?.previewFence.ready())return;
 const rect=cards.get(selectedMotion).canvas.getBoundingClientRect();
 if(!rect.width||!rect.height||rect.bottom<=0||rect.top>=innerHeight||rect.right<=0||rect.left>=innerWidth)return;
 busy=true;frame(selectedMotion,((performance.now()-epoch)/1000)%2).catch(e=>status.textContent=e.message).finally(()=>{busy=false;if(!panel.open)releaseThumbs()})},250)}}catch(e){status.textContent='动作预览失败：'+e.message}finally{busy=false;if(borrowed){drawBusy=false;dirty=true;borrowed=false;thumbRuntime=null}else if(mobilePreview||!panel.open){thumbRuntime?.dispose();thumbRuntime=null}}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseThumbs()});
 panel.append(strip,controls,status);host.append(panel);installRecordingWorkbench(host);
}
function installRecordingWorkbench(host){
 const panel=node('details');panel.id='recordingWorkbench';panel.append(node('summary','动画录制工作台 · 局部重录 / 素材提取'));const length=node('input');length.type='number';length.min=1;length.max=60;length.step=.1;length.value=3;length.id='punchLength';const label=node('label','从当前播放头重录秒数');label.append(length);panel.append(label);
 const punch=node('button','开始局部重录');punch.id='punchRecord';punch.onclick=()=>{const c=selectedClip();if(c?.track!==7||!active(c,time)||takeSession||exporting||locked.has(7))return say('请先选择播放头所在的角色片段');const duration=Math.min(60,Math.floor(Math.min(Number(length.value)||3,c.start+c.duration-time)*10)/10);if(duration<1)return say('剩余时间不足1秒');punchRequest={original:c.id,duration};$('motionRecord').click()};panel.append(punch);
 for(const [name,mode] of [['回放原片','original'],['回放重录','take']]){const b=node('button',name);b.onclick=()=>{if(!lastPunch)return say('尚无局部重录对照');const old=clips.find(c=>c.id===lastPunch.original),next=clips.find(c=>c.id===lastPunch.take);if(!old||!next)return say('对照片段不存在');change(()=>{old.nla={...old.nla,disabled:false};next.nla={...next.nla,disabled:mode==='original'};selected=(mode==='take'?next:old).id});seek(next.start);playing=true};panel.append(b)}
 const channels=node('select');channels.id='extractChannels';channels.append(new Option('全部通道','all'),new Option('仅姿势 / IK / FK','pose'),new Option('仅镜头','camera'));const extract=node('button','提取选中片段为动作素材');extract.id='extractMotion';const stored=node('select');stored.id='extractedMotion';let assets=[];try{assets=JSON.parse(localStorage.getItem('alan-extracted-motion')??'[]').slice(-20)}catch{}const update=()=>{stored.replaceChildren(new Option('选择提取素材',''));assets.forEach((a,i)=>stored.append(new Option(a.title,String(i))))};update();extract.onclick=()=>{try{const c=selectedClip();if(!c?.ir?.presenter)throw Error('请选择角色片段');const ir=extractTake(c.ir,c.offset,c.offset+c.duration,channels.value);assets.push(ir);assets=assets.slice(-20);localStorage.setItem('alan-extracted-motion',JSON.stringify(assets));update();stored.value=String(assets.length-1);say('动作素材已提取至本机')}catch(e){say(e.message)}};const insert=node('button','插入提取素材');insert.id='insertExtractedMotion';insert.onclick=()=>{try{if(stored.value==='')throw Error('请选择素材');const ir=validateScene(assets[Number(stored.value)]);addScene('generated',time,{track:7,name:ir.title,ir,duration:ir.duration})}catch(e){say(e.message)}};panel.append(channels,extract,stored,insert,node('small','局部重录创建独立覆盖片段；保留原始动作，素材提取保留可编辑关键帧。'));host.append(panel)
}
function motionInput(){if(rehearsalPose&&!takeSession)rehearsalPose=null;if(takeSession)return true;if(!canRehearse())return false;rehearsal=true;return true;}
function motionStatus(s){$('motionStatus').textContent=s}
function recordPoseDraft(d,force=false){
 const s=takeSession;if(!s||!d.draft||d.clip!==s.clip)return;const t=s.frames.at(-1).time;
 if(!force&&t-(d.lastRecorded??-1)<.2)return;
 try{const raw=structuredClone(d.draft);for(const tr of [...raw.tracks,...(raw.presenter.boneTracks??[])]){if(tr.keys.length>50){const keys=tr.keys;tr.keys=keys.filter((_,i)=>i===0||i===keys.length-1||i%2===0)}}s.clip.ir=validateScene(raw);d.raw=s.clip.ir;d.draft=null;d.lastRecorded=t;dirty=true}catch(e){motionStatus('录制关键帧：'+e.message)}
}
function stopTake(){
 const s=takeSession;if(!s)return;if(viewGesture?.draft)recordPoseDraft(viewGesture,true);viewGesture=null;clearInterval(s.timer);takeSession=null;clearMotion();
 const dur=Math.max(1,s.frames.at(-1).time);
 s.clip.ir=validateScene({...s.clip.ir,duration:dur,presenter:{...s.clip.ir.presenter,take:s.frames,cameraOrbit:s.camera}});orbit={yaw:0,pitch:0,zoom:1};$('orbitYaw').value='0';$('orbitPitch').value='0';$('orbitZoom').value='1';
 s.clip.duration=dur;s.clip.name='大A角色录制 · '+dur.toFixed(1)+' 秒';if(s.punch){lastPunch={original:s.punch.original,take:s.clip.id};s.clip.nla={layer:7,mode:'replace',blendIn:0,blendOut:0,weight:1};}
 $('motionRecord').disabled=false;$('motionStop').disabled=true;refresh();seek(s.clip.start);scheduleSave();
 motionStatus('已保存 '+dur.toFixed(1)+' 秒 · '+s.frames.length+' 采样');say('录制已保存：摇杆、IK/FK 关键帧与镜头曲线，可回放、分割、导出 JSON');
}
function motionTick(){
 const s=takeSession;if(!s)return;
 const next=advanceMotion(s.frames.at(-1),readMotion());s.frames.push(next);s.camera.push({time:next.time,value:[orbit.yaw,orbit.pitch,orbit.zoom]});
 seek(s.clip.start+Math.min(next.time,MAX_TAKE-1/30));
 motionStatus('● 录制 '+next.time.toFixed(1)+' / 60 秒 · '+({idle:'待机',walk:'行走',run:'奔跑',wave:'挥手',jump:'跳跃'}[next.mode]));
 if(next.time>=(s.punch?.duration??MAX_TAKE))stopTake();
}
$('motionRecord').onclick=()=>{try{
 if(takeSession||exporting||locked.has(7)){punchRequest=null;throw Error('当前不能录制')}
 const punchSource=punchRequest?clips.find(c=>c.id===punchRequest.original):null,punchFrame=punchSource?.ir.presenter.take?sampleTake(punchSource.ir.presenter.take,localTime(punchSource,time)):null;const startFrame=punchFrame?{...punchFrame,time:0,phase:0}:!clips.length?{...rehearsalFrame,time:0,position:[...rehearsalFrame.position],phase:rehearsalFrame.phase%1}:initialMotion();
 playing=false;rehearsal=false;clearMotion();
 const ir=presenterScene('walk');ir.title='大A角色录制 · 程序化 IK';ir.duration=MAX_TAKE;ir.captions=[];ir.tracks=[];ir.objects.find(o=>o.id==='pointTarget').opacity=0;ir.presenter.take=[startFrame];
 ir.review=['操作采样为 10 Hz；回放插值并逐帧重新求解四肢 IK。场景边界限制不等于通用物理碰撞；步态接触为规划目标，非完备 Foot Lock。无预制动画混合或全骨骼动捕。'];
 const start=clips.length?time:0;
 addScene('generated',start,{track:7,name:ir.title,ir:validateScene(ir),duration:MAX_TAKE});
 const clip=selectedClip();takeSession={clip,punch:punchRequest,frames:[startFrame],camera:[{time:0,value:[orbit.yaw,orbit.pitch,orbit.zoom]}],timer:null};punchRequest=null;
 $('motionRecord').disabled=true;$('motionStop').disabled=false;$('animationInspector').open=false;seek(start);motionStatus('● 录制中 · 摇杆 / IK / FK / 镜头');
 takeSession.timer=setInterval(motionTick,MOTION_STEP*1000);
 }catch(e){say(e.message)}};
$('motionStop').onclick=stopTake;
document.addEventListener('keydown',e=>{if(e.target?.closest?.('#motionLibraryPro,#faceProStudio,#productionStudio,#characterStudio,#claudeTimelineResize,[data-ws-boundary],#scultaDialog[open]'))return;if(takeSession&&e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();stopTake();return}if(takeSession&&(e.ctrlKey||e.metaKey||['Space','Delete','Backspace'].includes(e.code))){e.preventDefault();e.stopImmediatePropagation();return}if(e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable]'))return;if(!takeSession&&!(e.code in keyDir)&&!['KeyZ','Period'].includes(e.code))return;if(!motionInput())return;e.stopImmediatePropagation();if(e.code in keyDir){e.preventDefault();held.add(e.code)}else if(!e.repeat&&(e.code==='KeyZ'||e.code==='Period')){e.preventDefault();pendingAction=e.code==='KeyZ'?'wave':'jump'}else if(e.code==='Escape'){e.preventDefault();stopTake()}},true);
document.addEventListener('keyup',e=>{if((takeSession||rehearsal)&&e.code in keyDir){e.preventDefault();e.stopImmediatePropagation();held.delete(e.code)}},true);
window.addEventListener('blur',clearMotion);
document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=false;clearMotion();if(takeSession)stopTake();if(!pendingFinalDelete&&(clips.length||assetMap.size)&&(!eligibleLocalScope(localSaveScope())||saveTimer!==null&&saveTimer!==undefined))persist().catch(()=>{})}else{last=performance.now();dirty=true;previewRetryAt=0;previewFailures=0}});
for(const btn of document.querySelectorAll('#motionStudio [data-motion]')){
 btn.addEventListener('pointerdown',e=>{if(!motionInput())return;e.preventDefault();btn.setPointerCapture?.(e.pointerId);touchHeld.set(e.pointerId,btn.dataset.motion)});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,e=>touchHeld.delete(e.pointerId));
}
const joystick=$('motionJoystick');
function moveStick(e){const r=joystick.getBoundingClientRect(),radius=Math.min(r.width,r.height)*.32,dx=(e.clientX-r.left-r.width/2)/radius,dz=(e.clientY-r.top-r.height/2)/radius,n=Math.hypot(dx,dz),length=Math.min(1,n);stickAxes=n<.13?{x:0,z:0}:{x:dx/n*length,z:dz/n*length};$('motionKnob').style.transform='translate(calc(-50% + '+(stickAxes.x*radius)+'px),calc(-50% + '+(stickAxes.z*radius)+'px))'}
joystick.addEventListener('pointerdown',e=>{if(stickPointer!==null||!motionInput())return;e.preventDefault();stickPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);moveStick(e)});
joystick.addEventListener('pointermove',e=>{if(stickPointer===e.pointerId)moveStick(e)});
for(const event of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(event,e=>{if(stickPointer===e.pointerId)resetStick()});
for(const btn of document.querySelectorAll('#motionStudio [data-action]'))btn.onclick=()=>{if(motionInput())pendingAction=btn.dataset.action};
document.addEventListener('click',e=>{if(takeSession&&!$('motionStudio').contains(e.target)&&!e.target.closest('#viewIK,#viewBone,#viewOrbit,#viewSelect,#showSkeleton,#orbitYaw,#orbitPitch,#orbitZoom,#boneAxis,#boneSelect,#boneGroup,#screen')){e.preventDefault();e.stopImmediatePropagation();motionStatus('录制中 · 请先点击停止')}},true);

$('ganCinema').onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const p=ganCinemaProject(),at=time;change(()=>{for(const clip of p.clips)clips.push({...clip,id:id(),start:clip.start+at});selected=clips.at(-p.clips.length).id});$('mode').textContent='内置 60 秒分镜 · 原创大A讲解员';say('60 秒可编辑分镜已插入；不是完整电影级验收版本')}catch(e){say(e.message)}};
$('ganDemo').onclick=()=>{try{if(exporting||locked.has(1))throw Error('Three.js 轨道不可修改');const ir=ganScene();addScene('generated',time,{name:ir.title,ir,duration:ir.duration});$('mode').textContent='内置代码生成 · 非实时 AI';say('GaN 程序化场景已插入；归一化定性示意')}catch(e){say(e.message)}};
function drawTechnicalOverlay(g,ir,t,w,h){const data=inspectFrame(ir,t),d=data.dynamics,rows=ir.presenter&&generatedRuntime?.presenterDiagnostics?['PERF · ALAN 四肢 IK',...Object.entries(generatedRuntime.presenterDiagnostics.limbs??{}).map(([name,v])=>name+' error = '+v.error.toExponential(2))]:d.ik?['PERF · two-bone IK','error = '+d.ik.error.toExponential(3),'iterations = '+d.ik.iterations,'reachable = '+d.ik.reachable]:d.physics?['PERF · '+d.physics.solver.toUpperCase(),'step = '+d.physics.step,'constraint error = '+d.physics.maxConstraintError.toFixed(4),'kinetic energy = '+d.physics.kineticEnergy.toFixed(4)]:['DATA · Scene IR','objects = '+data.objects,'channels = '+data.channels.length];g.save();const f=Math.max(14,Math.round(w*.016));g.font=f+'px monospace';g.fillStyle='#081426ed';g.fillRect(w*.035,h*.19,w*.43,h*.32);g.fillStyle='#f3c166';rows.forEach((line,i)=>g.fillText(line,w*.05,h*.23+i*f*1.5,w*.4));g.fillStyle='#b2d8e8';g.fillText('Actual sampled state / 真实采样',w*.05,h*.47,w*.4);g.restore()}
let technicalSource=null,technicalRequest=null;
$('perfCode').textContent='展开后加载实际源码节选';
$('materialCode').textContent='展开后加载实际源码节选';
function loadTechnicalSource(){
 if(technicalRequest)return technicalRequest;
 technicalRequest=import('./technical-source-excerpts.js').then(({sourceExcerpts})=>{
  technicalSource=sourceExcerpts;
  $('perfCode').textContent=sourceExcerpts.runtime;
  $('materialCode').textContent=sourceExcerpts.ink;
  lastInspector='';dirty=true;
 }).catch(()=>{
  technicalRequest=null;
  const message='技术源码未加载，请收起后重新展开这个面板';
  $('perfCode').textContent=message;$('materialCode').textContent=message;
 });
 return technicalRequest;
}
function showInspector(c,t){const key=c.id+':'+Math.floor(t*8)+':'+debugPass+':'+String(c.ir.title);if(key===lastInspector)return;lastInspector=key;const data=inspectFrame(c.ir,t);if(technicalSource){const source=c.ir.ik?(c.ir.ik.solver==='two-bone'?technicalSource.twoBone:technicalSource.fabrik):c.ir.physics?technicalSource.physics:technicalSource.runtime;if($('perfCode').textContent!==source)$('perfCode').textContent=source;}$('frameData').textContent=JSON.stringify({time:+t.toFixed(3),objects:data.objects,animatedChannels:data.channels.length,signals:data.signals,dynamics:data.dynamics,presenter:generatedRuntime?.presenterDiagnostics,channels:data.channels.filter(x=>x.object===objectId).length?data.channels.filter(x=>x.object===objectId):data.channels.slice(0,6)},null,2);const host=$('frameEvents');const signature=c.id+':'+data.events.join(',');if(host.dataset.signature!==signature){host.dataset.signature=signature;host.replaceChildren(node('b','真实关键帧时间 '));for(const event of data.events){const button=node('button',event.toFixed(2)+'s');button.onclick=()=>{playing=false;seek(c.start+event-c.offset)};host.append(button)}}}
$('animationInspector').ontoggle=()=>{dirty=true;lastInspector='';if($('animationInspector').open)loadTechnicalSource();else{$('frameEvents').replaceChildren();delete $('frameEvents').dataset.signature}};
$('renderPass').onchange=e=>{debugPass=e.target.value;dirty=true;lastInspector=''};
function orbitChange(){orbit={yaw:+$('orbitYaw').value,pitch:+$('orbitPitch').value,zoom:+$('orbitZoom').value};dirty=true}
for(const k of ['orbitYaw','orbitPitch','orbitZoom'])$(k).oninput=orbitChange;
$('orbitReset').onclick=()=>{$('orbitYaw').value='0';$('orbitPitch').value='0';$('orbitZoom').value='1';orbitChange()};
 function setOrbit(yaw,pitch,zoom){$('orbitYaw').value=String(clamp(yaw,-3.14,3.14));$('orbitPitch').value=String(clamp(pitch,-.9,.9));$('orbitZoom').value=String(clamp(zoom,.5,1.8));orbitChange()}
 function setViewMode(mode){if(mode!==viewportMode)cadPending=null;viewportMode=mode;screen.dataset.viewMode=mode;for(const [key,id] of Object.entries({select:'viewSelect',orbit:'viewOrbit',move:'viewMove',rotate:'viewRotate',scale:'viewScale',ik:'viewIK',bone:'viewBone',measure:'viewMeasure'}))$(id).setAttribute('aria-pressed',String(mode===key));$('gizmoSpace').disabled=mode!=='move';$('ikCapture').hidden=mode!=='ik';$('viewHint').textContent=mode==='orbit'?'拖动旋转 · 滚轮缩放（仅预览）':mode==='select'?'点击选中 · 直接拖动 · 松开保存':mode==='measure'?'点击 CAD 表面第一点，再点击第二点':mode==='ik'?'拖动手脚、骨盆或头部朝向控制点':mode==='bone'?'点击骨骼并拖动局部旋转':'拖动彩色 XYZ 轴 · 松开保存';dirty=true;}
 $('viewMeasure').onclick=()=>{const c=selectedClip();if(!c?.ir?.cad||locked.has(c.track)||exporting||takeSession)return;playing=false;handCloseup=null;if(viewportMode==='measure'){setViewMode('select');return}setViewMode('measure');say('两点测距：点击第一点')};$('viewSelect').onclick=()=>{handCloseup=null;setViewMode('select')};$('viewOrbit').onclick=()=>setViewMode('orbit');$('viewReset').onclick=()=>{handCloseup=null;$('orbitReset').click()};$('viewIK').onclick=()=>setViewMode('ik');$('viewBone').onclick=()=>{setViewMode('bone');refresh()};$('ikCapture').onclick=()=>{if(!rehearsalPose||clips.length)return say('工程内的 IK 拖拽已自动保存；空工程请先拖动角色');try{const raw=structuredClone(rehearsalPose);raw.title='大A · 自定义 IK 姿势';raw.presenter.take=[{...rehearsalFrame,time:0}];const ir=validateScene(raw);addScene('generated',0,{track:7,name:ir.title,ir,duration:ir.duration});rehearsalPose=null;say('已保存角色姿势到时间轴')}catch(e){say(e.message)}};for(const [mode,id] of Object.entries({move:'viewMove',rotate:'viewRotate',scale:'viewScale'}))$(id).onclick=()=>setViewMode(mode);$('gizmoSpace').onchange=()=>{dirty=true};$('showSkeleton').onchange=()=>{dirty=true};setViewMode('select');
 screen.addEventListener('pointerdown',e=>{
  if(exporting||playing||viewGesture||(takeSession&&!['bone','ik','orbit'].includes(viewportMode))||e.button!==0)return;
  e.preventDefault();const gesture={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};viewGesture=gesture;screen.setPointerCapture(e.pointerId);
  const mode=viewportMode;
  const start=()=>{if(viewGesture!==gesture||mode!==viewportMode)return;if(drawBusy&&!takeSession){requestAnimationFrame(start);return}const drag=mode==='select'?beginDirect(e):mode==='bone'?beginBone(e):mode==='ik'?beginIK(e):gizmoModes[mode]?beginGizmo(e):null;if(drag)Object.assign(gesture,drag)};
  start();
 });
 screen.addEventListener('pointermove',e=>{if(viewGesture?.id!==e.pointerId)return;if(viewGesture.direct){dragDirect(viewGesture,e);return}if(viewGesture.boneDrag){dragBone(viewGesture,e);return}if(viewGesture.ikDrag){dragIK(viewGesture,e);return}if(viewGesture.clip){dragGizmo(viewGesture,e);return}if(viewportMode==='orbit'){setOrbit(orbit.yaw-(e.clientX-viewGesture.x)*.012,orbit.pitch+(e.clientY-viewGesture.y)*.012,orbit.zoom)}viewGesture.x=e.clientX;viewGesture.y=e.clientY});
 screen.addEventListener('pointerup',e=>{const gesture=viewGesture;if(gesture?.id!==e.pointerId)return;viewGesture=null;if(gesture.direct){finishDirect(gesture);return}if(gesture?.id===e.pointerId&&gesture.boneDrag){dirty=true;if(takeSession){recordPoseDraft(gesture,true);return}if(gesture.draft)try{updateIR(gesture.clip,gesture.draft);say('骨骼旋转已保存')}catch(err){say(err.message)}return}if(gesture?.id===e.pointerId&&gesture.ikDrag){dirty=true;if(takeSession){recordPoseDraft(gesture,true);return}if(gesture.draft)try{if(gesture.clip){updateIR(gesture.clip,gesture.draft);say('IK 控制已保存 · 可撤销')}else{rehearsalPose=validateScene(gesture.draft);say('演练姿势已更新 · 未写入时间轴')}}catch(err){say(err.message)}return}if(gesture?.id===e.pointerId&&gesture.clip){dirty=true;if(gesture.draft)try{updateIR(gesture.clip,gesture.draft);say('XYZ 变换已保存 · 可撤销')}catch(err){say(err.message)}return}if(gesture?.id!==e.pointerId||!['select','measure'].includes(viewportMode)||Math.hypot(e.clientX-gesture.startX,e.clientY-gesture.startY)>8||exporting||playing||takeSession||drawBusy)return;const shown=visibleScene;if(!shown||shown.clip.ir!==shown.ir||!clips.includes(shown.clip)||Math.abs(shown.time-time)>.01)return;const r=screen.getBoundingClientRect();const sx=Math.min(r.width/screen.width,r.height/screen.height),w=screen.width*sx,h=screen.height*sx,x=(e.clientX-r.left-(r.width-w)/2)/w,y=(e.clientY-r.top-(r.height-h)/2)/h;if(x<0||x>1||y<0||y>1)return;if(viewportMode==='measure'){const c=shown.clip;if(c!==selectedClip()||!c.ir.cad||locked.has(c.track))return;const a=generatedRuntime.cadPick(x,y,w,h,$('cadVertexSnap')?.checked??true);if(!a){say('未命中可见 CAD 网格表面');return}if(!cadPending||cadPending.clip!==c||cadPending.ir!==c.ir){cadPending={clip:c,ir:c.ir,a};dirty=true;say('第一点已选择，请点击第二点');return}const d=generatedRuntime.cadMeasurement(cadPending.a,a);if(!d||d.mm<1e-9){say('请选择不同的第二点');return}try{const raw=structuredClone(c.ir);raw.cad.measurements=[...(raw.cad.measurements??[]),{a:cadPending.a,b:a}];cadPending=null;updateIR(c,raw);say('测距已保存 · '+Number(d.mm.toPrecision(5))+' mm')}catch(err){say(err.message)}return}const picked=generatedRuntime.pick(x,y);if(!picked)return;objectId=picked;select(shown.clip,'object');say('已选择：'+shown.ir.objects.find(o=>o.id===picked).name)});
 for(const event of ['pointercancel','lostpointercapture'])screen.addEventListener(event,e=>{if(viewGesture?.id!==e.pointerId)return;if(viewGesture?.draft)dirty=true;viewGesture=null});
 screen.addEventListener('wheel',e=>{if(viewportMode!=='orbit'||exporting||playing)return;e.preventDefault();setOrbit(orbit.yaw,orbit.pitch,orbit.zoom*Math.exp(e.deltaY*.001))},{passive:false});

$('generate').onclick=()=>generate(false);$('revise').onclick=()=>generate(true);
async function generate(revise){if(exporting||generationBusy)return;generationBusy=true;$('generate').disabled=true;$('revise').disabled=true;
 try{const prompt=$('prompt').value.trim(),c=selectedClip(),at=time;if(!prompt)throw Error('请输入创作指令');if(revise&&(!c||c.kind!=='scene'||locked.has(c.track)))throw Error('请先选择未锁定的 Three.js 片段');
 if($('provider').value==='ai'){
  if(!revise&&locked.has(1))throw Error('Three.js 轨道已锁定');say('真实 AI 正在生成科学场景…');
  const r=await fetch(aiOrigin+'/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:revise&&c.scene!=='generated'?'根据已有模板 '+c.name+' 重新创作：'+prompt:prompt,current:revise&&c.scene==='generated'?c.ir:null}),signal:AbortSignal.timeout(95000)});
  const raw=await r.json();if(!r.ok)throw Error(raw.error||'本机 AI 服务返回 '+r.status);const ir=validateScene(raw);
  if(exporting||revise&&(!clips.includes(c)||locked.has(c.track)))throw Error('生成期间片段已改变');
  $('mode').textContent='真实 AI Provider · 自由 Scene IR';
  if(revise){change(()=>Object.assign(c,{scene:'generated',ir,name:ir.title,duration:ir.duration}));}else addScene('generated',at,{name:ir.title,ir,duration:ir.duration});
  say('自由科学场景已生成并插入时间轴（科学内容待人工审核）');
 }else{
  if(revise&&c.scene==='generated')throw Error('AI 场景请使用真实 AI 或对象编辑修改');
  const sec=prompt.match(/(\d+(?:\.\d+)?)\s*秒/),p={scene:revise?c.scene:template(prompt),duration:sec?clamp(Number(sec[1]),1,60):revise?c.duration:10,voltage:revise?c.voltage:5,speed:revise?c.speed:1,opacity:/半透明/.test(prompt)?.45:revise?c.opacity:1};$('mode').textContent='本地模板模式 · 未连接 AI';if(revise)change(()=>Object.assign(c,p,{name:names[p.scene]}));else addScene(p.scene,time,p);say('模板场景已插入时间轴');
 }}catch(e){say(e.message)}finally{generationBusy=false;$('generate').disabled=false;$('revise').disabled=false}}
function addText(track){if(locked.has(track))return say('轨道已锁定');const c={id:id(),track,kind:'text',name:track===4?'字幕':'中文标注',text:track===4?'输入解说字幕':'电子科普 · 中文标注',start:time,duration:4,offset:0};change(()=>{clips.push(c);selected=c.id})};$('addText').onclick=()=>addText(3);$('addSubtitle').onclick=()=>addText(4);$('snap').onclick=()=>{snapping=!snapping;$('snap').textContent=snapping?'吸附 ✓':'吸附 ×';$('snap').setAttribute('aria-pressed',String(snapping))};
$('split').onclick=()=>{
 const c=selectedClip();
 if(!c||exporting||takeSession||locked.has(c.track))return;
 try{
  const cut=cutPoint(time,frameRate),parts=split(c,cut);
  playing=false;
  change(()=>{
   annotations=marksAfterSplit(annotations,c,parts[1]);
   clips.splice(clips.indexOf(c),1,...parts);selected=parts[1].id;time=cut;
  });
  say('已分割，选中右侧片段 · 可撤销');
 }catch(e){say(e.message)}
};
$('duplicate').onclick=()=>{
 const c=selectedClip();
 if(!c||exporting||takeSession||locked.has(c.track))return;
 playing=false;
 change(()=>{
  const n={...structuredClone(c),id:id(),start:duplicateStart(clips,c)};
  clips.push(n);selected=n.id;time=n.start;
 });
 say('已复制到本轨下一个空位 · 可撤销');
};
$('delete').onclick=()=>{
 const c=selectedClip();
 if(!c||exporting||takeSession||locked.has(c.track))return;
 playing=false;
 const finalLocal=clips.length===1&&eligibleLocalScope(localSaveScope());
 change(()=>{clips=clips.filter(x=>x!==c);selected=null});
 if(finalLocal)protectFinalDelete(c);
 else say('已删除选中片段，后续片段位置不变 · 可撤销');
};
$('undo').onclick=()=>{
 if(!history.length||exporting||takeSession)return;
 const receipt=pendingFinalDelete;
 const undoFailed=receipt?.failed&&receipt.scope===localSaveScope()&&receipt.epoch===editEpoch;
 future.push(snap());restore(history.pop(),!undoFailed);
 if(undoFailed){
  // Undo deliberately cancels the failed deletion. Keep the stale revision
  // guard until Open loads the actual stored version, but do not replay the
  // restored in-memory view onto a newer record or keep warning for deletion.
  window.removeEventListener('beforeunload',warnPendingFinalDelete);
  say('已撤销本次删除 · 请重新打开以同步本机存档');
 }else if(!pendingFinalDelete||pendingFinalDelete.failed)say('已撤销 · 可重做');
};
$('redo').onclick=()=>{if(future.length&&!exporting&&!takeSession){history.push(snap());restore(future.pop());if(!pendingFinalDelete||pendingFinalDelete.failed)say('已重做 · 可撤销')}};
function stepHead(frames){
 if(exporting||takeSession)return;
 playing=false;seek(stepTime(time,frames,frameRate,duration()));
}
function ensureNativeVoice(){
 if(assetMap.has(nativeVoiceAsset))return;
 const media=Uint8Array.from(atob(nativeVoiceSource.slice(nativeVoiceSource.indexOf(',')+1)),c=>c.charCodeAt(0));
 const f=new File([media],'GaN-离线讲解.mp3',{type:'audio/mpeg'});
 assetMap.set(nativeVoiceAsset,makeAsset(nativeVoiceAsset,f));
}
let nativeAudio=null;
const nativeSound=new Map();
function syncNativeAudio(){
 if(!nativeAudio||nativeAudio.state!=='running')return;
 const desired=new Set();
 if(playing&&!exporting)for(const c of clips){
  if(!active(c,time)||muted.has(c.track)||!c.ir?.motion)continue;
  const pcm=motionPcm(c.ir);if(!pcm?.length)continue;
  const at=localTime(c,time);if(at>=pcm.length/48000)continue;
  desired.add(c.id);
  const state=nativeSound.get(c.id);
  if(state?.ir===c.ir&&Math.abs(at-(state.offset+nativeAudio.currentTime-state.clock))<.15)continue;
  state?.source.stop();
  const buf=nativeAudio.createBuffer(1,pcm.length,48000);buf.copyToChannel(pcm,0);
  const source=nativeAudio.createBufferSource();source.buffer=buf;source.connect(nativeAudio.destination);
  const clock=nativeAudio.currentTime;
  source.start(clock,at,Math.min(pcm.length/48000-at,c.start+c.duration-time));
  nativeSound.set(c.id,{source,ir:c.ir,clock,offset:at});
 }
 for(const [id,obj] of nativeSound)if(!desired.has(id)){obj.source.stop();nativeSound.delete(id)}
}
$('seek').oninput=e=>{playing=false;ordinaryPreviewAudio.finish(!faceAudition);seek(+e.target.value);if(dirty)timelineFrame.expedite()};$('play').onclick=()=>{
 if(exporting||app.inert)return;
 if(time>=duration())seek(0);
 playing=!playing;
 if(playing&&clips.some(c=>c.ir?.motion)&&globalThis.AudioContext){
  try{nativeAudio??=new AudioContext();nativeAudio.resume().catch(()=>{})}catch{}
 }
 if(packagedEditor.example)playFromGesture({clips,assets:assetMap,muted,time,playing,onBlocked(){
  playing=false;say('声音未能播放，请允许浏览器播放声音后重试');
 }});
 else if(playing&&app.dataset.cloudActorState!=='blocked'&&app.dataset.cloudActorState!=='loading')
  ordinaryPreviewAudio.begin(currentSingleAudio(),time);
 else ordinaryPreviewAudio.finish(!faceAudition);
 wakeBlockedPreview();
};$('back').onclick=()=>stepHead(-1);$('forward').onclick=()=>stepHead(1);$('full').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();return}if(screen.requestFullscreen){await screen.requestFullscreen();return}app.classList.toggle('immersive-preview');$('full').textContent=app.classList.contains('immersive-preview')?'退出全屏':'全屏'}catch(e){say('全屏不可用：'+e.message)}};$('zoomIn').onclick=()=>setTimelineZoom(zoom*1.3);$('zoomOut').onclick=()=>setTimelineZoom(zoom/1.3);$('fitTimeline').onclick=()=>{if(clips.length)setTimelineZoom(zoom,true)};$('ratio').onchange=e=>change(()=>{ratio=e.target.value;dimensions(screen)});$('frameRate').onchange=e=>change(()=>{frameRate=Number(e.target.value)});$('theme').onclick=()=>document.body.classList.toggle('light');
$('new').onclick=()=>{if(!exporting&&confirm('新建将清除当前本地工程，确定？')){load({clips:[],ratio:'16:9'});scheduleSave()}};
$('save').onclick=async()=>{
 const btn=$('save');
 btn.disabled=true;btn.textContent='保存中…';
 // Invalidate previous edit/save feedback before yielding to the write queue.
 say('正在保存工程…');
 try{await persist();say('工程已保存到本机')}
 catch(e){say('工程保存失败：'+(e?.message||'无法写入本机存储'))}
 finally{btn.disabled=false;btn.textContent='保存'}
};
$('open').onclick=async()=>{
 try{
  const receipt=pendingFinalDelete?.scope===localSaveScope()?pendingFinalDelete:null;
  const generation=projectSequence,epoch=editEpoch;
  if(receipt)await saveQueue.catch(()=>{});
  const p=await loadProject();
  if(receipt&&(epoch!==editEpoch||generation!==projectSequence))throw Error('工程已有变化，请重新选择打开');
  if(!p){say('无保存工程');return}
  load(p);
  if(receipt){clearTimeout(saveTimer);saveTimer=null;clearFinalDeleteProtection(receipt)}
  say('已打开工程');
 }catch(e){say(e.message)}
};
const reconnectMedia=node('input');reconnectMedia.id='projectMediaFiles';reconnectMedia.type='file';
reconnectMedia.accept='video/*,audio/*,image/*';reconnectMedia.multiple=true;reconnectMedia.hidden=true;
const relinkProject=node('button','重连工程素材');relinkProject.id='relinkProjectMedia';relinkProject.type='button';
relinkProject.onclick=()=>{if(!projectMediaRefs.some(row=>row.sha256&&!assetMap.has(row.key)))return say('没有可校验的缺失素材。未附指纹的旧工程请手动重新导入。');reconnectMedia.click()};
$('jsonIn').after(relinkProject,reconnectMedia);
reconnectMedia.onchange=async()=>{
 const stamp=projectSequence+':'+editEpoch, state=projectMediaRefs, next=new Map();
 try{
  for(const original of reconnectMedia.files??[]){
   const keys=await matchMediaFile(state,[...assetMap.keys(),...next.keys()],original);
   for(const key of keys){
    const row=state.find(r=>r.key===key);
    const file=original.type===row.type?original:new File([original],row.name,{type:row.type});
    next.set(key,file);
   }
  }
  if(!next.size)return say('没有匹配的素材指纹；当前工程未修改。');
  if(exporting||takeSession||stamp!==projectSequence+':'+editEpoch)throw Error('工程已有变化，请重新选择素材');
  for(const [key,file] of next)assetMap.set(key,makeAsset(key,file));
  refresh();scheduleSave();say('已验证并重连 '+next.size+' 项素材；保留原片段与时间码。');
 }catch(e){say(e.message)}finally{reconnectMedia.value=''}
};
$('jsonOut').onclick=async()=>{
 const btn=$('jsonOut');btn.disabled=true;
 try{
  const data=await createProjectExport(structuredClone({clips,ratio,fps:frameRate,...reviewData(),muted:[...muted],locked:[...locked],...(clips.some(c=>c.ir?.motion)?{motionProjectVersion:1}:{})}),
   [...assetMap].map(([key,asset])=>({key,file:asset.file})),projectMediaRefs);
  download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'alan-project.json');
  if(data.mediaRefs.some(row=>!row.sha256))say('工程已导出。超过 64 MiB 的素材不生成浏览器指纹，请保留原件。');
 }catch(e){say(e.message)}finally{btn.disabled=false}
};
$('jsonIn').onclick=()=>{openAsNew=false;$('jsonFile').click()};
$('jsonFile').addEventListener('cancel',()=>{openAsNew=false});
$('jsonFile').onchange=async e=>{
 const fresh=openAsNew;openAsNew=false;const file=e.target.files?.[0];if(!file)return;
 try{
  if(file.size>64*1024*1024)throw Error('工程 JSON 超过 64 MiB');
  const stamp=projectSequence+':'+editEpoch,data=JSON.parse(await file.text());
  if(fresh){
   if(pendingFinalDelete?.scope===localSaveScope())await saveQueue;
   else if(clips.length)await persist();
   if(productionBlocked()||stamp!==projectSequence+':'+editEpoch)throw Error('工程已经变化，请重新选择文件。');
  }
  load(data);
  if(fresh){
   documentId=crypto.randomUUID().replaceAll('-','');slotKey='alan-v2-project:'+documentId;currentSummaryId=documentId;
   if(app.dataset.actorSource==='cloud-reviewed'||['loading','blocked'].includes(app.dataset.cloudActorState)){
    if(app.dataset.actorSource==='cloud-reviewed')resetToBasicActor();
    clearCloudActorStatus();
   }
   const u=new URL(location.href);u.searchParams.set('studio','editor');u.searchParams.set('project',documentId);u.searchParams.delete('flow');
   historyPageReplace(u);scheduleSave();
   if(!packagedEditor.enabled&&app.dataset.actorSource!=='imported'&&app.dataset.actorSource!=='local-reviewed')
    await restoreInitialActor();
  }
  say(projectMediaRefs.some(row=>row.sha256)?'工程 JSON 已打开。选择「重连工程素材」按指纹找回原素材。':'工程 JSON 已打开；如有外部媒体，请保留原始素材。');
 }catch(err){say(err.message)}finally{e.target.value=''}
};
async function runNativeExport(format,structured=false){
 if(['loading','blocked'].includes(app.dataset.cloudActorState)&&clips.some(c=>c.ir?.presenter&&!muted.has(c.track))){
  const error=Error('工程锁定的人物尚未加载，请前往「人物 → 模型」重试或主动选择备用模型。');
  if(structured)throw error;
  say(error.message);return null;
 }
 // A single export is not permanent approval. Consume its permission even
 // on failure, cancellation, or fallback; structured calls cannot borrow it.
 const info=production.describe(),permitted=!structured&&oneExportConsent===info.revision;
 oneExportConsent=null;
 if(info.counts.staleCaptions>0&&!permitted){
  const error=Error('有字幕已修改但仍使用原旁白。请先更新或明确保留原音。');
  if(structured)throw error;
  if(oneWorkspace){oneWorkspace.openExport();say(error.message);return null}
  if(!confirm(error.message+'仅本次导出继续使用原旁白？'))return null;
 }

 if(exporting)return;
 if(takeSession)return say('请先停止录制再导出');
 playing=false;exporting=true;lastProductionExport=null;abort=new AbortController();exportControls.busy(true);
 app.classList.add('exporting');say('正在检查导出格式…');
 try{
  while(drawBusy)await new Promise(r=>setTimeout(r,20));
  for(const a of assetMap.values())a.el.pause?.();
  const out=node('canvas');dimensions(out,true);const g=out.getContext('2d');
  const {exportVideo}=await import('./export.js');
  const {blob,profile}=await exportVideo({format,canvas:out,draw:t=>draw(out,g,t,true),
   duration:duration(),fps:frameRate,clips:clips.filter(c=>!muted.has(c.track)),assets:assetMap,
   signal:abort.signal,progress:p=>say('正在编码 '+Math.round(p*100)+'%')});
  if(abort.signal.aborted)throw Error('已取消导出');
  download(blob,'alan-video.'+profile.format);
  lastProductionExport={key:productionKey(),format:profile.format,bytes:blob.size};
  exportControls.result(profile,blob.size);
  const codecs=profile.video==='avc'?'H.264':profile.video.toUpperCase();
  const sound=profile.audio==='opus'?' + Opus':profile.audio?' + AAC':' · 无独立音轨';
  say((format==='mp4'?'MP4':'WebM')+' 已生成（'+codecs+sound+'；实拍原声暂不混合）');
 }catch(e){
  exportControls.fail(e,abort.signal.aborted);
  if(structured){say(abort.signal.aborted?'已取消导出':'导出失败：'+e.message);throw e}
  if(abort.signal.aborted)say('已取消导出');
  else {say('导出失败：'+e.message);if(e.alternative)exportControls.offer(e)}
 }finally{
  dirty=true;exporting=false;exportControls.busy(false);app.classList.remove('exporting');
 }
 return lastProductionExport;
}
const exportControls=installExportControls(runNativeExport);
$('cancel').onclick=()=>abort?.abort();
dimensions(screen);refresh();
// initialized before the first editor refresh
// The default welcome model must not race a packaged actor on first paint.
if(shouldScheduleInitialPreview(localRender,packagedEditor.enabled,openingDefaultActor))timelineFrame.request();
if(localRender){let portablePhase='idle';window.__alanRender={async actor(base64){
  if(portablePhase==='preparing')throw Error('Local portable preparation in progress');
  if(typeof base64!=='string'||base64.length>Math.ceil(20*1024*1024/3)*4)throw Error('Invalid local actor');
  const bytes=Uint8Array.from(atob(base64),v=>v.charCodeAt(0));
  exporting=true;playing=false;while(drawBusy)await new Promise(r=>setTimeout(r,10));
  const caps=await usePresenterAsset(new File([bytes],'Verified actor.glb',{type:'model/gltf-binary'}));
  generatedRuntime?.dispose();generatedRuntime=null;dirty=true;
  return {arkit:caps.arkitCount,sculpt113:!!caps.reconstructedV113};
 },async prepare(p){if(portablePhase==='preparing')throw Error('Local portable preparation in progress');exporting=true;playing=false;while(drawBusy)await new Promise(r=>setTimeout(r,10));if(!p||!Array.isArray(p.clips)||p.clips.length>100||p.clips.some(c=>!['scene','text'].includes(c.kind)))throw Error('本地逐帧首版仅支持三维场景及文字；最多100片段');load(p);if(duration()>60)throw Error('首版最长60秒');portablePhase='idle';return {duration:duration(),ratio,fps:frameRate}},
 async preparePortable(p,ticket){
  if(portablePhase==='preparing')throw Error('Local portable preparation in progress');
  portablePhase='preparing';
  try{
   const hydrated=await hydrateLocalRenderPicture(p,ticket,{signal:AbortSignal.timeout(45000)});
   exporting=true;playing=false;while(drawBusy)await new Promise(r=>setTimeout(r,10));
   load(hydrated.project,{externalLocalAudio:true});
   if(duration()!==hydrated.duration||frameRate!==hydrated.fps)throw Error('Local portable timeline changed during hydration');
   portablePhase='ready';
   return {duration:duration(),ratio,fps:frameRate,verifiedVisualMedia:hydrated.verified,externalAudioClipIds:hydrated.audioExternal};
  }catch(error){portablePhase='failed';throw error}
 },async frame(t,w,h){if(portablePhase==='preparing'||portablePhase==='failed')throw Error('Local portable media not prepared');if(!Number.isFinite(t)||t<0||t>duration()||![360,540,640,720,960,1080,1280,1440,1920,2160,2880,3840].includes(w)||![360,540,640,720,960,1080,1280,1440,1920,2160,2880,3840].includes(h))throw Error('invalid frame');const out=node('canvas');out.width=w;out.height=h;await draw(out,out.getContext('2d'),t,true);return out.toDataURL('image/png').split(',')[1]}}}
else if(packagedEditor.enabled){
 initialProjectReady=packagedEditor.start({app,load,say,
  async flush(){if(exporting||takeSession)throw Error('请先停止录制或导出');playing=false;await (saveTimer?persist():saveQueue)},
  firstFrame:()=>new Promise((ok,bad)=>{
   timelineFrame.request();
   const poll=()=>{if(previewError)return bad(Error(previewError));
    if(document.hidden||app.dataset.sampleState!=='opening'||(!dirty&&!drawBusy))return ok();
    requestAnimationFrame(poll);
   };requestAnimationFrame(poll);
  })
 }).then(()=>{if(!packagedEditor.example&&!app.inert){dirty=true;timelineFrame.request()}});
 if(packagedEditor.example)document.addEventListener('visibilitychange',()=>{
  if(document.hidden){playing=false;ordinaryPreviewAudio.finish(false);for(const {el} of assetMap.values())el.pause?.()}
 });
}
else initialProjectReady=restoreInitialActor().then(loadProject).then(p=>{if(p&&!clips.length)load(p);else if(!p&&!clips.length){dirty=true}}).catch(e=>say(e.message))
 .finally(()=>{if(openingDefaultActor){openingDefaultActor=false;dirty=true;timelineFrame.request()}});

async function loadReviewedActor(bytes,stillCurrent,cloudEntry){
 const entry=cloudEntry??await verifyReviewedActor(bytes);
 if(!stillCurrent())throw Error('人物工作台已关闭或正在导出；未切换模型');
 const caps=await usePresenterAsset(new File([bytes],'Alan V11.3.glb',{type:'model/gltf-binary'}),{
  qualify:c=>stillCurrent()&&isReviewedActorCapable(c)
 });
 app.dataset.actorSource=cloudEntry?'cloud-reviewed':'local-reviewed';app.dataset.motionDisplayModel=entry.label;
 if($('faceCapabilities'))$('faceCapabilities').textContent=describeFace(caps);
 dirty=true;timelineFrame.request();
}
function setCloudActorStatus(state='',message=''){
 const wasWaiting=['loading','blocked'].includes(app.dataset.cloudActorState);
 if(state)app.dataset.cloudActorState=state;else delete app.dataset.cloudActorState;
 if(state!=='blocked')delete app.dataset.cloudActorReference;
 if(wasWaiting&&state!=='loading'){dirty=true;timelineFrame.request()}
 const banner=$('cloudActorStatus');
 if(!banner)return;
 banner.hidden=!message;banner.textContent=message;
}
function clearCloudActorStatus(){
 delete app.dataset.cloudActorTier;
 delete app.dataset.cloudActorMode;
 setCloudActorStatus();
}
function resetToBasicActor(){
 clearPresenterAsset();delete app.dataset.motionDisplayModel;delete app.dataset.studioSdkAsset;
 app.dataset.actorSource='public';dirty=true;timelineFrame.request();
}
function blockCloudActor(mode,error,historicalReference=false){
 const subject=mode==='default'?'默认 Alan V11.3（中档）':'工程指定的 Alan 原版';
 // Only an existing validated tier preference can show a labeled reference
 // in the character inspector. The timeline and export remain blocked.
 if(historicalReference)app.dataset.cloudActorReference='true';
 else delete app.dataset.cloudActorReference;
 const reference=historicalReference?'人物工作台可查看基础参考，它不是原版，不能应用或导出。':'未用其他模型替代。';
 setCloudActorStatus('blocked',subject+'暂不可用：'+(error?.message||'读取失败')+'。'+reference+'请到「人物 → 模型」重试，或明确选择基础模型。');
}
async function restoreInitialActor(){
 const scope=projectCloudActorKey(slotKey);
 const current=()=>scope===projectCloudActorKey(slotKey)&&app.dataset.actorSource!=='imported';
 let mode='explicit',historicalReference=false;
 try{
  let pref=readCloudActorPreference(await readStore(scope));
  if(!current())return;
  if(pref?.tier===null)return; // an explicitly chosen base model is not "unset"
  historicalReference=!!pref?.tier;
  if(!pref){
   if(await restoreReviewedActor(current)||!current())return;
   mode='default';
   pref=configuredDefaultActor(stagedActorDefault);
   if(!pref)return;
  }
  const signal=AbortSignal.timeout(45000);
  const subject=mode==='default'?'默认 Alan V11.3 中档原版':'此工程锁定的 Alan V11.3 原版';
  setCloudActorStatus('loading','正在核验并加载'+subject+'。');
  const {bytes,entry}=await loadCloudReviewedActor(pref.tier,{signal});
  await loadReviewedActor(bytes,()=>current()&&!signal.aborted&&!exporting&&!takeSession,entry);
  app.dataset.cloudActorTier=entry.id;app.dataset.cloudActorMode=mode;
  setCloudActorStatus('ready');
 }catch(error){if(current())blockCloudActor(mode,error,historicalReference)}
}
const cloudActorWrites=createCloudActorWriteGate();
const cloudReview=packagedEditor.enabled||localRender?null:{
 availability:loadCloudActorAvailability,
 current:()=>app.dataset.actorSource==='cloud-reviewed'?app.dataset.cloudActorTier:null,
 blocked:()=>app.dataset.cloudActorState==='blocked'?$('cloudActorStatus')?.textContent:'',
 historicalReference:()=>app.dataset.cloudActorState==='blocked'&&app.dataset.cloudActorReference==='true',
 async load(tier,{signal,isOpen,onProgress}){return cloudActorWrites.run(async()=>{
  const key=projectCloudActorKey(slotKey),project=projectSequence,sourceRevision=presenterAssetRevision();
  const stillCurrent=()=>key===projectCloudActorKey(slotKey)&&project===projectSequence&&
   sourceRevision===presenterAssetRevision()&&isOpen()&&!signal.aborted&&!exporting&&!takeSession&&!viewGesture;
  if(!stillCurrent())throw Error('请先结束当前操作再加载模型');
  const {bytes,entry}=await loadCloudReviewedActor(tier,{signal,onProgress});
  await loadReviewedActor(bytes,stillCurrent,entry);
  if(project!==projectSequence||key!==projectCloudActorKey(slotKey)||presenterAssetRevision()!==sourceRevision+1)
   throw Error('工程或当前人物已经变化，未保存档位偏好。');
  app.dataset.cloudActorTier=entry.id;app.dataset.cloudActorMode='explicit';
  setCloudActorStatus('ready');
  let preference=null;
  try{await writeStore(cloudActorPreference(tier),key);preference=readCloudActorPreference(await readStore(key))}
  catch{}
  if(project!==projectSequence||key!==projectCloudActorKey(slotKey)||presenterAssetRevision()!==sourceRevision+1)
   throw Error('档位操作期间工程或人物已切换。');
  const receipt=nativeTierReadback(tier,cloudReview.current(),preference);
  if(!receipt.persisted)setCloudActorStatus('ready','当前会话已使用原版模型，但人物版本偏好未能保存，刷新后请重新选择。');
  return receipt;
 })},
 async clear(){return cloudActorWrites.run(async()=>{
  const key=projectCloudActorKey(slotKey),project=projectSequence,sourceRevision=presenterAssetRevision();
  await writeStore(cloudActorPreference(null),key);
  if(project!==projectSequence||key!==projectCloudActorKey(slotKey)||sourceRevision!==presenterAssetRevision())return;
  if(app.dataset.actorSource!=='public')resetToBasicActor();
  clearCloudActorStatus();
 })}
};
async function restoreReviewedActor(current){
 try{
  const saved=await readStore(REVIEWED_ACTOR_KEY);
  if(saved==null||!current())return false;
  await loadReviewedActor(saved,()=>current()&&!exporting&&!takeSession);
  return true;
 }catch(error){
  if(current()){
   app.dataset.reviewedActorWarning='未能恢复您选择的本机 Alan V11.3。请重新选择已核验模型。';
   blockCloudActor('explicit',error);
  }
  return true;
 }
}
const localReview=packagedEditor.enabled||localRender?null:{
 warning:()=>app.dataset.reviewedActorWarning,
 selected:()=>app.dataset.actorSource==='local-reviewed',
 async load(file,stillOpen){
  if(!reviewActorSize(file?.size))throw Error('请选择已核验的 Alan V11.3 原始 GLB 文件');
  const bytes=await file.arrayBuffer(),stillCurrent=()=>stillOpen()&&!exporting&&!takeSession&&!viewGesture;
  await loadReviewedActor(bytes,stillCurrent);
  delete app.dataset.reviewedActorWarning;
  clearCloudActorStatus();
  try{await writeStore(null,projectCloudActorKey(slotKey));await writeStore(bytes,REVIEWED_ACTOR_KEY)}
  catch(e){app.dataset.reviewedActorWarning='模型已用于当前会话，但浏览器未能保存。刷新后请重新选择。'}
 },
 async clear(){
  await writeStore(null,REVIEWED_ACTOR_KEY);
  if(app.dataset.actorSource==='local-reviewed')resetToBasicActor();
  delete app.dataset.reviewedActorWarning;
  clearCloudActorStatus();
  await restoreInitialActor();
 }
};

const openBuildVersion=localRender?null:installBuildVersionDialog();
if(!localRender){
 const badge=node('button','版本');badge.type='button';badge.id='buildVersion';badge.setAttribute('aria-haspopup','dialog');
 badge.setAttribute('aria-label','查看版本、提交与构建时间');
 badge.onclick=openBuildVersion;
 app.querySelector('.brand small').append(' ',badge);
 const main=document.querySelector('main'), right=document.querySelector('.assistant'), left=document.querySelector('.library');
 const nav=node('nav');nav.className='workspace-nav';main.before(nav);
 const tools=node('div');tools.className='workspace-tools';main.after(tools);
 const motion=$('motionStudio');tools.append(motion);installMotionLibrary(tools);const naturalDemo=node('button','大A自然动作检视 · 12秒');naturalDemo.id='naturalMotionDemo';naturalDemo.onclick=naturalMotionDemo;tools.prepend(naturalDemo);const graspDemo=node('button','电子器件抓握实验 · 16秒');graspDemo.id='componentGraspDemo';graspDemo.onclick=()=>{if(exporting||takeSession||locked.has(7))return say('角色轨道不可修改');try{const ir=componentGraspScene(),at=time;addScene('generated',at,{track:7,name:ir.title,ir,duration:16});seek(at);say('四种器件接触附着演示已插入，拖动时间轴检视抓握和释放')}catch(e){say(e.message)}};tools.prepend(graspDemo);const chipFilm=node('button','芯片封装科普电影 · 30秒');chipFilm.id='chipFilmDemo';chipFilm.onclick=()=>{try{if(exporting||takeSession||[1,4,7].some(t=>locked.has(t)))throw Error('场景、字幕或角色轨道不可修改');const project=chipFilmProject(),at=clips.length?duration():0;playing=false;change(()=>{ratio=project.ratio;frameRate=project.fps;$('ratio').value=ratio;$('frameRate').value=String(frameRate);for(const c of project.clips)clips.push({...c,id:id(),start:c.start+at});selected=clips.at(-project.clips.length).id;dimensions(screen)});seek(at);say('30秒芯片封装教学分镜已追加 · 4:3 / 60 FPS · 网页预览无旁白，请使用离线影片任务生成音轨')}catch(e){say(e.message)}};tools.prepend(chipFilm);const performanceDemo=node('button','大A自然表演 · 30秒');performanceDemo.id='naturalPerformanceDemo';performanceDemo.onclick=naturalPerformanceDemo;tools.prepend(performanceDemo);installDirector(tools);installScienceStudio(tools);const perf=node('div');perf.className='preview-performance';const quality=node('select');quality.id='previewScale';quality.append(new Option('预览自动','auto'),new Option('省电 216p','.2'),new Option('性能 360p','.333333'),new Option('均衡 540p','.5'),new Option('清晰 720p','.666667'));quality.onchange=()=>{previewScale=quality.value==='auto'?null:Number(quality.value);autoScale=mobilePreview?1/3:2/3;dimensions(screen)};const fps=node('output','静态');fps.id='previewPerf';const recover=node('button','恢复预览');recover.id='recoverPreview';recover.onclick=recoverMainPreview;const report=node('button','导出性能诊断');report.id='previewReport';report.onclick=()=>{const data={timestamp:new Date().toISOString(),userAgent:navigator.userAgent,mobilePreview,frameSample:JSON.parse(screen.dataset.previewPerf??'null'),gpuResourceCounts:JSON.parse(screen.dataset.renderStats??'null'),webglRecoveries:contextRecoveries,previewError,handPose:JSON.parse(screen.dataset.handPose??'null'),note:'帧率为当前设备实时播放的有效样本；GPU 时间为扩展返回的最近有效渲染样本；贴图字节仅为导入贴图基级估计，不是显存总量；WebGL资源为对象计数'};download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'alan-preview-diagnostics.json')};const gpu=node('output','GPU 等待采样');gpu.id='gpuPerf';const lod=node('select');lod.id='geometryLOD';lod.setAttribute('aria-label','几何 LOD');lod.append(new Option('几何 LOD 自动','auto'),new Option('全精度几何','full'));lod.value=lodMode;lod.onchange=()=>{lodMode=lod.value;dirty=true};perf.append(quality,lod,fps,gpu,recover,report);tools.prepend(perf);const sheet=document.querySelector('.assistant'),sheetHandle=node('div');sheetHandle.className='sheet-resize';sheetHandle.setAttribute('role','separator');sheetHandle.setAttribute('aria-label','拖动调整属性面板高度');sheet.prepend(sheetHandle);sheetHandle.onpointerdown=e=>{e.preventDefault();const y=e.clientY,h=sheet.getBoundingClientRect().height;sheetHandle.setPointerCapture(e.pointerId);sheetHandle.onpointermove=ev=>sheet.style.setProperty('--sheet-height',clamp(h+y-ev.clientY,180,window.innerHeight*.88)+'px');sheetHandle.onpointerup=()=>sheetHandle.onpointermove=null;sheetHandle.onpointercancel=()=>sheetHandle.onpointermove=null};
 const presets=node('div');presets.className='preset-strip';tools.prepend(presets);const studioDemo=node('button','电影级电子实验室 · 10秒');studioDemo.id='studioShowcase';studioDemo.onclick=()=>{try{if(exporting||locked.has(1))throw Error('场景轨道不可修改');const ir=studioShowcase(),at=time;addScene('generated',at,{name:ir.title,ir,duration:ir.duration});seek(at);say('已插入电影实验室，可编辑场景、角色、光影和镜头')}catch(e){say(e.message)}};tools.append(studioDemo);const family=node('select');family.id='packageFamily';family.setAttribute('aria-label','封装类型');family.append(new Option('通用引线键合封装','generic'),new Option('QFN（教学模型）','qfn'),new Option('SOIC（教学模型）','soic'));tools.append(family);const pkg=node('button','IC 封装与 PCB 微观实验 · 12秒');pkg.id='packageShowcase';pkg.onclick=()=>{try{if(exporting||locked.has(1))throw Error('场景轨道不可修改');const ir=packageShowcase(family.value),at=time;addScene('generated',at,{name:ir.title,ir,duration:ir.duration});seek(at);say('已插入可编辑封装、键合线及 PCB 走线')}catch(e){say(e.message)}};tools.append(pkg);
 const eShelf=mountElectronicAssets(tools);eShelf.id='electronicsCADShelf';
 const cadFile=node('input');cadFile.id='cadGLBFile';cadFile.type='file';cadFile.accept='.glb';cadFile.hidden=true;const cadButton=node('button','导入本地 GLB 电子器件');cadButton.id='cadGLBImport';cadButton.onclick=()=>cadFile.click();cadFile.onchange=async()=>{const file=cadFile.files?.[0];if(!file)return;cadButton.disabled=true;try{if(exporting||locked.has(1))throw Error('场景轨道不可修改');const ir=await importCAD(await file.arrayBuffer(),file.name);if(exporting||locked.has(1))throw Error('场景轨道不可修改');const at=time;addScene('generated',at,{name:ir.title,ir,duration:ir.duration});seek(at);say('本地 GLB 已转为可编辑网格；尺寸及来源见科学审核')}catch(e){say(e.message)}finally{cadButton.disabled=false;cadFile.value=''}};tools.append(cadButton,cadFile);
 const stepFile=node('input');stepFile.id='cadSTEPFile';stepFile.type='file';stepFile.accept='.step,.stp';stepFile.hidden=true;const stepButton=node('button','导入 STEP / STP（实验）');stepButton.id='cadSTEPImport';stepButton.onclick=()=>stepFile.click();stepFile.onchange=async()=>{const f=stepFile.files?.[0];if(!f)return;stepButton.disabled=true;try{if(exporting||locked.has(1))throw Error('场景轨道不可修改');say('本地 STEP 三角化中');const result=await readStepInWorker(await f.arrayBuffer()),ir=stepScene(result,f.name);if(exporting||locked.has(1))throw Error('场景轨道不可修改');const at=time;addScene('generated',at,{name:ir.title,ir,duration:ir.duration});seek(at);say('STEP 网格已导入，可独立编辑部件与查看毫米尺寸')}catch(e){say(e.message)}finally{stepButton.disabled=false;stepFile.value=''}};tools.append(stepButton,stepFile);
 const catalog=node('details');catalog.id='cadCatalog';catalog.className='keyframe-panel';catalog.append(node('summary','本机 CAD 器件库'));const search=node('input');search.placeholder='搜索型号 / 文件';const fav=node('input');fav.type='checkbox';const favLabel=node('label','仅收藏');favLabel.prepend(fav);const cards=node('div');const portable=node('details');portable.append(node('summary','便携 CAD 收藏（本地文件）'),node('small','仅支持未验证来源的 GLB 收藏。独立渠道传递当前收藏包 SHA-256；接收方核对文件完整性，不代表来源认证，不传递任何授权或证据回执。回流快照收藏包分 v1 / v2，v2 仅支持本版 Video Lab 互传，不能作为原始资产或授权证明。'));const portableFile=node('input');portableFile.id='cadPortableFile';portableFile.type='file';portableFile.accept='.json,application/json';const portablePin=node('input');portablePin.id='cadPortablePin';portablePin.type='text';portablePin.maxLength=64;portablePin.autocomplete='off';portablePin.spellcheck=false;const portableLabel=node('label','独立便携文件 SHA-256');portableLabel.append(portablePin);const portableStatus=node('output','尚未导入');portableStatus.id='cadPortableStatus';portableStatus.style.overflowWrap='anywhere';portableStatus.setAttribute('aria-live','polite');const portableImport=node('button','导入便携收藏');portableImport.id='cadPortableImport';portableImport.onclick=async()=>{portableImport.disabled=true;portableStatus.textContent='正在核对便携收藏';delete portableStatus.dataset.status;delete portableStatus.dataset.sha256;try{const f=portableFile.files?.[0],expected=portablePin.value.trim();if(!f||f.size>CAD_PORTABLE_MAX_BYTES)throw Error('请选择不超过8 MiB 的便携收藏文件');const imported=await importCadPortable(new Uint8Array(await f.arrayBuffer()),expected);await addPortableCAD({id:id(),scene:imported.scene,favorite:true});await renderCAD();portableStatus.textContent='便携收藏已导入 · 来源仍未验证';portableStatus.dataset.status='imported'}catch(e){await renderCAD();portableStatus.textContent=e.message;portableStatus.dataset.status='rejected'}finally{portableImport.disabled=false}};portable.append(portableLabel,portableFile,portableImport,portableStatus);catalog.append(search,favLabel,portable,cards);let catalogSeq=0;const renderCAD=async()=>{const seq=++catalogSeq;try{const entries=filterCatalog(await listCAD(),search.value,fav.checked);if(seq!==catalogSeq)return;cards.replaceChildren();if(!entries.length)cards.append(node('small','暂无本机资产。在 CAD 场景属性中保存收藏。'));for(const entry of entries){const row=node('div');row.className='keyframe-panel cad-asset-card';const preview=node('canvas');preview.width=192;preview.height=120;preview.className='cad-asset-thumbnail';preview.setAttribute('aria-label','真实网格基础姿态缩略图');const rotate=node('button','旋转预览 ↻');let angle=.65;try{const paint=makeCADThumbnail(entry.scene);preview.dataset.triangles=String(paint(preview,angle));rotate.onclick=()=>{angle+=Math.PI/4;paint(preview,angle);preview.dataset.yaw=String(angle)}}catch(e){rotate.disabled=true;preview.setAttribute('aria-label','缩略图生成失败')}row.append(preview,rotate);const insert=node('button',entry.scene.cad.partNumber||entry.scene.title);insert.onclick=()=>{try{if(exporting||locked.has(1))throw Error('场景轨道不可修改');const ir=validateScene(entry.scene),at=time;addScene('generated',at,{name:ir.title,ir,duration:ir.duration});seek(at)}catch(e){say(e.message)}};const star=node('button',entry.favorite?'★ 收藏':'☆ 收藏');star.onclick=async()=>{try{await putCAD({...entry,favorite:!entry.favorite});await renderCAD()}catch(e){say(e.message)}};const del=node('button','删除本机收藏');del.onclick=async()=>{if(!confirm('删除收藏？已插入工程的网格不受影响。'))return;try{await deleteCAD(entry.id);await renderCAD()}catch(e){say(e.message)}};row.append(insert,node('small',entry.scene.cad.format.toUpperCase()+' · '+entry.scene.objects.length+' 部件 · '+entry.scene.cad.dimensionsMm.map(v=>Number(v.toPrecision(4))).join('×')+' mm'),star,del);if(entry.scene.cad.lineage||(entry.scene.cad.favoriteSnapshot&&entry.scene.cad.favoriteSnapshot.schema!=='alan.cad.favorite-snapshot-lineage/v3')){const exp=node('button','导出便携收藏');exp.onclick=async()=>{exp.disabled=true;try{const result=await exportCadPortable(entry.scene);download(new Blob([result.bytes],{type:'application/json'}),'alan-cad-favorite.json');portable.open=true;portableStatus.dataset.status='exported';portableStatus.textContent=(entry.scene.cad.favoriteSnapshot?'当前收藏包 SHA-256（历史来源未验证，'+(entry.scene.cad.favoriteSnapshot.schema==='alan.cad.favorite-snapshot-lineage/v2'?'v2 仅本版 Video Lab':'v1 快照')+'）：':'便携收藏 SHA-256：')+result.sha256;portableStatus.dataset.sha256=result.sha256}catch(e){portable.open=true;portableStatus.textContent=e.message;portableStatus.dataset.status='rejected';delete portableStatus.dataset.sha256}finally{exp.disabled=false}};row.append(exp)}cards.append(row)}}catch(e){if(seq===catalogSeq)cards.textContent='器件库读取失败：'+e.message}};search.oninput=renderCAD;fav.onchange=renderCAD;tools.append(catalog);connectCatalogRefresh({details:catalog,summary:catalog.firstElementChild,events:document,render:renderCAD});
 for(const [label,target] of [['大A角色','alanPresenter'],['行走','alanWalk'],['挥手','alanWave'],['GaN 科学动画','ganDemo']]){
 const b=node('button',label);b.onclick=()=>$(target).click();presets.append(b)}
 for(const [label,action] of [['角色动画',()=>{tools.hidden=false;motion.open=true}],['场景搭建',()=>{left.classList.add('drawer-open');right.classList.remove('drawer-open');$('search').focus()}],['科学动画',()=>{right.classList.add('drawer-open');left.classList.remove('drawer-open');$('ganDemo').focus()}],['时间轴剪辑',()=>{const toggle=$('timelineToggle');if(toggle?.getAttribute('aria-expanded')==='false')toggle.click();document.querySelector('.timeline').scrollIntoView({block:'nearest'})}],['渲染导出',()=>{$('export').scrollIntoView({block:'nearest',inline:'nearest'});$('export').focus()}]]){
 const b=node('button',label);b.onclick=()=>{nav.querySelectorAll('button').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page');action()};nav.append(b)}
 nav.firstChild.setAttribute('aria-current','page');
 const bar=document.querySelector('.center .bar');
 const setDrawer=panel=>{const open=!panel.classList.contains('drawer-open');for(const p of [left,right])p.classList.remove('drawer-open');if(open)panel.classList.add('drawer-open')};
 for(const [label,panel] of [['素材',left],['属性 / AI',right]]){const b=node('button',label);b.className='drawer-toggle';b.onclick=()=>setDrawer(panel);bar.append(b)}
 const timeline=document.querySelector('.timeline'), timelineBar=timeline.querySelector('.bar');const toggle=node('button','收起轨道');toggle.id='timelineToggle';toggle.setAttribute('aria-expanded','true');timelineBar.prepend(toggle);toggle.onclick=()=>{const closed=timeline.classList.toggle('timeline-collapsed');toggle.textContent=closed?'展开轨道':'收起轨道';toggle.setAttribute('aria-expanded',String(!closed))};const expand=node('button','全屏时间轴');expand.id='timelineFull';expand.setAttribute('aria-pressed','false');timelineBar.prepend(expand);expand.onclick=()=>{const full=timeline.classList.toggle('timeline-full');expand.setAttribute('aria-pressed',String(full));expand.textContent=full?'退出全屏':'全屏时间轴';if(full&&timeline.classList.contains('timeline-collapsed'))toggle.click()};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&timeline.classList.contains('timeline-full'))expand.click()});
 const modes=node('button','简洁模式');modes.id='workspaceMode';modes.setAttribute('aria-pressed','false');nav.after(modes);modes.onclick=()=>{const simple=app.classList.toggle('simple-workspace');modes.textContent=simple?'专业模式':'简洁模式';modes.setAttribute('aria-pressed',String(simple));if(simple){$('animationInspector').open=false;for(const p of [left,right])p.classList.remove('drawer-open')}};
 for(const panel of [left,right]){const b=node('button','关闭面板');b.className='drawer-toggle';b.onclick=()=>panel.classList.remove('drawer-open');panel.prepend(b)}
 installMobileStudio({app,nav,main,tools,presets,motion,bar,left,right,timeline,timelineBar,modes,perf,insertElectronic:insertElectronicScene,insertElectronicLesson,appendElectronic,canAppendElectronic});
 contextInspector.refresh();
 const appLaunch=node('button');appLaunch.id='openMotionLibrary';appLaunch.type='button';
 appLaunch.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="15" cy="4" r="2"/><path d="m7 21 4-4 1-5m-7 0 4-4 4 1 4 4h4m-8-4-2 7 5 2 1 4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>场景与动作库</span>';
 appLaunch.setAttribute('aria-haspopup','dialog');
 appLaunch.setAttribute('aria-controls','motionLibraryPro');
 appLaunch.onclick=()=>motionLibraryPro.open();
 nav.insertBefore(appLaunch,nav.children[1]);
 function jumpTo(target){
  const el=$(target);if(!el)return;
  const details=el.closest('details');if(details)details.open=true;
  el.scrollIntoView({block:'center'});el.focus({preventScroll:true});
 }
 motionLibraryPro=installMotionLibraryWorkspace({
  host:document.body,
  openGuard:()=>!app.inert&&!exporting&&!takeSession&&!generationBusy&&!viewGesture,
  pause(){playing=false;rehearsal=false;clearMotion();updateClock();for(const {el} of assetMap.values())el.pause?.()},
  read:()=>({epoch:editEpoch,project:projectSequence,frame:Math.max(0,Math.round(time*frameRate)),
   fps:frameRate,clips,selected,locked,muted,blocked:app.inert||playing||exporting||generationBusy||!!takeSession||!!viewGesture}),
  insert(batch,{start}){change(()=>{clips.push(...batch);selected=batch[1].id;objectId='@presenter'});seek(start)},
  showInsertion({start}){
   if(timeline.classList.contains('timeline-collapsed'))$('timelineToggle').click();
   const lanes=$('lanes'),actor=lanes.querySelector('.lane[data-track="7"] .clip.selected');
   lanes.scrollLeft=Math.max(0,start*zoom-lanes.clientWidth*.28);
   requestAnimationFrame(()=>actor?.scrollIntoView({block:'nearest',inline:'nearest'}));
  },
  notice:say,
  modelName:()=>app.dataset.motionDisplayModel??(app.dataset.sampleModel?'Alan '+app.dataset.sampleModel:'Alan · 当前 3D 模型'),
  shortcuts:{
   preview:()=>$('play').click(),export:()=>$('export').click(),cad:()=>$('scultaLaunch').click(),
   import:()=>$('file').click(),glb:()=>$('cadGLBFile').click(),step:()=>$('cadSTEPFile').click(),
   favorites:()=>jumpTo('savedPoseSelect'),record:()=>jumpTo('motionRecord'),face:()=>faceProStudio?.open(),
   model:()=>$('facialGlb').click(),ai:()=>nav.querySelector('[aria-label="AI 创作"]')?.click(),
   example:()=>{const sample=$('sampleSwitch');if(app.dataset.sampleState==='local'&&sample)sample.click();else if(!packagedEditor.example)$('ganDemo').click();else seek(0)}
  }
 });
 // Use the same canonical launch affordance on phones and when opening a shared preview.
 if(new URLSearchParams(location.search).get('studio')==='motions'){
  if(!packagedEditor.enabled)queueMicrotask(()=>motionLibraryPro.open());
  else new MutationObserver((_,watcher)=>{
   if(!app.inert&&['ready','local'].includes(app.dataset.sampleState)){watcher.disconnect();motionLibraryPro.open()}
  }).observe(app,{attributes:true,attributeFilter:['data-sample-state']});
 }

 installReviewMarks({
  screen,tracks,say,
  read:()=>({annotations,clips,selected,time,duration:duration(),fps:frameRate,blocked:exporting||!!takeSession,
   ready:!drawBusy&&!dirty&&!previewError&&!playing,error:previewError}),
  seekFrame:frame=>{playing=false;seek(frame/frameRate)},
  commit:notes=>change(()=>{annotations=notes}),
  hit:(x,y)=>{
   if(!visibleScene||drawBusy||dirty||Math.abs(visibleScene.time-time)>1e-6)return null;
   const hit=generatedRuntime?.directHit(x,y);
   if(!hit)return null;
   const clip=hit.id==='@presenter'?visibleScene.actor:visibleScene.clip;
   return clip?{clipId:clip.id,objectId:hit.id}:null;
  }
 });
 const scultaState=()=>({
  revision:[projectSequence,editEpoch,frameRate,ratio].join(':'),aspect:screen.width/screen.height,
  busy:app.inert||playing||exporting||generationBusy||!!takeSession||!!viewGesture,
  clips,selected,fps:frameRate,notes:annotations,project:projectSequence,
  disabled:locked.has(1)||muted.has(1)
 });
 window.alanScultaScene=createScultaSceneAdapter({
  read:scultaState,
  replace:(clip,ir)=>change(()=>{clip.ir=ir}),
  pause:()=>{if(exporting||takeSession)return false;playing=false;for(const a of assetMap.values())a.el?.pause?.();return true},
  render:async(ir,at,signal)=>{
   // Allow an in-flight cold GLB/texture upload to finish on slower devices.
   const until=performance.now()+12000;
   while(drawBusy&&performance.now()<until){
    signal?.throwIfAborted();
    await new Promise(resolve=>setTimeout(resolve,16));
   }
   signal?.throwIfAborted();
   if(drawBusy||scultaState().busy)throw Error('预览正忙，请稍后重试');
   const out=node('canvas');out.width=mobilePreview?640:960;out.height=out.width*9/16;
   const g=out.getContext('2d');if(!g)throw Error('无法创建 CAD 预览画布');
   drawBusy=true;
   try{
    const r=mainRuntime();if(r.contextLost)throw Error('请先恢复主预览');
    visibleScene=null;gizmoHit=null;ikHit=null;boneHit=null;
    r.setQuality(cinematicQuality.quality());r.setLODPreview(false);
    g.drawImage(r.render(ir,at,out.width,out.height),0,0);
    out.dataset.renderStats=JSON.stringify(r.stats);
    return out;
   }finally{drawBusy=false;dirty=true}
  },
  append:ir=>{
   const start=clips.length?Math.ceil(duration()*frameRate-1e-8)/frameRate:0;
   time=start;objectId=ir.objects[0].id;
   addScene('generated',start,{name:ir.title,ir,duration:ir.duration});
   return {clipId:selected,objectIds:ir.objects.map(o=>o.id),duration:ir.duration,start};
  }
 });
 faceStudio=installFaceStudio({
  context:()=>{
   const c=selectedClip(),actor=c?.ir?.presenter?c:null;
   const visible=actor&&active(actor,time)&&!muted.has(actor.track)&&(actor.track===7?screen.dataset.actorClip===actor.id:screen.dataset.sceneClip===actor.id);
   return {actor,visible,hasActor:clips.some(k=>k.ir?.presenter&&!muted.has(k.track)),blocked:!visible||playing||exporting||!!takeSession||locked.has(actor.track),
    at:actor?localTime(actor,time):0,start:actor?.offset??0,end:actor?Math.min(actor.ir.duration,actor.offset+actor.duration):0};
  },
  commit:updateIR,say,
  openActor:()=>{
   const candidates=clips.filter(k=>k.ir?.presenter&&!muted.has(k.track)&&!k.nla?.disabled);
   const actor=candidates.find(k=>k.id===screen.dataset.actorClip)??candidates[0];
   if(actor)select(actor);else $('naturalPerformanceDemo').click();
  },
  seekKey:(actor,at)=>{playing=false;seek(actor.start+at-actor.offset)}
 });
 const faceLaunch=node('button');faceLaunch.id='openFacePro';faceLaunch.type='button';
 faceLaunch.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.4 10h.01m7.2 0h.01M8 14a4.8 4.8 0 0 0 8 0" stroke-linecap="round"/></svg><span>人物表情</span>';
 faceLaunch.setAttribute('aria-haspopup','dialog');faceLaunch.setAttribute('aria-controls','faceProStudio');
 faceLaunch.onclick=()=>faceProStudio.open();
 appLaunch.after(faceLaunch);
 const faceActors=()=>clips.filter(x=>x.kind==='scene'&&x.ir?.presenter&&!muted.has(x.track)&&!x.nla?.disabled);
 function activeFaceActor(){
  const candidates=faceActors(),explicit=selectedClip();
  return (explicit?.ir?.presenter?explicit:null)??candidates.find(c=>c.id===screen.dataset.actorClip&&active(c,time))??
   candidates.find(c=>c.track===7&&active(c,time))??candidates.find(c=>active(c,time))??candidates[0]??null;
 }
 function faceAudio(playing,t,reset=false){
  faceAudition=playing;
  const c=playing&&clips.find(x=>x.track===5&&x.kind==='audio'&&active(x,t)&&!muted.has(5)),a=c&&assetMap.get(c.asset);
  if(faceAudioKey&&faceAudioKey!==c?.asset)assetMap.get(faceAudioKey)?.el.pause();
  faceAudioKey=c?.asset??null;
  if(!a)return;
  a.el.muted=false;a.el.volume=c.gain??1;
  const sync=localTime(c,t);
  if(reset||Math.abs(a.el.currentTime-sync)>.26)a.el.currentTime=sync;
  if(a.el.paused)a.el.play().catch(()=>{});
 }
 function faceWave(){
  if(muted.has(5))return [];
  const c=clips.filter(k=>k.track===5&&k.kind==='audio'&&assetMap.get(k.asset)?.peaks);
  if(!c.length)return [];
  const total=duration();
  return Array.from({length:180},(_,i)=>{
   const at=(i+.5)*total/180;
   const clip=c.find(x=>active(x,at));if(!clip)return 0;
   const a=assetMap.get(clip.asset),k=Math.floor(localTime(clip,at)/a.peakDuration*a.peaks.length);
   return (a.peaks[k]??0)*(clip.gain??1);
  });
 }
 function goFaceTools(actor,at,target){
  if(actor){select(actor);seek(Math.max(actor.start,Math.min(at,actor.start+actor.duration-1/frameRate)))}
  $('faceStudioJump').click();
  if(target){$(target)?.click();$(target)?.focus({preventScroll:true})}
 }
 faceProStudio=installFaceProWorkspace({
  host:document.body,notice:say,modelName:()=>app.dataset.motionDisplayModel??(app.dataset.sampleModel?'Alan '+app.dataset.sampleModel:'Alan · 当前 3D 模型'),
  reviewAssets:()=>app.dataset.motionDisplayModel?null:packagedEditor.reviewAssets?.()??null,
  read:()=>({actor:activeFaceActor(),clips,epoch:editEpoch,project:projectSequence,modelRevision:presenterAssetRevision(),caps:generatedRuntime?.presenterDiagnostics?.face,
   frame:Math.max(0,Math.round(time*frameRate)),fps:frameRate,duration:duration(),locked,muted,mainPlaying:playing,blocked:app.inert||playing||exporting||generationBusy||!!takeSession||!!viewGesture}),
  pauseMain(){playing=false;rehearsal=false;clearMotion();faceAudio(false,0);for(const {el} of assetMap.values())el.pause?.()},
  chooseActor({positionFirst=false}={}){
   if(positionFirst)selected=null;
   const a=activeFaceActor();if(a&&a.id!==selected){if(!positionFirst||active(a,time))select(a)}
   if(a&&!positionFirst&&!active(a,time))select(a);
   return a;
  },
  createActor(){
   if(locked.has(7)||muted.has(7)||exporting||takeSession){say('请先启用并解锁 ALAN 轨道');return false}
   $('naturalPerformanceDemo').click();return !!activeFaceActor();
  },
  jump(at,{actor}={}){playing=false;if(actor&&clips.includes(actor)&&selected!==actor.id){selected=actor.id;objectId='@presenter';refresh()}seek(at)},
  commit:(c,ir)=>change(()=>{c.ir=ir;selected=c.id;objectId='@presenter'}),
  shift:op=>{
   const context=activeFaceActor(),at=time;
   $(op).click();
   const a=context&&clips.find(x=>x.id===context.id&&x.ir?.presenter);
   if(a){select(a);seek(Math.max(a.start,Math.min(at,a.start+a.duration-1/frameRate)))}
  },audio:faceAudio,waveform:faceWave,
  compare:(actor,after,st,next)=>renderEditComparison({before:clips,after:clips.map(x=>x===actor?{...x,ir:after}:x),
   note:{frame:next.entry?Math.round((next.start+Math.min(next.duration*.7,Math.max(next.entry.entry,next.duration*.5)))*st.fps):st.frame,fps:st.fps,objectId:'@presenter'}}),
  shortcuts:{
   motions:()=>motionLibraryPro.open(),export:()=>$('export').click(),voice:(a,t)=>goFaceTools(a,t,'faceMouth'),
   advanced:(a,t)=>goFaceTools(a,t,'faceAssets'),keys:(a,t)=>goFaceTools(a,t,'faceExpressions'),
   assets:()=>{left.classList.add('drawer-open');$('search').focus()},
   ai:()=>nav.querySelector('[aria-label="AI 创作"]')?.click(),
   annotate:(a,t)=>{
    if(!a)return say('请先选择可编辑的人物片段');
    select(a);seek(Math.max(a.start,Math.min(t,a.start+a.duration-1/frameRate)));$('reviewOpen').click();
    if(!$('reviewMarks')?.open)return;
    const picker=$('markClip');if([...picker.options].some(o=>o.value===a.id)){picker.value=a.id;picker.dispatchEvent(new Event('change'))}
    const feature=$('markObject');if([...feature.options].some(o=>o.value==='@presenter')){feature.value='@presenter';feature.dispatchEvent(new Event('change'))}
    const d=$('reviewMarks');reviewFaceCamera=true;dirty=true;
    d.addEventListener('close',()=>{reviewFaceCamera=false;dirty=true},{once:true});
    $('markRequest').placeholder='例：眉毛表情改为惊讶 70%。先在画面圈出五官，再指定首末帧。';
   }
  }
 });
 let approvedTiers=null;
 function characterTierModel(){
  if(app.dataset.motionDisplayModel)return null;
  if(approvedTiers)return approvedTiers;
  const manifest=packagedEditor.characterTiers?.();
  if(!manifest)return null;
  approvedTiers=createCharacterTiers(manifest,{base:location.href,sdkAssets:packagedEditor.sdkAssets,revision:presenterAssetRevision,async load(bytes,{canInstall}){
   const prior=generatedRuntime?.faceCapabilities;
   await usePresenterAsset(new File([bytes],'Alan V11.glb',{type:'model/gltf-binary'}),{qualify:caps=>canInstall()&&caps.reconstructedV11&&(app.dataset.sampleModel!=='V11.3'||caps.reconstructedV113&&caps.arkitCount===52)&&caps.arkitCount>=34&&caps.visemeCount===6&&caps.blink&&(!prior?.arkitChannels||prior.arkitChannels.every(k=>caps.arkitChannels.includes(k)))});
   dirty=true;
  }});
  return approvedTiers;
 }
 installCharacterStudio({app,nav,ready:initialProjectReady,sample:packagedEditor.enabled,notice:say,reviewAssets:()=>app.dataset.motionDisplayModel?null:packagedEditor.reviewAssets?.(),
  models:{get choices(){return characterTierModel()?.choices??[]},current:()=>characterTierModel()?.current(),select:(id,session)=>characterTierModel().select(id,session),localReview,cloudReview},
  guard:()=>!app.inert&&!exporting&&!generationBusy&&!takeSession&&!viewGesture,
  currentTake({preserveFrame=false}={}){
   const actor=activeFaceActor();
   // Never silently edit a different shot somewhere else on the timeline.
   if(!actor||actor!==selectedClip()&&!active(actor,time))return null;
   const source=actor.ir,revision=projectSequence+':'+editEpoch;
   const range=actor.start.toFixed(1)+'–'+(actor.start+actor.duration).toFixed(1)+' 秒';
   const trimmed=actor.offset>1e-6||Math.abs(actor.duration-source.duration)>1e-6;
   const unavailable=trimmed?'裁剪过的片段请使用时间轴表情工具，或在片尾新建人物。':
    source.duration>30?'超过 30 秒的片段请使用时间轴表情工具。':null;
   return {source,range,name:actor.name,unavailable,commit(next){
    if(unavailable)throw Error(unavailable);
    if(revision!==projectSequence+':'+editEpoch||!clips.includes(actor)||actor.ir!==source)
     throw Error('工程已变化，请重开人物工作台。');
    if(locked.has(actor.track)||muted.has(actor.track)||actor.nla?.disabled)
     throw Error('请先解锁并启用人物所在轨道。');
    if(productionBlocked()||production.pending())throw Error('请先完成当前操作与草稿审阅。');
    const ir=validateScene(next);
    if(!ir.presenter||ir.duration!==source.duration)throw Error('请保持原片段时长与人物绑定。');
    change(()=>{actor.ir=ir;selected=actor.id;objectId='@presenter';if(!active(actor,time)&&!preserveFrame)time=actor.start});
    seek(time);
   }};
  },
  async leasePreview(signal){
   if(app.dataset.sampleModel!=='V11.3'&&!['local-reviewed','cloud-reviewed'].includes(app.dataset.actorSource))return;
   characterRendererLease=true;
   signal.addEventListener('abort',()=>{characterRendererLease=false;dirty=true},{once:true});
   // Leave the last 2D monitor pixels in place. Wait for a pending draw,
   // then release its GL skin and shadow textures while the dialog owns
   // the actor. The immutable loader and the project are not reset.
   while(drawBusy&&!signal.aborted)await new Promise(ok=>setTimeout(ok,10));
   if(signal.aborted)return;
   generatedRuntime?.dispose();generatedRuntime=null;
  },
  pause(){playing=false;rehearsal=false;clearMotion();faceAudio(false,0);for(const {el} of assetMap.values())el.pause?.();updateClock()},
  insert(ir,{preserveFrame=false}={}){
   if(exporting||playing||takeSession||generationBusy||viewGesture||locked.has(1)||muted.has(1))throw Error('请先停止录制并解锁、启用场景轨');
   const at=time, scroll=$('lanes').scrollLeft;
   const start=clips.length?Math.ceil(duration()*frameRate-1e-8)/frameRate:0;
   if(start+ir.duration>3600)throw Error('超过工程时长上限');
   const scene=validateScene(ir);
   addScene('generated',start,{track:1,ir:scene,name:scene.title,duration:scene.duration});
   objectId='@presenter';seek(preserveFrame?at:start);
   if(document.querySelector('.timeline.timeline-collapsed'))$('timelineToggle').click();
   $('lanes').scrollLeft=preserveFrame?scroll:Math.max(0,start*zoom-$('lanes').clientWidth*.18);
  }
 });
 const assetTools=node('details');assetTools.id='unifiedAssetTools';
 assetTools.append(node('summary','人物、动作与科学器件'));
 const commands=node('div');commands.className='unified-asset-commands';
 for(const [id,label,action] of [
  ['unifiedCharacter','编辑 Alan · 换装与表情',()=>$('openCharacterStudio').click()],
  ['unifiedActions','场景与动作库',()=>$('openMotionLibrary').click()],
  ['unifiedCAD','科学 CAD',()=>$('scultaLaunch').click()],
  ['unifiedActorFile','载入授权角色 GLB / ZIP',()=>$('facialGlb').click()]
 ]){
  const b=node('button',label);b.type='button';b.id=id;b.onclick=action;commands.append(b);
 }
 const extra=node('div');extra.className='unified-asset-commands';
 for(const [url,label] of [
  ['/character-studio/?studio=capture','动捕与人物精修 ↗'],
  ['/character-studio/?studio=cloth','衣料接触 · XPBD ↗'],
  ['/character-studio/?studio=director','人物动作导演 ↗'],
  ['/avatar/','本机图片生成 ↗'],
  ['/reconstruction/','私有 Worker ↗']
 ]){
  const link=node('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';extra.append(link);
 }
 const buildLink=node('button','版本、提交与构建时间');buildLink.type='button';buildLink.id='unifiedBuildVersion';buildLink.onclick=()=>badge.click();extra.append(buildLink);
 assetTools.append(commands,extra,node('small','带 ↗ 的工具在新标签页打开，当前工程保留。角色 ZIP 仅载入源模型，不替换时间轴。'));
 $('import').after(assetTools);
 app.dataset.actorSource=packagedEditor.enabled?'pending':'public';
 const cloudBanner=node('p');cloudBanner.id='cloudActorStatus';cloudBanner.className='cloud-actor-status';
 cloudBanner.hidden=true;cloudBanner.setAttribute('role','status');document.querySelector('.center .bar').after(cloudBanner);
 const openFaceQuery=new URLSearchParams(location.search).get('studio')==='face';
 if(openFaceQuery){
  if(!packagedEditor.enabled)initialProjectReady.then(()=>faceProStudio.open());
  else new MutationObserver((_,watcher)=>{
   if(!app.inert&&['ready','local'].includes(app.dataset.sampleState)){watcher.disconnect();faceProStudio.open()}
  }).observe(app,{attributes:true,attributeFilter:['data-sample-state']});
 }
}

// One revision-guarded edit path for the seven-step rail and structured callers.
// Editing stays in the V10 document; the rail has no separate project or undo stack.
let lastProductionExport=null;
const productionKey=()=>projectSequence+':'+editEpoch;
const productionBlocked=()=>app.inert||playing||exporting||generationBusy||!!takeSession||!!viewGesture;
const production=createProductionStudio({
 async narrate({script,duration,revision}){
  const {renderProductionVoice}=await import('./production-voice.mjs');
  const {file}=await renderProductionVoice({script,duration,onProgress:say});
  if(production.describe().revision!==revision)throw Error('工程已更改，未写入新旁白。');
  return importProductionAudio(file,5);
 },
 async render({format,quality}){
  $('quality').value=String(quality);
  return runNativeExport(format,true);
 },
 read:()=>({clips,ratio,fps:frameRate,epoch:editEpoch,project:projectSequence,locked,muted,
  notes:annotations,hasAsset:key=>assetMap.has(key),blocked:productionBlocked(),exported:lastProductionExport?.key===productionKey()}),
 commit:({clips:next,ratio:r,fps,selected:sel,time:t,notes})=>{
  change(()=>{
   clips=next;ratio=r;frameRate=fps;selected=sel;time=t;
   if(notes)annotations=notes;
   $('ratio').value=r;$('frameRate').value=String(fps);
   dimensions(screen);
  });
  seek(t);
 },
 undo:()=>{if(!history.length)throw Error('没有可撤销的记录');future.push(snap());restore(history.pop())}
});

async function importProductionAudio(file,track){
 if(![5,6].includes(track)||productionBlocked()||locked.has(track))throw Error('请先暂停并解锁音轨');
 if(!file.size||file.size>64*1024*1024)throw Error('请选择小于 64 MB 的有效音频');
 if(!duration())throw Error('请先创建影片，再导入音频');
 const replaced=new Set(clips.filter(c=>c.track===track&&c.kind==='audio').map(c=>c.id));
 if(annotations.some(note=>replaced.has(note.clipId)))throw Error('原音轨仍有关联批注，请先处理批注。');
 const keyAtStart=productionKey(),len=duration();
 let prepared;
 if(track===5){
  const {prepareProductionNarration}=await import('./production-narration.mjs');
  prepared=await prepareProductionNarration({file,clips,start:0,end:len});
 }else{
  const audio=await new OfflineAudioContext(2,1,48000).decodeAudioData(await file.arrayBuffer());
  if(!file.type.startsWith('audio/'))file=new File([file],file.name,{type:'audio/wav'});
  prepared={file,duration:Math.min(len,audio.duration),start:0,updates:[]};
 }
 if(keyAtStart!==productionKey()||productionBlocked()||locked.has(track)||
    (prepared.updates.length&&locked.has(7)))throw Error('工程发生变化或角色轨已锁定，请重试');
 if(!(prepared.duration>0))throw Error('音频没有可用内容');
 const key=id(),asset=makeAsset(key,prepared.file);
 const replacements=new Map(prepared.updates.map(u=>[u.id,u.ir]));
 // Preserve previous assets for native undo; never overwrite bundled sample files.
 const next=clips.filter(c=>!(c.kind==='audio'&&c.track===track))
  .map(c=>replacements.has(c.id)?{...c,ir:replacements.get(c.id)}:c);
 const audio={id:id(),asset:key,name:prepared.file.name,track,kind:'audio',start:prepared.start,
  offset:0,gain:track===6?.16:1,duration:Math.min(prepared.duration,len-prepared.start)};
 change(()=>{
  assetMap.set(key,asset);
  const updated=track===5&&!locked.has(4)?clearVoicedCaptions(next,audio.start,audio.start+audio.duration):next;
  clips=[...updated,audio];selected=audio.id;
 });
 seek(prepared.start);
 return {duration:audio.duration,lipSync:replacements.size>0,alignment:prepared.alignment};
}

// The sentence director stages precisely one native caption and its related
// audio. No published state changes until one explicit, guarded history edit.
function sentenceMuteBlock(c){
 if(muted.has(5))return '旁白轨已静音，请先启用。';
 if(muted.has(7)&&clips.some(a=>a.track===7&&a.ir?.presenter&&a.start<c.start+c.duration&&a.start+a.duration>c.start))
  return '本句角色轨已静音；不会修改未启用的角色。';
 return '';
}
function sentenceVoiceState(){
 return {clips,locked,muted,hasAsset:key=>!!assetMap.get(key)?.file};
}
function captureSentenceDirector(cueId){
 if(productionBlocked()||production.pending())throw Error('请先暂停或结束当前审阅。');
 const c=clips.find(x=>x.id===cueId&&x.track===4&&x.kind==='text');
 if(!c||muted.has(4))throw Error('请选择启用的文案片段。');
 const voice=cueVoices(c,clips),original=voice.length===1?voice[0]:null;
 const file=original&&!muted.has(5)?assetMap.get(original.asset)?.file:null;
 const start=original?Math.max(c.start,original.start):c.start;
 return {revision:productionKey(),cue:structuredClone(c),locked:locked.has(4),
  block:cueBlock(c,{clips,locked,notes:annotations})||sentenceMuteBlock(c),
  keepBlock:keepVoiceBlock(c,sentenceVoiceState()),
  original:file?{file,offset:(original.offset??0)+start-original.start,
    duration:Math.min(c.start+c.duration,original.start+original.duration)-start,gain:original.gain??1}:null};
}
function validateSentenceDirector(draft,text){
 if(!draft||draft.revision!==productionKey()||production.pending()||productionBlocked())
  throw Error('工程已变化或有待审草稿，请重新选择本句。');
 const c=clips.find(x=>x.id===draft.cue.id&&x.track===4&&x.kind==='text');
 if(!c||locked.has(4)||muted.has(4))throw Error('文案轨已锁定或片段不可用。');
 if(typeof text!=='string'||!text.trim()||text.length>180)throw Error('请输入 1 至 180 字的文案。');
 return c;
}
function applySentenceText(draft,text){
 const c=validateSentenceDirector(draft,text);
 if(text===c.text)return;
 change(()=>writeCaption(c,text,clips));
}
function confirmKeepSentence(draft){
 const c=validateSentenceDirector(draft,draft?.cue?.text);
 if(c.text!==draft.cue.text)throw Error('本句已变化，请重新选择。');
 const retained=acknowledgeCue(c,sentenceVoiceState());
 change(()=>{c.voiceRetention=retained.voiceRetention});
}
async function prepareSentenceDirector(draft,text,file,gain){
 const c=validateSentenceDirector(draft,text);
 if(!(file instanceof File)||!file.size||file.size>24*1024*1024)throw Error('请选择小于 24 MB 的本机音频。');
 if(!Number.isFinite(gain)||gain<0||gain>1)throw Error('本句音量应在 0–100% 之间。');
 const mute=sentenceMuteBlock(c);if(mute)throw Error(mute);
 const snapshot=structuredClone(clips),copy=snapshot.find(x=>x.id===c.id);
 copy.text=text;
 const prepared=await prepareCue(copy,{clips:snapshot,locked:new Set(locked),notes:structuredClone(annotations)},file,{preserveOutside:true});
 validateSentenceDirector(draft,text);
 const audio=prepared.clips.find(x=>x.asset===prepared.key);
 if(!audio)throw Error('未生成可用的本句音频。');
 audio.gain=gain;
 return {...prepared,draft,text,gain,duration:audio.duration};
}
function applySentenceDirector(packet){
 const c=validateSentenceDirector(packet?.draft,packet?.text);
 const stop=cueBlock(c,{clips,locked,notes:annotations})||sentenceMuteBlock(c);
 if(stop)throw Error(stop);
 const asset=makeAsset(packet.key,packet.file);
 change(()=>{assetMap.set(packet.key,asset);clips=packet.clips;selected=c.id;});
 seek(c.start);
}
function capturePerformanceDraft(){
 if(productionBlocked())throw Error('请先暂停播放或结束当前操作');
 const at=clips.filter(c=>active(c,time)&&!muted.has(c.track));
 const actors=at.filter(c=>c.track===7&&c.ir?.presenter),voices=at.filter(c=>c.kind==='audio'&&c.track===5);
 if(actors.length!==1||voices.length!==1)throw Error('当前位置需要一段角色及一段旁白，不可重叠');
 const actor=actors[0],audio=voices[0],file=assetMap.get(audio.asset)?.file;
 if(!file)throw Error('需要重连旁白的本地文件');
 return {key:productionKey(),actor:structuredClone(actor),audio:structuredClone(audio),file};
}
function commitPerformanceDraft(draft,cue,settings){
 if(productionBlocked()||draft.key!==productionKey())throw Error('工程已变化，请重新载入对齐收据');
 const actor=clips.find(c=>c.id===draft.actor.id),audio=clips.find(c=>c.id===draft.audio.id);
 if(!actor||!audio||muted.has(7)||muted.has(5)||assetMap.get(audio.asset)?.file!==draft.file)throw Error('角色、旁白或音频源已变化');
 const editActor=settings.mouth||settings.side!=='none',editAudio=Math.abs(settings.gain-(audio.gain??1))>1e-7;
 if((editActor&&locked.has(7))||(editAudio&&locked.has(5)))throw Error('相关轨道被锁定，未应用');
 if(!editActor&&!editAudio)throw Error('没有需要应用的修改');
 const next=stagePerformance({actor,audio,cue,settings});
 change(()=>{if(editActor)actor.ir=next.ir;if(editAudio)audio.gain=next.gain});
}
if(!localRender&&workspaceRoute==='native'){
 function inspectModule({track,kind,generated,hasMotion,useObject}){
   if(productionBlocked())throw Error('请先暂停播放或结束当前操作。');
   const matches=c=>(track===undefined||c.track===track)&&(!kind||c.kind===kind)&&
    (!generated||c.scene==='generated')&&(!hasMotion||c.ir?.motion);
   const candidates=clips.filter(matches);
   const current=selectedClip();
   const clip=candidates.includes(current)?current:candidates.find(c=>active(c,time))??candidates[0];
   if(!clip)return false;
   if(useObject)objectId=clip.ir?.objects?.[0]?.id??'@camera';
   select(clip,useObject?'object':'clip');return true;
 }
 function selectProductionClip(clipId,targetTime){
   const clip=clips.find(c=>c.id===clipId);
   if(!clip||productionBlocked())throw Error('片段已更改，或工程忙碌。请暂停后重试。');
   select(clip);seek(Number.isFinite(targetTime)&&active(clip,targetTime)?targetTime:clip.start);
 }
 // Gate fast expression authoring on the user's explicitly selected visible
 // actor. The full Face Pro workspace retains its legacy actor chooser.
 let quickFaceCache=null;
 function readProCharacter(){
  const c=selectedClip(),actor=c?.ir?.presenter?c:null,
   busy=productionBlocked()||!!production.pending(), renderer=generatedRuntime?.presenterDiagnostics,
   cloudBlocked=['loading','blocked'].includes(app.dataset.cloudActorState);
  const frame=Math.round(time*frameRate);
  const displayed=actor&&active(actor,time)&&!muted.has(actor.track)&&!actor.nla?.disabled&&
   (actor.track===7?screen.dataset.actorClip===actor.id:screen.dataset.sceneClip===actor.id);
  const caps=displayed&&!cloudBlocked?renderer?.face:null;
  const available=actor?actor.start+actor.duration-frame/frameRate:0;
  let supports=null;
  if(caps){
   if(quickFaceCache?.caps!==caps||quickFaceCache.ir!==actor.ir)
    quickFaceCache={caps,ir:actor.ir,supports:capabilitiesForFace(caps,actor)};
   supports=quickFaceCache.supports;
  }
  const rangeOK=actor&&frame/frameRate>=actor.start-1e-7&&available>=1/60-1e-7;
  // draw() exposes early diagnostic actor IDs. Placement requires proof that
  // this exact actor, authored IR and timeline sample have actually painted.
  const placementReady=canNudgePaintedPresenter(committedCharacter,actor,currentPreviewStamp(),screen.dataset.paintedTime);
  const canApply=!!(actor&&caps&&rangeOK&&!busy&&!locked.has(actor.track));
  const reason=!actor?'请在时间轴选中人物，或添加站立片段。':busy?'请暂停并结束导出、录制或草稿审阅。':
    cloudBlocked?'原版人物资产正在核验或无法加载。':!displayed?'请把播放头移到选中的人物片段内。':
    !caps?'等待当前人物画面完成，不能用未核实的形变。':locked.has(actor.track)?'人物轨已锁定。':
    !rangeOK?'片段末尾没有足够空间，请移动播放头。':'选预设和强度后，可从当前播放头写入表情。';
  const presenter=actor?.ir.presenter;
  const yaw=presenter?.take?sampleTake(presenter.take,localTime(actor,time)).yaw:presenter?.yaw;
  const reviewedActor=['cloud-reviewed','local-reviewed'].includes(app.dataset.actorSource);
  const motionReason=!reviewedActor?'请先核验并选择 Alan V11.3 原版。':
   busy||openingDefaultActor||cloudBlocked||cloudActorWrites.busy()?'请等待原版人物就绪，并结束编辑预览或导出。':
   locked.has(7)||muted.has(7)?'请先解锁并启用人物轨。':'';
  return {height:presenter?.height??null,yaw:yaw??null,id:actor?.id??null,name:actor?.name??'',frame,supports,canApply,reason,
   position:actor?.ir.presenter.position??null, canMove:!!(displayed&&caps&&placementReady&&!busy&&!locked.has(actor.track)),
   age:actor?.ir?.presenter?.face?.clips?.length??0,
   model:caps?(caps.reconstructedV113?'Alan V11.3':'当前人物')+' · '+caps.arkitCount+'/52 形变':'',
   canCreate:!busy&&!cloudBlocked&&!locked.has(7)&&!muted.has(7),
   motion:{stamp:productionKey()+':'+presenterAssetRevision(),enabled:!motionReason,reason:motionReason}};
 }
 function readProCharacterCap(state=readProCharacter()){
  const c=selectedClip(),actor=c?.id===state.id&&c?.ir?.presenter?c:null;
  const available=generatedRuntime?.presenterDiagnostics?.wardrobeParts;
  return {...readOneNativeCap({
   id:actor?.id??null,frame:state.frame,revision:productionKey(),modelRevision:presenterAssetRevision(),
   source:actor?.ir,painted:state.canMove,
   reviewed:['cloud-reviewed','local-reviewed'].includes(app.dataset.actorSource),
   capAvailable:Array.isArray(available)&&available.includes('cap'),
   modelBusy:openingDefaultActor||cloudActorWrites.busy()||app.dataset.cloudActorState==='loading'
  }),scope:JSON.stringify([projectSequence,actor?.id??null])};
 }
 function readProCharacterFootwear(state=readProCharacter()){
  const c=selectedClip(),actor=c?.id===state.id&&c?.ir?.presenter?c:null;
  return readOneNativeFootwear({
   id:actor?.id??null,source:actor?.ir,project:projectSequence,revision:productionKey(),
   frame:state.frame,modelRevision:presenterAssetRevision(),painted:state.canMove,locked:!!actor&&locked.has(actor.track),
   reviewed:['cloud-reviewed','local-reviewed'].includes(app.dataset.actorSource),
   parts:generatedRuntime?.presenterDiagnostics?.wardrobeParts,
   modelBusy:openingDefaultActor||cloudActorWrites.busy()||app.dataset.cloudActorState==='loading'
  });
 }
 // Reuse the selected timeline scene, object selection and SceneIR history.
 let threeRevision=0, threeClip, threeIR, threeChoices=[], threeObjectById=new Map();
 const threeState=()=>{
  const c=selectedClip(),ir=c?.scene==='generated'&&c.track!==7?c.ir:null;
  if(threeClip!==c||threeIR!==ir){
   threeClip=c;threeIR=ir;threeRevision++;
   const objects=ir?.objects??[];
   threeObjectById=new Map(objects.map(o=>[o.id,o]));
   if(objects.length!==threeChoices.length||objects.some((o,i)=>o.id!==threeChoices[i].id||o.name!==threeChoices[i].name))
    threeChoices=objects.map(({id,name})=>({id,name}));
  }
  const current=threeObjectById.get(objectId);
  return {id:c?.id,revision:threeRevision,selected:current?.id,transform:current,
   objects:threeChoices,
   blocked:productionBlocked()||!!production.pending()||!!(c&&locked.has(c.track))};
 };
 const oneUI=oneWorkspace=installOneWorkspace({
  installCreationModes,installOneGuide,installOneModules,inspectModule,selectClip:selectProductionClip,
  proThree:{
   read:threeState,
   choose(id,object){
    const state=threeState();
    if(state.blocked||id!==state.id||!state.objects.some(o=>o.id===object))throw Error('当前对象不可编辑，请重新选择片段。');
    objectId=object;contextInspector.request('object');refresh();
   },
   write(expected,key,values){
    const state=threeState(),c=selectedClip();
    if(state.blocked||!state.transform||state.id!==expected.id||state.revision!==expected.revision||state.selected!==expected.selected)
     throw Error('当前对象已变化，请重新选择。');
    const vector=sceneTransformVector(key,values),old=state.transform[key];
    if(vector.every((v,i)=>Math.abs(v-old[i])<1e-12))return false;
    const raw=structuredClone(c.ir);
    raw.objects.find(o=>o.id===state.selected)[key]=vector;
    updateIR(c,raw,{preserveName:true});return true;
   }
  },
  openDedicated:alpha3?id=>alpha2Shell?.openModule(id):null,
  importAudio:importProductionAudio,
  hasAudio:track=>clips.some(c=>c.kind==='audio'&&c.track===track),
  proEditing:{
   read(){
    const c=selectedClip(),busy=productionBlocked()||!!production.pending();
    const allowed=!!c&&!busy&&!locked.has(c.track);
    return {clip:c?{id:c.id,name:c.name,start:c.start,duration:c.duration,track:c.track,
     caption:c.kind==='text'&&c.track===4?c.text:null}:null,
     import:!busy,subtitle:!busy&&!locked.has(4),
     split:allowed&&canSplit(c,cutPoint(time,frameRate)),duplicate:allowed,caption:allowed&&c.kind==='text'&&c.track===4};
   },
   trim:{
    read(){
     const c=selectedClip();
     if(!c)return null;
     const at=cutPoint(time,frameRate);
     const reason=productionBlocked()||production.pending()?'请先暂停播放或结束当前操作。':
      locked.has(c.track)?'请先解锁当前轨道。':'';
     const rejected=edge=>{
      if(reason)return reason;
      try{planPrecisionTrim({clip:c,playhead:at,fps:frameRate,edge,notes:annotations});return '';}
      catch(e){return e.message;}
     };
     const inReason=rejected('in'),outReason=rejected('out');
     return {revision:projectSequence+':'+editEpoch,id:c.id,start:c.start,duration:c.duration,offset:c.offset,at,fps:frameRate,canIn:!inReason,canOut:!outReason,
      reason:reason||(inReason===outReason?inReason:''),inReason,outReason};
    },
    apply({edge,revision,id,start,duration,offset,at,fps}){
     const c=selectedClip();
     if(revision!==projectSequence+':'+editEpoch||!c||c.id!==id||c.start!==start||c.duration!==duration||c.offset!==offset||
      frameRate!==fps||cutPoint(time,fps)!==at)throw Error('片段或播放头已变化，请重新定位。');
     if(productionBlocked()||production.pending()||locked.has(c.track))throw Error('请先暂停播放并解锁当前轨道。');
     const timing=planPrecisionTrim({clip:c,playhead:at,fps,edge,notes:annotations});
     change(()=>{
      Object.assign(c,timing);
      if(!active(c,time))time=clipPoint(c,edge==='in'?c.start:c.start+c.duration,fps);
     });
    }
   },
   duplicateShot(id){
    const c=selectedClip();
    if(!c||c.id!==id||c.kind!=='text'||c.track!==4||productionBlocked()||production.pending())
     throw Error('请暂停并重新选择字幕镜头。');
    const proposal=production.plan({revision:production.describe().revision,op:'board',action:'duplicate',id});
    try{production.accept(proposal.id);}
    catch(e){if(production.pending()?.id===proposal.id)production.reject(proposal.id);throw e;}
    return proposal.summary;
   },
   write({id,expected,text}){
    const c=selectedClip();
    if(productionBlocked()||production.pending()||!c||c.id!==id||c.kind!=='text'||c.track!==4||locked.has(4))
     throw Error('请暂停并选中未锁定的字幕片段。');
    if(c.text!==expected)throw Error('字幕已在其他面板改变，请重新输入。');
    if(typeof text!=='string'||!text.trim()||text.length>180)throw Error('输入 1–180 字的字幕。');
    if(text===expected)return;
    change(()=>writeCaption(c,text,clips));say('已更新字幕 · 可撤销');
   }
  },
  proMotion:{
   read(){
    const c=selectedClip(),rev=productionKey();
    if(!c?.ir?.motion||c.scene!=='generated'||c.kind!=='scene')
     return {clipId:null,name:'',revision:rev,layers:[],canWrite:false,reason:'在时间轴选中原生动效片段，或从下方打开素材。'};
    const layers=c.ir.motion.layers.filter(isMotionTextLayer);
    const layer=pickNativeMotionLayer(c),reason=motionTitleBlock(c,c.ir);
    let fade=null;
    if(['text','subtitle'].includes(layer?.kind)){
     const target=motionFadeTarget(c);
     fade={at:target.playhead,reason:reason||canPlanMotionLayerFade(c.ir,layer.id,target)};
    }
    return {clipId:c.id,name:c.name,revision:rev,layers,fade,
     layerId:isMotionTextLayer(layer)?layer.id:null,canWrite:!reason,
     reason:reason||(!layers.length?'该片段没有文字图层。可在原生动效图层工具中添加。':
      '编辑只作用于当前图层；点击应用后写入工程。')};
   },
   selectLayer({clipId,revision,layerId}){
    const c=selectedClip();
    if(c?.id!==clipId||revision!==productionKey()||!c?.ir?.motion?.layers.some(l=>l.id===layerId&&isMotionTextLayer(l)))
     throw Error('片段或图层已变化，请重新选择。');
    const reason=motionTitleBlock(c,c.ir);if(reason)throw Error(reason);
    selectNativeMotionLayer(c,layerId);
    renderSceneObjects();renderProps();
   },
   fade({clipId,revision,layerId,at}){
    const c=selectedClip(),layer=pickNativeMotionLayer(c);
    if(c?.id!==clipId||revision!==productionKey()||layer?.id!==layerId)
     throw Error('片段或图层已变化，请重新选择。');
    const reason=motionTitleBlock(c,c.ir);if(reason)throw Error(reason);
    const target=motionFadeTarget(c);
    if(at!==target.playhead)throw Error('播放头已移动，请重新定位。');
    updateIR(c,planMotionLayerFade(c.ir,layerId,target),{preserveName:true});
   },
   write({clipId,revision,layerId,title}){
    const c=selectedClip(),layer=pickNativeMotionLayer(c);
    if(c?.id!==clipId||revision!==productionKey()||layer?.id!==layerId||!isMotionTextLayer(layer))
     throw Error('片段或图层已变化，请重新选择。');
    return writeMotionTitle(c,c.ir,layerId,title);
   }
  },
  proCharacter:{
   read:readProCharacter,
   footwear:{
    read:readProCharacterFootwear,
    write({part,style,stamp}){
     const current=readProCharacterFootwear(),c=selectedClip();
     if(!c||c.id!==current.id)throw Error('选中的人物片段已变化。');
     const next=planOneNativeFootwear({source:c.ir,current,part,style,stamp});
     if(!next)return false;
     updateIR(c,next,{preserveName:true});return true;
    }
   },
   cap:{
    read:readProCharacterCap,
    write({stamp,style}){
     const current=readProCharacterCap(),c=selectedClip();
     if(!c||c.id!==current.id)throw Error('选中的人物片段已变化。');
     const next=planOneNativeCap({source:c.ir,current,stamp,style});
     if(!next)return false;
     updateIR(c,next,{preserveName:true});return true;
    }
   },
   tiers:cloudReview&&{
    availability:cloudReview.availability,current:cloudReview.current,blocked:cloudReview.blocked,
    canSwitch:()=>!cloudActorWrites.busy()&&!openingDefaultActor&&app.dataset.cloudActorState!=='loading'&&
     !productionBlocked()&&!production.pending(),
    load:(tier,{signal,isOpen,onProgress})=>cloudReview.load(tier,{signal,isOpen:()=>isOpen()&&!openingDefaultActor&&
     app.dataset.cloudActorState!=='loading'&&!productionBlocked()&&!production.pending(),onProgress})
   },
   move({id:target,axis,step}){
    const x=readProCharacter(),c=selectedClip();
    if(!x.canMove||x.id!==target||![0,1,2].includes(axis)||![-.1,.1].includes(step))
     throw Error('请在播放头选中可编辑的人物片段。');
    updateIR(c,nudgePresenterPlacement(c.ir,axis,step),{preserveName:true});
    say('人物站位已更新 · 可撤销');
   },
   reframe({id:target,kind,direction}){
    const x=readProCharacter(),c=selectedClip();
    if(!x.canMove||x.id!==target)throw Error('请在播放头选中可编辑的人物片段。');
    updateIR(c,adjustPresenterFraming(c.ir,kind,direction),{preserveName:true});
    say('人物构图已更新 · 可撤销');
   },
   insertMotion({stamp,action,speed,seconds}){
    const current=readProCharacter().motion;
    if(!current.enabled||stamp!==current.stamp)throw Error('工程、原版人物或轨道状态已变化；未插入动作。');
    const plan=nativeMotionAppendPlan({action,speed,seconds},duration(),frameRate);
    const ir=motionAssetIR(plan.action,plan.seconds,plan.speed,1);
    addScene('generated',plan.at,{track:7,name:ir.title,ir,duration:ir.duration});
    objectId='@presenter';seek(plan.at);
    say('已将 '+ir.title+' 插入片尾 · 可撤销');
    return {label:ir.title,speed:plan.speed};
   },
   create(){
    if(!readProCharacter().canCreate)throw Error('请先结束当前操作，并解锁、启用人物轨。');
    const ir=motionAssetIR('idle',4,1,1);
    const at=clips.length?Math.ceil(duration()*frameRate-1e-8)/frameRate:0;
    if(at+ir.duration>3600)throw Error('超过工程时长上限。');
    addScene('generated',at,{track:7,name:ir.title,ir,duration:ir.duration});
    objectId='@presenter';seek(at);
    say('人物站立片段已加到片尾，可撤销。');
   },
   apply({id:target,frame,settings}){
    const x=readProCharacter(),commands=faceProStudio?.commands;
    if(!commands||x.id!==target||x.frame!==frame||!x.canApply)throw Error('人物或播放头已变化，请重新选择。');
    const now=commands.describe();
    if(now.clipId!==target||now.frame!==frame||!now.supports[settings.preset]?.enabled)
     throw Error('当前人物不支持所选表情，或选中片段已变化。');
    const proposal=commands.plan({revision:now.revision,op:'insert',clipId:target,settings});
    const result=commands.apply(proposal.token);
    say('已在人物片段写入原生表情，可撤销。');return result;
   }
  },
  proAudio:{
   read(track){
    const c=selectedClip();
    if(c?.kind!=='audio'||c.track!==track)return null;
    return {id:c.id,name:c.name,gain:c.gain??1,editable:!locked.has(track)&&!productionBlocked()&&!production.pending()};
   },
   nudge(track,id,delta){
    const c=selectedClip();
    if(![5,6].includes(track)||![-.05,.05].includes(delta)||c?.id!==id||c.kind!=='audio'||c.track!==track||
     locked.has(track)||productionBlocked()||production.pending())throw Error('片段已变化、音轨锁定或工程忙碌。');
    const gain=clamp(Math.round(((c.gain??1)+delta)*100)/100,0,1);
    if(gain===(c.gain??1))return;
    change(()=>{c.gain=gain});
   }
  },
  renderThumbnail:async (clipId,targetTime)=>{
   const c=clips.find(x=>x.id===clipId&&x.track===1&&x.kind==='scene');
   if(!c||productionBlocked()||characterRendererLease)return null;
   const start=performance.now();
   while(drawBusy&&performance.now()-start<2500)await new Promise(r=>setTimeout(r,25));
   if(drawBusy||productionBlocked()||characterRendererLease||!clips.includes(c))return null;
   const at=Number.isFinite(targetTime)&&active(c,targetTime)?targetTime:c.start+Math.min(c.duration*.35,.7);
   if(clips.some(x=>x.kind==='video'&&active(x,at)&&!muted.has(x.track)))return null;
   const firstProject=projectSequence,firstRevision=editEpoch,firstModel=presenterAssetRevision();
   requireBorrowedActor(at,clips);
   const portrait=ratio==='9:16',out=node('canvas'),hi=node('canvas');
   hi.width=portrait?360:640;hi.height=portrait?640:360;
   out.width=portrait?135:240;out.height=portrait?240:135;
   drawBusy=true;
   try{
    await draw(hi,hi.getContext('2d'),at,true);
    if(firstProject!==projectSequence||firstRevision!==editEpoch||firstModel!==presenterAssetRevision())return null;
    requireBorrowedActor(at,clips);
    out.getContext('2d').drawImage(hi,0,0,out.width,out.height);
    return out;
   }
   finally{releasePreviewBorrow()}
  },
  app,production,authorizeExport:revision=>{oneExportConsent=revision},
  read:()=>({count:clips.length,ratio,fps:frameRate,playing,exporting,blocked:productionBlocked(),
   sample:app.dataset.sampleState==='ready',selection:selectedClip()?.name??''}),
  pause(){if(playing)$('play').click()},
  playFromStart(){
   if(productionBlocked()&&!playing)return;
   if(playing)$('play').click();
   seek(0);$('play').click();
  },
  emptyProject(){
   if(productionBlocked())return false;
   if(clips.length&&!confirm('创建空白工程将清空当前时间轴，可使用撤销恢复。继续吗？'))return false;
   change(()=>{clips=[];selected=null;objectId='';time=0;annotations=[]});
   return true;
  }
 });
 $('new').onclick=oneUI.openStarter;
 productionPaint=()=>{oneUI.refresh();alpha2Shell?.refresh()};
 installOneMobile({app});
 initialProjectReady.then(()=>{
  if(app.inert||app.dataset.sampleState==='failed')return;
  alpha2Shell=installAlpha2Shell({app,ui:oneUI,openBuildVersion,initialHome:alpha2HomeEntry,getProject:()=>currentSummaryId,
   openProjectFile(){openAsNew=true;$('jsonFile').click()},
   example:packagedEditor.enabled,privateActor:packagedEditor.enabled,
   alpha3:alpha3?{
    pause(){if(playing)$('play').click()},
    isBusy:()=>!!(app.inert||exporting||generationBusy||takeSession||viewGesture),
    notice:say,
    openCharacter:options=>openAlpha3Character(options),
    mountMotion:root=>mountAlpha3Motion({
     root,read:()=>({clips,selected,time,fps:frameRate,ratio,locked,muted,revision:productionKey(),blocked:productionBlocked()||!!production.pending()}),
     compare:renderEditComparison,
     commit({targetId,ir,at,revision}){
      if(productionBlocked()||production.pending()||revision!==productionKey())throw Error('工程已变化，请重新试调。');
      const scene=validateScene(ir);
      if(!scene.motion)throw Error('请先选择可编辑的原生动效。');
      if(targetId){
       const c=clips.find(x=>x.id===targetId);
       if(!c?.ir?.motion||muted.has(c.track)||c.nla?.disabled)throw Error('片段不可修改。');
       updateIR(c,scene);return c.id;
      }
      if(locked.has(2)||muted.has(2))throw Error('请先启用并解锁动效轨。');
      const start=Number(at);
      if(!Number.isFinite(start)||start<0||start+scene.duration>3600)throw Error('动效超出工程时长上限。');
      if(clips.some(c=>c.track===2&&start<c.start+c.duration-1e-7&&start+scene.duration>c.start+1e-7))throw Error('此时间已被动效占用，请重新选择放置位置。');
      const cid=id();
      change(()=>clips.push({id:cid,kind:'scene',scene:'generated',track:2,name:scene.title,start,duration:scene.duration,offset:0,ir:scene}));
      return cid;
     }
    }),
    makeCatalog:navigate=>installAlpha3Catalog({app,ui:oneUI,navigate,production,selectClip:selectProductionClip,inspectModule,
     importAudio:importProductionAudio,sentenceDirector:{capture:captureSentenceDirector,edit:applySentenceText,keep:confirmKeepSentence,prepare:prepareSentenceDirector,apply:applySentenceDirector},capturePerformance:capturePerformanceDraft,commitPerformance:commitPerformanceDraft,openProjectFile(){openAsNew=true;$('jsonFile').click()},pause(){if(playing)$('play').click()},readTime:()=>time,getSelectedId:()=>selected,
     readTracks:()=>clips.map(c=>({id:c.id,name:c.name,kind:c.kind,track:c.track,start:c.start,duration:c.duration,gain:c.gain,
      asset:c.asset,text:c.kind==='text'?c.text:undefined,scene:c.scene,locked:locked.has(c.track),muted:muted.has(c.track)}))})
   }:null,
   read:()=>({count:clips.length,duration:duration(),title:projectTitle(clips),busy:!!(app.inert||exporting||generationBusy||takeSession||viewGesture)}),
   pause(){if(playing)$('play').click()},persist});
  if(alpha3&&claudeEditorEnabled())installClaudeMainEditor({app,readZoom:()=>zoom,setZoom:setTimelineZoom});
  if(entryQuery.get('flow')==='guide'&&!alpha2HomeEntry)alpha2Shell.activateGuide();
 });
}
else if(!localRender){
 const productionUI=installProductionWorkspace({
  api:production,screen,
  read:()=>({time,playing,exporting,busy:productionBlocked(),project:productionKey(),undo:history.length,redo:future.length,
   result:lastProductionExport?.key===productionKey()?lastProductionExport:null}),
  tracks:()=>clips.map(c=>({id:c.id,kind:c.kind,name:c.name,track:c.track,start:c.start,duration:c.duration,
   asset:c.asset,muted:muted.has(c.track),available:!c.asset||assetMap.has(c.asset),gain:c.gain})),
  pause(){if(playing)$('play').click()},
  seek(t){if(!exporting){playing=false;seek(t)}},
  selectClip(clipId){const c=clips.find(c=>c.id===clipId);if(c&&!exporting)select(c)},
  importAudio:importProductionAudio,
  async generate({topic,duration,ratio,fps}){
   const res=await fetch(aiOrigin+'/film',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({prompt:topic,duration,ratio,fps}),signal:AbortSignal.timeout(95000)});
   const film=await res.json();
   if(!res.ok||film.source!=='llm')throw Error(film.error||'未收到有效的模型分镜');
   return JSON.stringify(film);
  },
  setGain(track,gain){
   if(productionBlocked()||locked.has(track)||![5,6].includes(track)||!Number.isFinite(gain)||gain<0||gain>1)throw Error('请先暂停并解锁音轨');
   change(()=>{clips=clips.map(c=>c.track===track&&c.kind==='audio'?{...c,gain}:c)});
  }
 });
 productionPaint=productionUI.paint;
 if(workspaceRoute==='legacy'){
  if(!packagedEditor.enabled)initialProjectReady.then(productionUI.open);
  else if(!app.inert&&['ready','local'].includes(app.dataset.sampleState))productionUI.open();
  else new MutationObserver((_,watcher)=>{
   if(!app.inert&&['ready','local'].includes(app.dataset.sampleState)){watcher.disconnect();productionUI.open()}
  }).observe(app,{attributes:true,attributeFilter:['data-sample-state']});
 }
}

if(!localRender&&workspaceRoute==='native'&&!alpha3&&entryQuery.get('studio')==='editor'&&!entryQuery.has('layout'))
 queueMicrotask(()=>installWorkspaceLayoutV3(app));

// Local first-party bridge. No message listener, network listener or eval.
window.alanEditor=createEditCommands({
 getProduction:()=>production,
 getMotionLibrary:()=>motionLibraryPro?.commands??null,
 getFaceStudio:()=>faceProStudio?.commands??null,
 getCad:()=>window.alanSculta??null,
 getCadScene:()=>window.alanScultaScene??null,
 read:()=>({
  clips,selected,time,duration:duration(),fps:frameRate,locked,muted,epoch:editEpoch,project:projectSequence,
  notes:annotations,modelRevision:presenterAssetRevision(),
  actorId:screen.dataset.actorClip||screen.dataset.sceneClip||null,
  faceCapabilities:generatedRuntime?.presenterDiagnostics?.face,
  blocked:app.inert||playing||exporting||generationBusy||!!takeSession||!!viewGesture
 }),
 seekFrame:frame=>{if(exporting||takeSession)throw Error('请先停止录制或导出');playing=false;seek(frame/frameRate)},
 commit:(next,note)=>change(()=>{
  // @lighting is an annotation target, not geometry: never give a random
  // first mesh the selection outline when accepting a shot-wide grade.
  if(note.objectId==='@lighting'){
   if(selected!==note.clipId||!objectId)objectId='@camera';
  }else objectId=note.objectId??'';
  clips=next;selected=note.clipId;time=note.frame/note.fps;
 }),
 undo:()=>{if(!history.length)throw Error('没有可撤销的记录');future.push(snap());restore(history.pop())},
 renderComparison:typeof renderEditComparison==='function'?renderEditComparison:undefined
});
