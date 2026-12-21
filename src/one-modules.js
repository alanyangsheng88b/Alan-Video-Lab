import './one-modules.css';
import {EDITOR_MODULES} from './editor-contract.mjs';
import {installRuntimePanel} from './one-runtime-panel.js';

// Navigation-only registry. All mutations, native dialogs and transport stay
// with the existing workbench. It never owns a timeline, draft or replay state.
const groups=[
 ['内容与表演',[
  ['character','Alan 3D 人物','V11.3 精度、换装、表情、姿势与动作。'],
  ['writing','文案文字','编辑脚本分镜、字幕和标注。公式从科学动效模板开始。'],
  ['motion','动效编辑','把可编辑的动态字体、MG 或 HUD 加到时间轴。']
 ]],
 ['画面与科学',[
  ['scene','场景编辑','为镜头选择场景，编辑摄影机、布景和灯光。'],
  ['electronics','电子仿真','进入现有科学 CAD 或电子科普示意。工程 SPICE 求解尚未接入。'],
  ['three','Three.js 编辑','修改场景对象、材质、三维动画与 SceneIR。暂不执行任意 JavaScript。']
 ]],
 ['声音与剪辑',[
  ['voice','人声工作室','导入录音、匹配已安装的标准配音，调整字幕和口型。任意文本 TTS 与自动降噪尚未接通。'],
  ['music','音乐工作室','导入配乐，在属性中调节音量。节拍编辑和 AirHarp 尚未接通。'],
  ['editing','视频剪辑','编辑现有时间轴：逐帧、裁剪、分割、锁轨及画面批注。']
 ]],
 ['管理与交付',[
  ['assets','素材管理','打开现有素材库，管理导入的媒体、角色、动作和可编辑模板。'],
  ['render','渲染导出','在当前浏览器预览或导出。远程渲染队列尚未接通。'],
  ['project','工程管理','保存、重开或备份当前工程。JSON 工程不打包外部媒体。']
 ]]
];
const by=id=>document.getElementById(id);
function el(tag,id,label){
 const n=document.createElement(tag);if(id)n.id=id;if(label)n.textContent=label;return n;
}
function button(id,label,action){
 const n=el('button',id,label);n.type='button';n.onclick=action;return n;
}
const moduleIcon=()=>{
 const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
 s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');
 s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.6');
 const p=document.createElementNS(s.namespaceURI,'path');
 p.setAttribute('d','M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7zM3.5 13.5h7v7h-7zM13.5 13.5h7v7h-7z');s.append(p);
 return s;
};
export function installOneModules({showLeft,dismiss,focusInDrawer,read,production,inspect,showStarter,openGuide,showMotion,openExport,playFromStart,characterTools,motionTools,threeTools,proAudio,writingTools}){
 const openRuntime=installRuntimePanel({openExport});
 const panel=el('section','oneModulesPanel');panel.hidden=true;panel.className='one-panel';
 const title=el('h3','oneModulesTitle','专业模块');title.tabIndex=-1;
 panel.setAttribute('aria-labelledby',title.id);
 const launcher=button('oneModules',null,()=>{
  if(!panel.hidden){dismiss(launcher);return}
  openModule();
 });
 launcher.append(moduleIcon(),el('span',null,'专业模块'));
 launcher.setAttribute('aria-label','专业模块');launcher.setAttribute('aria-controls',panel.id);
 launcher.setAttribute('aria-expanded','false');
 const nav=el('div','oneModulesNav'),detail=el('section','oneModuleDetail');
 const heading=el('strong','oneModuleHeading'),description=el('p','oneModuleDescription');heading.tabIndex=-1;
 const tools=el('div','oneModuleActions'),notice=el('small','oneModuleStatus');notice.setAttribute('role','status');
 detail.setAttribute('aria-labelledby',heading.id);
 detail.append(heading,description,tools,notice,button('oneModuleBack','返回模块列表',()=>{openModule();focusInDrawer(choices.get(active).b)}));
 panel.append(title,el('small',null,'切换工具不会改动工程。始终使用当前画面和时间轴。'),nav,detail);
 const choices=new Map();
 const moduleIds=new Set(EDITOR_MODULES.map(module=>module.id));
 let active='character',restoreScienceControls=()=>{};
 function releaseScienceControls(){
  restoreScienceControls();restoreScienceControls=()=>{};
 }
 new MutationObserver(()=>{if(panel.hidden)releaseScienceControls();}).observe(panel,{attributes:true,attributeFilter:['hidden']});
 for(const [label,rows] of groups){
  const group=el('div',null);group.className='one-module-group';
  group.append(el('small',null,label));
  for(const row of rows){
   const [id,name]=row;
   if(!moduleIds.has(id))throw Error('未知制作模块');
   const b=button(null,name,()=>{active=id;paint();focusInDrawer(heading,detail)});
   b.dataset.studioModule=id;b.setAttribute('aria-controls',detail.id);
   choices.set(id,{row,b});group.append(b);
  }
  nav.append(group);
 }
 function guard(){
  const r=read();
  if(r.blocked)throw Error('请先暂停播放或结束当前操作。');
  if(production.pending())throw Error('请先确认或放弃待审草稿。');
 }
 function run(mutates,action){
  try{if(mutates)guard();action()}catch(e){notice.textContent=e.message}
 }
 function control(id){
  const b=by(id);
  if(!b||b.disabled)throw Error('当前工程中此操作不可用。');
  return b;
 }
 function call(id){control(id).click()}
 function leave(action){dismiss(launcher);action()}
 const pop=id=>{const b=control(id);leave(()=>b.click())};
 function timeline(){
  const toggle=by('timelineToggle');if(toggle.getAttribute('aria-expanded')==='false')toggle.click();
  const ruler=by('ruler');ruler.tabIndex=-1;
  ruler.scrollIntoView({block:'nearest'});ruler.focus({preventScroll:true});
 }
 function track(trackNo){
  if(!inspect({track:trackNo,kind:'audio'}))throw Error('请先导入'+(trackNo===5?'旁白':'配乐')+'。');
 }
 function add(id,label,action,mutates=false){
  const b=button(null,label,()=>run(mutates,action));b.dataset.studioAction=id;tools.append(b);return b;
 }
 const audioControls=el('section','oneModuleAudio');
 const audioLabel=el('output','oneModuleAudioLevel');
 audioLabel.setAttribute('aria-live','off');
 let audioTarget=null,audioTrack=null;
 const nudge=delta=>run(true,()=>{
  if(!audioTarget)return;
  proAudio.nudge(audioTrack,audioTarget.id,delta);
  refreshAudio();
 });
 const down=button('oneModuleAudioDown','音量 −5%',()=>nudge(-.05));
 const up=button('oneModuleAudioUp','音量 +5%',()=>nudge(.05));
 const audioSteps=el('div','oneModuleAudioSteps');audioSteps.append(down,up);
 audioControls.append(el('h4',null,'所选片段音量'),audioLabel,audioSteps);
 function refreshAudio(){
  if(!audioControls.isConnected)return;
  audioTarget=proAudio.read(audioTrack);
  const value=audioTarget?audioTarget.name+' · '+Math.round(audioTarget.gain*100)+'%':'请在时间轴选择'+(audioTrack===5?'旁白':'配乐')+'片段。';
  if(audioLabel.textContent!==value)audioLabel.textContent=value;
  const decDisabled=!audioTarget?.editable||audioTarget.gain<=0;
  const incDisabled=!audioTarget?.editable||audioTarget.gain>=1;
  if(down.disabled!==decDisabled)down.disabled=decDisabled;
  if(up.disabled!==incDisabled)up.disabled=incDisabled;
 }
 function mountAudio(track){
  if(!proAudio)return;
  audioTrack=track;tools.append(audioControls);refreshAudio();
 }
 function paint(){
  const {row}=choices.get(active);
  for(const [id,{b}] of choices)b.setAttribute('aria-pressed',String(id===active));
  heading.textContent=row[1];description.textContent=row[2];notice.textContent='';
  releaseScienceControls();
  tools.replaceChildren();
  switch(active){
   case 'character':
    if(characterTools){tools.append(characterTools.panel);characterTools.refresh();}
    add('character-studio','人物、换装与精度',()=>pop('openCharacterStudio'));
    add('character-face','表情与口型',()=>pop('openFacePro'));
    add('character-motion','场景与动作库',()=>pop('openMotionLibrary'));break;
   case 'writing':
    if(writingTools){tools.append(writingTools.panel);writingTools.refresh();}
    add('writing-guide','分镜与字幕',()=>openGuide(2));add('writing-start','创建分镜',showStarter);
    add('writing-label','添加中文标注',()=>pop('addText'),true);break;
   case 'motion':
    add('motion-shelf','原生动效素材',showMotion);
    if(motionTools){tools.append(motionTools.panel);motionTools.refresh()}
    add('motion-edit','编辑当前动效',()=>{
     if(!inspect({hasMotion:true}))throw Error('请先加入一个可编辑动效。');
    });break;
   case 'scene':
    add('scene-guide','选取或编辑场景',()=>openGuide(3));
    add('scene-library','场景库',()=>pop('openMotionLibrary'));break;
   case 'electronics': {
    const explode=add('electronics-esp32-explode','爆炸预览 ESP32',()=>{
     const native=window.alanSculta;
     if(!native?.previewEsp32Explosion)throw Error('原科学 CAD 正在加载，请稍后重试。');
     return native.previewEsp32Explosion();
    });
    explode.setAttribute('aria-haspopup','dialog');
    explode.setAttribute('aria-controls','scultaDialog');
    explode.title='用原科学 CAD 的三维视口拆解 ESP32-S3-DevKitC-1 v1.1；不会加入时间轴。';
    add('electronics-cad','科学 CAD',()=>pop('scultaLaunch'));
    add('electronics-shelf','电子科普示例',()=>{showLeft(null);focusInDrawer(by('search'))});
    // Dock the existing model form while Electronics owns the left drawer.
    // Keep one native input state, handler and timeline, including on dismissal.
    const modelForm=by('scienceModelControls');
    if(modelForm?.parentNode){
     const anchor=document.createComment('science-model-controls-return');
     modelForm.before(anchor);tools.append(modelForm);
     restoreScienceControls=()=>anchor.replaceWith(modelForm);
    }
    break;
   }
   case 'three':
    add('three-inspector','对象与材质',()=>{
     if(!inspect({kind:'scene',generated:true,useObject:true}))throw Error('请先在时间轴添加一个三维场景。');
    });
    if(threeTools){tools.append(threeTools.panel);threeTools.refresh()}
    add('three-library','导入素材',()=>{showLeft(null);focusInDrawer(by('import'))});break;
   case 'voice':
    add('voice-guide','导入或匹配配音',()=>openGuide(5));add('voice-gain','定位旁白片段',()=>track(5));mountAudio(5);break;
   case 'music':
    add('music-upload','导入配乐',()=>openGuide(5,'oneGuideMusic'));add('music-gain','定位配乐片段',()=>track(6));mountAudio(6);break;
   case 'editing':
    add('editing-timeline','返回多轨时间轴',()=>leave(timeline));
    add('editing-fit','适应全片',()=>leave(()=>{timeline();if(read().count)call('fitTimeline')}));
    add('editing-review','画面批注',()=>pop('oneMark'));break;
   case 'assets':
    add('assets-library','打开统一素材库',()=>{showLeft(null);focusInDrawer(by('import'))});
    add('assets-import','导入本地媒体',()=>call('import'));break;
   case 'render':
    add('render-config','导出设置',()=>{if(read().exporting)throw Error('正在导出，请稍候。');openExport()});
    add('render-runtime','运行方式与算力',openRuntime);
    add('render-preview','从头播放',()=>{if(!read().count)throw Error('请先加入画面。');leave(playFromStart)});break;
   case 'project':
    add('project-save','保存工程',()=>pop('save'));
    add('project-open','重开上次保存',()=>pop('open'),true);
    add('project-export','备份工程 JSON',()=>call('jsonOut'));
    add('project-import','打开工程 JSON',()=>call('jsonIn'),true);
    add('project-relink','重连工程素材',()=>call('relinkProjectMedia'),true);break;
  }
 }
 function openModule(id){
  const focused=!!id&&choices.has(id);
  if(focused)active=id;
  panel.dataset.moduleFocused=String(focused);
  title.textContent=focused?'当前工具':'专业模块';
  showLeft(panel);paint();focusInDrawer(focused?heading:title);
 }
 return {panel,launcher,openModule,openRuntime,refreshAudio};
}
