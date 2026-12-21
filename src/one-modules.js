import './one-modules.css';
import {EDITOR_MODULES} from './editor-contract.mjs';
import {installRuntimePanel} from './one-runtime-panel.js';
import {mountOneScienceTools} from './one-pro-science-tools.mjs';
import {mountOneCharacterTools} from './one-pro-character-tools.mjs';
import {mountOneEditingMenuTools} from './one-pro-editing-tools.mjs';
import {mountOneMotionTools} from './one-pro-motion-tools.mjs';
import {mountOneThreeTools} from './one-pro-three-tools.mjs';
import {createOneAudioTools,mountOneVoiceTools,mountOneMusicTools} from './one-pro-audio-tools.mjs';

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
// Register a professional module's own tools against the existing stable
// native module ID. Unmigrated modules keep their current switch cases.
const moduleToolMounts=new Map([
 ['character',mountOneCharacterTools],['electronics',mountOneScienceTools],['editing',mountOneEditingMenuTools],
 ['motion',mountOneMotionTools],
 ['three',mountOneThreeTools],
 ['voice',mountOneVoiceTools],
 ['music',mountOneMusicTools],
]);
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
export function installOneModules({showLeft,dismiss,focusInDrawer,read,production,inspect,showStarter,openGuide,showMotion,openExport,playFromStart,characterTools,motionTools,threeTools,proAudio,writingTools,mountedTools}){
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
 let active='character';
 new MutationObserver(()=>{if(panel.hidden)mountedTools.release('module-panel');}).observe(panel,{attributes:true,attributeFilter:['hidden']});
 for(const [label,rows] of groups){
  const group=el('div',null);group.className='one-module-group';
  group.append(el('small',null,label));
  for(const row of rows){
   const [id,name]=row;
   if(!moduleIds.has(id))throw Error('未知制作模块');
   const b=button(null,name,()=>{active=id;paint();focusInDrawer(heading,detail)});
   b.dataset.studioModule=id;b.setAttribute('aria-controls',detail.id);
   choices.set(id,{row,b,mount:moduleToolMounts.get(id)});group.append(b);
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
 const audioTools=createOneAudioTools({el,button,proAudio,run});
 function paint(){
  const {row,mount}=choices.get(active);
  for(const [id,{b}] of choices)b.setAttribute('aria-pressed',String(id===active));
  heading.textContent=row[1];description.textContent=row[2];notice.textContent='';
  mountedTools.release('module-panel');
  tools.replaceChildren();
  if(mountedTools.mount(mount,{add,pop,showLeft,focusInDrawer,by,tools,characterTools,
   motionTools,threeTools,inspect,showMotion,
   leave,timeline,read,call,openGuide,track,audioTools,getScience:()=>window.alanSculta},'module-panel'))return;
  switch(active){
   case 'writing':
    if(writingTools){tools.append(writingTools.panel);writingTools.refresh();}
    add('writing-guide','分镜与字幕',()=>openGuide(2));add('writing-start','创建分镜',showStarter);
    add('writing-label','添加中文标注',()=>pop('addText'),true);break;
   case 'scene':
    add('scene-guide','选取或编辑场景',()=>openGuide(3));
    add('scene-library','场景库',()=>pop('openMotionLibrary'));break;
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
 return {panel,launcher,openModule,openRuntime};
}
