import {BROWSER_EXPORT_MAX_SECONDS} from './project-limits.mjs';
import {observeNativeExports} from './ux-native-tasks.mjs';
import {mountVoiceScript} from './voice-script-studio.js';

import {installPerformanceVideo} from './performance-video-ui.js';
import {installPerformanceDirector} from './performance-director-ui.js';
import {voiceHandoff} from './voice-engine-handoff.js';
import {EDITOR_MODULES} from './editor-contract.mjs';
import {cinematicSets} from './cinematic-sets.mjs';
import {MOTION_SCENES} from './motion-library-scenes.mjs';
import './alpha3-catalog.css';
import './voice-script-studio.css';

const groups=['内容与人物','画面与科学','声音与剪辑','管理与交付'];
const info={
 character:['人物','表情、姿势、动作和换装'],
 writing:['文案','逐句改写字幕，编排分镜'],
 motion:['动效','动态文字、波形与科技片头'],
 'motion-library':['人物与动作库','预览动作、姿势和可组合布景'],
 scene:['场景','切换布景、取景与调色'],
 electronics:['电子仿真','插入电路并调整实验参数'],
 three:['Three.js','对象树、材质与三维变换'],
 voice:['人声','导入讲解，逐句校对配音'],
 music:['音乐','配乐试听、片段音量与对齐'],
 editing:['剪辑','编排多轨时间轴与画面'],
 assets:['素材','导入本机媒体，核对引用'],
 render:['渲染导出','检查音画并生成视频文件'],
 project:['工程管理','保存工程、备份和恢复'],
 templates:['模板中心','浏览内置示例并追加到当前时间轴'],
 tasks:['任务中心','查看此页面的本机浏览器导出记录']
};
const by=id=>document.getElementById(id);
function el(tag,text,cls){
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
const seconds=n=>Number(n.toFixed(2))+' 秒';
const hint=t=>el('p',t,'ac-hint');
const subtitle=t=>el('h2',t);
const stack=(...items)=>{const n=el('div',null,'ac-stack');n.append(...items);return n};
const label=(text,input)=>{const n=el('label',null,'ac-field');n.append(el('span',text),input);return n};
function dropdown(values){
 const d=el('select');for(const [v,t] of values)d.append(new Option(t,String(v)));return d;
}

// These views borrow the one native canvas, inspectors and transport. The
// anchors are put back before switching away, including on failed activation.
// Only a transient edit buffer can live here, never a second project state.
export function installAlpha3Catalog({app,ui,production,navigate,selectClip,importAudio,readTracks,readTime,getSelectedId,pause,icon,openProjectFile,capturePerformance,commitPerformance,sentenceDirector}){
 const root=el('section');root.id='alpha3Catalog';root.hidden=true;
 root.setAttribute('aria-labelledby','a3-catalog-title');app.append(root);
 const status=el('div');status.id='a3-catalog-status';status.setAttribute('role','status');
 const restore=[];
 const nativeTasks=observeNativeExports({project:()=>new URL(location.href).searchParams.get('project')});
 let id=null,changed=()=>false,busy=false,draw=null;
 const tell=(text,error=false)=>{status.textContent=text;status.dataset.error=String(error)};
 const attempt=fn=>event=>{
  try{
   const result=fn(event);
   result?.catch?.(err=>tell(err.message,true));
  }catch(err){tell(err.message,true)}
 };
 function btn(text,fn,cls){
  const b=el('button',text,cls);b.type='button';b.onclick=attempt(fn);return b;
 }
 const route=(key,title)=>btn(title,()=>navigate(key));
 function canLeave(){
  if(busy){tell('正在处理本机音频，请稍候。');return false}
  return !changed()||confirm('还有未应用的修改，放弃后离开吗？');
 }
 function check(){
  if(busy||app.inert||app.classList.contains('exporting'))throw Error('请先结束当前操作。');
  pause();
  if(production.pending())throw Error('请先回到剪辑，确认或放弃待审草稿。');
 }
 function trigger(key){
  check();const b=by(key);
  if(!b||b.disabled)throw Error('当前操作不可用，请检查轨道锁定与工程内容。');
  b.click();
 }
 function commit(revision,packet){
  check();
  const pending=production.plan({revision,...packet});
  try{
   const result=production.accept(pending.id);
   changed=()=>false;tell(result.summary+' · 可撤销');
  }catch(err){
   if(production.pending()?.id===pending.id)production.reject(pending.id);
   throw err;
  }
 }
 function borrow(node,host){
  if(!node?.parentNode)return;
  const marker=document.createComment('a3-return');
  node.before(marker);host.append(node);restore.push(()=>marker.replaceWith(node));
 }
 function directory(){
  const grid=el('div',null,'ac-directory');
  groups.forEach((group,i)=>{
   const panel=el('section');panel.append(subtitle(group));
   for(const {id:key} of EDITOR_MODULES.slice(i*3,i*3+3)){
    const [title,desc]=info[key];
    const b=route(key,'');b.dataset.a3Workspace=key;b.setAttribute('aria-label',title);
    const symbol=icon?.(key)??app.querySelector('[data-alpha2-module="'+key+'"] svg')?.cloneNode(true)??el('span',title[0]);
    b.append(symbol,stack(el('strong',title),el('small',desc)),el('span','›'));
    panel.append(b);
   }
   grid.append(panel);
  });
  root.append(grid);
 }
 function selectRow(c){
  if(!canLeave())return;pause();selectClip(c.id,c.start);changed=()=>false;
 }
 function clips(list,empty){
  const rows=stack();
  if(!list.length)rows.append(hint(empty));
  for(const c of list){
   const b=btn('',()=>selectRow(c),'ac-clip');
   b.setAttribute('aria-pressed',String(c.id===getSelectedId()));
   b.append(el('small',seconds(c.start)+' → '+seconds(c.end??c.start+c.duration)+(c.locked?' · 已锁定':'')+(c.muted?' · 未启用':'')),
    el('span',c.text||c.name||'未命名片段'));
   rows.append(b);
  }
  return rows;
 }
 function active(list){
  const at=readTime();
  return list.find(c=>c.id===getSelectedId())??list.find(c=>c.start<=at&&at<c.end)??list[0];
 }
 function templates(){
  const layout=el('div',null,'ac-template-grid');
  const science=el('section',null,'ac-resource-panel'),motion=el('section',null,'ac-resource-panel');
  science.append(subtitle('科学场景'),hint('选中后将科学示意插到当前播放头，不覆盖已有片段。'));
  const search=by('search');
  if(search)search.setAttribute('aria-label','搜索科学动画模板');
  borrow(search,science);borrow(by('templates'),science);
  motion.append(subtitle('原生动效'),hint('同一套可编辑动效；选择画幅，添加到当前工程。'));
  const shelf=by('motionShelf');
  if(shelf){const wasOpen=shelf.open;borrow(shelf,motion);shelf.open=true;restore.push(()=>{shelf.open=wasOpen});}
  else motion.append(hint('原生动效模板在此设备尚未加载。'),route('motion','打开动效工作台'));
  const guard=event=>{
   if(!event.target.closest('button'))return;
   try{check()}catch(error){event.preventDefault();event.stopImmediatePropagation();tell(error.message,true);}
  };
  layout.addEventListener('click',guard,true);
  layout.append(science,motion);
  mirror.observe(by('notice'),{childList:true,characterData:true,subtree:true});
  root.append(hint('内置目录 · 不连接云端。这里把模板加到当前工程；不会创建新工程。'),layout);
 }
 function tasks(){
  const pane=el('section',null,'ac-resource-panel ac-task-panel');
  pane.setAttribute('aria-label','本机浏览器导出记录');
  root.append(hint('这里只显示此页面实际观测到的浏览器导出；刷新后不保留。Mac、Dot 和第三方暂无统一队列，不代表它们空闲。'),pane);
  const names={encoding:'编码中',complete:'已生成文件',failed:'导出失败',cancelled:'已取消'};
  const render=rows=>{
   const children=[subtitle('本机浏览器 · 本次会话')];
   if(!rows.length)children.push(hint('本次会话尚未提交浏览器导出。'));
   for(const row of rows){
    const card=el('article',null,'ac-task-row');
    card.append(el('strong',names[row.stage]),hint('视频导出 · 由当前浏览器执行'));
    if(row.project)card.append(hint('工程 ID：'+row.project));
    card.append(hint('开始：'+new Date(row.startedAt).toLocaleTimeString('zh-CN')));
    if(row.stage==='complete')card.append(hint(row.format.toUpperCase()+' · '+row.bytes.toLocaleString('zh-CN')+' 字节 · 已交给浏览器下载；未追踪磁盘保存状态'));
    if(row.message)card.append(hint(row.message));
    children.push(card);
   }
   children.push(route('render','前往导出检查'));
   pane.replaceChildren(...children);
  };
  render(nativeTasks.read());restore.push(nativeTasks.subscribe(render));
 }
 function setup(left,center,right){
  const target=stack(),params=stack(),detail=stack();
  const reset=()=>{changed=()=>false;refreshPanels();tell('已从当前工程重新读取。')};
  left.append(target);right.append(params);
  const preview=el('div',null,'ac-monitor');
  if(id!=='project'){
   borrow(by('screen').closest('.stage'),preview);
   borrow(by('play').closest('.transport'),preview);
   center.append(preview);
  }
  center.append(detail);
  const props=stack();right.append(props);
  const clipProps=()=>{
   borrow(by('properties'),props);
   return (show,message)=>{
    props.hidden=!show;
    if(!show)params.append(hint(message));
   };
  };
  const insert=(name,key)=>btn(name,()=>{if(canLeave()){trigger(key);changed=()=>false}});
  if(id==='writing'){
   left.prepend(subtitle('分镜与字幕'),insert('＋ 插入字幕','addSubtitle'),insert('＋ 添加标注','addText'));
   const local=el('details'),topic=el('input');topic.placeholder='例如：电容怎样充电？';topic.maxLength=500;
   local.append(el('summary','本地分镜模板'),label('讲解主题',topic),hint('在片尾追加 12 秒示例，可继续逐句改写。'),
    btn('追加分镜',()=>{
     if(!canLeave())return;
     const {ratio,fps,revision}=production.describe();
     commit(revision,{op:'film',topic:topic.value,duration:12,ratio,fps,placement:'append'});
    }));
   left.append(local);
   const show=clipProps();
   draw=(state,tracks,c)=>{
    const cue=active(state.script);
    target.replaceChildren(clips(state.script,'从上方插入一句字幕，或使用分镜模板。'));
    detail.replaceChildren();params.replaceChildren(subtitle('片段时间与配音'));
    right.dataset.caption=String(c?.track===4);
    if(cue){
     const field=el('textarea');field.value=cue.text;field.maxLength=180;field.id='a3-caption';
     changed=()=>field.value!==cue.text;
     const submit=btn('应用文案',()=>commit(state.revision,{op:'script',lines:[{id:cue.id,text:field.value}]}),'ac-main');
     submit.disabled=true;field.oninput=()=>{submit.disabled=!changed()||!field.value.trim()};
     const actions=el('div',null,'ac-inline');
     actions.append(btn('还原',reset),submit);
     if(sentenceDirector)actions.append(btn('为这句配音',()=>{
      if(changed())throw Error('请先应用或还原文案，再进入配音。');
      check();selectClip(cue.id,readTime());navigate('voice');
     }));
     detail.append(label('解说字幕 · '+seconds(cue.start)+' 至 '+seconds(cue.end),field),actions);
     if(cue.voiceStale)detail.append(hint('字幕已更改，原旁白待更新。'));
     else if(cue.voiceRetained)detail.append(hint('本句已确认沿用原旁白。'));
    }else detail.append(hint('加入字幕后，可以在此改写解说。'));
    show(c?.kind==='text','选择一条字幕或插入标注后可调整片段时间。');
   };
   return;
  }
  const openMotionLibrary=()=>trigger('openMotionLibrary');
  function libraryLaunch(text){
   const launch=btn(text,()=>{if(canLeave())openMotionLibrary()},'ac-main');
   launch.setAttribute('aria-haspopup','dialog');
   launch.setAttribute('aria-controls','motionLibraryPro');
   return launch;
  }
  if(id==='motion-library'){
   left.prepend(subtitle('动作与姿势'),hint('在原生动作库试演、组合动作，确认后一次添加到工程。'));
   detail.append(subtitle('打开场景与动作库'),hint('实时 Alan 预演、镜头和起止姿势沿用原生工作区。试演不会修改工程。'),
    libraryLaunch('打开原生动作库'));
   right.append(subtitle('添加到哪里'),hint('原生面板会显示可用时间位置。确认后添加场景和角色两轨，并保留撤销。'),
    route('character','打开人物工作台'));
   draw=(_,tracks)=>{
    target.replaceChildren(clips(tracks.filter(t=>t.track===7&&t.kind==='scene'),'当前工程没有独立角色片段。'));
   };
   return;
  }
  if(id==='scene'){
   left.prepend(subtitle('镜头'));
   left.append(insert('＋ 加入 GaN 场景','ganDemo'));
   draw=(state,tracks)=>{
    const shot=active(state.scenes);
    target.replaceChildren(clips(state.scenes,'先加入三维场景。图片、视频和电路示意不支持换景。'));
    params.replaceChildren(subtitle('场景与镜头'));detail.replaceChildren();
    const sets=el('div',null,'ac-sets ac-scene-gallery');
    sets.setAttribute('role','group');sets.setAttribute('aria-label','更换当前镜头的布景');
    const locked=tracks.some(t=>t.id===shot?.id&&t.locked);
    for(const scene of MOTION_SCENES.filter(scene=>scene.category!=='background')){
     const b=btn('',()=>{if(shot&&canLeave())commit(state.revision,{op:'scene',id:shot.id,set:scene.id})},'ac-scene-card');
     const image=el('img');image.src=scene.thumbnail;image.alt='';image.loading='lazy';
     b.append(image,el('span',scene.label));b.disabled=!shot||locked;
     b.dataset.a3Set=scene.id;b.setAttribute('aria-pressed',String(scene.id===shot?.set));sets.append(b);
    }
    detail.append(subtitle('布景图库'),hint(locked?'当前镜头已锁定，解锁后才能更换布景。':
      shot?'点图卡更换当前镜头的布景，保留其他片段，可撤销。':'先加入或选择一个可编辑三维镜头，再应用图卡。'),sets);
    params.append(subtitle('新增背景场景'),hint('深色、浅色和自定义图片可在原生动作库试演并新增到时间轴，不替换当前镜头。'),
     libraryLaunch('打开完整背景与动作库'));
    if(!shot)return;
    const solid=btn(cinematicSets.solid,()=>{if(canLeave())commit(state.revision,{op:'scene',id:shot.id,set:'solid'})});
    solid.dataset.a3Set='solid';solid.setAttribute('aria-pressed',String(shot.set==='solid'));solid.disabled=locked;
    const ranges=[];
    function slider(text,min,max,value){
     const input=el('input'),out=el('span');input.type='range';input.min=min;input.max=max;input.value=value;
     input.oninput=()=>{out.textContent=text+input.value};input.oninput();
     const wrap=el('label');wrap.append(out,input);ranges.push([input,input.value]);return wrap;
    }
    params.append(el('strong',shot.name),solid,
     slider('视角（度） ',20,80,shot.fov),slider('电影色彩（%） ',0,100,shot.grade*100),
     btn('应用镜头',()=>commit(state.revision,{op:'camera',id:shot.id,fov:Number(ranges[0][0].value),grade:Number(ranges[1][0].value)/100}),'ac-main'),btn('还原参数',reset));
    changed=()=>ranges.some(([input,start])=>input.value!==start);
   };
   return;
  }
  if(id==='electronics'){
   left.prepend(subtitle('电路与器件'),hint('点击实验，将它插到当前播放位置。'));
   borrow(by('search'),left);borrow(by('templates'),left);
   left.append(insert('打开科学 CAD','scultaLaunch'));
   // Borrow the same verified native libraries; no second project or catalogue state.
   borrow(by('scultaExampleShelf'),left);borrow(by('electronicsShelf'),left);
   const show=clipProps();
   draw=(state,tracks,c)=>{
    const list=tracks.filter(t=>t.kind==='scene'&&t.track===1&&t.scene&&(t.scene!=='generated'||t.scientific));
    target.replaceChildren(clips(list,'尚未插入电路示意或 CAD 模型。'));
    params.replaceChildren(subtitle('实验参数'),hint('理想化科学示意，非 SPICE 求解。'));
    show(list.some(t=>t.id===c?.id),'选择已有实验或添加电路后可改电压、电阻等参数。');
   };
   return;
  }
  if(id==='three'){
   left.prepend(subtitle('对象与场景'));
   left.append(insert('＋ 运动骨架','rigDemo'),insert('＋ GaN 三维器件','ganDemo'));
   const inspector=stack();right.append(inspector);
   borrow(by('sceneObjects'),inspector);
   const advanced=el('details');advanced.append(el('summary','高级 · 场景数据'));
   borrow(by('irEditor'),advanced);borrow(by('applyIR'),advanced);borrow(by('scienceReview'),advanced);
   center.append(advanced);
   draw=(state,tracks,c)=>{
    target.replaceChildren(clips(state.scenes,'先在下方添加三维对象。'));
    const enabled=state.scenes.some(t=>t.id===c?.id);
    const initial=by('irEditor').value;changed=()=>enabled&&by('irEditor').value!==initial;
    inspector.hidden=advanced.hidden=!enabled;
    params.replaceChildren(subtitle('材质与变换'));
    if(!enabled)params.append(hint('选择三维镜头，编辑对象树、位置与材质。'));
    else params.append(hint('直接调整对象属性。高级编辑只接受经过验证的 SceneIR 数据。'));
   };
   return;
  }
  if(id==='voice'&&sentenceDirector){
   const advanced=el('details',null,'vs-advanced');advanced.append(el('summary','参考视频与高级表演'));
   const native=mountVoiceScript({root:detail,controls:params,api:sentenceDirector,refresh:refreshPanels,getSelectedId,readTime,selectCue:cueId=>{check();selectClip(cueId)}});
   restore.push(native.dispose);
   center.insertBefore(detail,preview);
   preview.classList.add('vs-preview');
   right.append(advanced);
   const mini=el('section',null,'vs-timeline');mini.setAttribute('aria-label','工程轨道概览');root.append(mini);
   const reference=installPerformanceVideo();advanced.append(reference.panel);restore.push(reference.dispose);
   const whole=el('details',null,'vs-advanced'),wholeFile=el('input');wholeFile.id='a3-audio-file';wholeFile.type='file';
   whole.dataset.vsWhole='true';wholeFile.accept='audio/*,.wav,.mp3,.m4a';wholeFile.hidden=true;
   const audioClips=stack(),wholeProps=stack(),wave=el('canvas');wave.className='ac-wave';wave.width=900;wave.height=80;
   wave.setAttribute('aria-label','所选旁白实际波形');wave.hidden=true;
   const updateWave=()=>{
    const clip=by('lanes').querySelector('.lane[data-track="5"] .selected .clip-waveform');
    wave.hidden=!clip;
    if(clip){const g=wave.getContext('2d');g.clearRect(0,0,wave.width,wave.height);g.drawImage(clip,0,0,wave.width,wave.height);}
   };
   const watcher=new MutationObserver(updateWave);
   watcher.observe(by('lanes'),{subtree:true,childList:true});restore.push(()=>watcher.disconnect());
   borrow(by('properties'),wholeProps);
   const wholeImport=async file=>{
    if(!canLeave())throw Error('本句修改尚未保存，未替换整轨。');
    if(readTracks().some(t=>t.kind==='audio'&&t.track===5)&&
      !confirm('此入口替换整条旁白。继续替换整轨？'))throw Error('已取消整轨替换。');
    check();busy=true;try{const result=await importAudio(file,5);whole.open=true;return result}finally{busy=false;refreshPanels()}
   };
   wholeFile.onchange=attempt(()=>{const f=wholeFile.files[0];wholeFile.value='';if(f)return wholeImport(f)});
   const handoff=voiceHandoff({revision:()=>production.describe().revision,apply:wholeImport});
   whole.append(el('summary','整轨旁白与本地引擎'),wholeFile,btn('导入整轨旁白',()=>wholeFile.click()),audioClips,wholeProps,wave,handoff.panel);
   right.append(whole);restore.push(handoff.dispose);
   if(capturePerformance&&commitPerformance){
    const director=installPerformanceDirector({capture:capturePerformance,commit:commitPerformance});
    advanced.append(director.panel);restore.push(director.dispose);
   }
   const add=btn('＋ 插入文案',()=>{if(!canLeave())return;trigger('addSubtitle');native.chooseCue(getSelectedId())}),
    undo=btn('撤销上次编辑',()=>{if(canLeave()){native.clear();trigger('undo');refreshPanels()}});
   const verify=root.querySelector('#a3-back');
   verify.textContent='在剪辑定位本句';verify.onclick=attempt(()=>{
    if(!canLeave())return;check();
    if(native.selection)selectClip(native.selection,readTime());
    native.clear();navigate('editing');
   });
   const backToScript=btn('回文案核对',()=>{
    if(!canLeave())return;check();
    if(native.selection)selectClip(native.selection,readTime());
    native.clear();navigate('writing');
   });
   const transfers=el('div',null,'vs-actions');transfers.append(backToScript);
   left.prepend(subtitle('分句文案'));left.append(add,undo,transfers);target.classList.add('vs-cues');
   changed=()=>native.dirty();
   draw=(state,tracks,c)=>{
    changed=()=>native.dirty();native.draw(state,tracks);
    const addHost=state.script.length?left:detail.querySelector('.vs-header');
    if(add.parentNode!==addHost)addHost.append(add);
    const voice=tracks.filter(t=>t.kind==='audio'&&t.track===5);
    audioClips.replaceChildren(clips(voice,'尚无整轨旁白。'));wholeProps.hidden=!(c?.kind==='audio'&&c.track===5);
    updateWave();
    mini.replaceChildren();
    if(state.duration>0){
     const title=el('h2','工程轨道 · '+seconds(state.duration));mini.append(title);
     for(const [track,name] of [[4,'文案'],[5,'旁白'],[7,'角色']]){
      const row=el('div',null,'vs-lane'),bar=el('div',null,'vs-ruler');row.append(el('span',name),bar);
      for(const part of tracks.filter(c=>c.track===track)){
       const value=track===4?part.text:part.name||name;
       const cue=track===4&&state.script.some(c=>c.id===part.id);
       const block=cue?btn(value,()=>{if(canLeave())native.chooseCue(part.id)}):el('span',value);
       block.className='vs-segment';block.title=value;
       block.style.left=100*part.start/state.duration+'%';
       block.style.width=100*part.duration/state.duration+'%';
       block.dataset.selected=String(part.id===native.selection);
       bar.append(block);
      }
      mini.append(row);
     }
    }
    target.replaceChildren();
    if(!state.script.length)target.append(hint('插入文案后可逐句试听和写回。'));
    state.script.forEach((cue,i)=>{
     const b=btn('',()=>{if(canLeave())native.chooseCue(cue.id)},'ac-clip');
     b.setAttribute('aria-pressed',String(cue.id===native.selection));
     b.append(el('small',String(i+1).padStart(2,'0')+' · '+seconds(cue.start)+(cue.voiceStale?' · 待更新':cue.voiceRetained?' · 沿用原音':'')),el('span',cue.text));target.append(b);
    });
   };
   return;
  }
  if(id==='voice'||id==='music'){
   const isVoice=id==='voice',track=isVoice?5:6,kind=isVoice?'旁白':'配乐';
   const file=el('input');file.type='file';file.accept='audio/*,.wav,.mp3,.m4a';file.hidden=true;
   file.id='a3-audio-file';
   const run=async action=>{
    check();
    const replace=readTracks().some(t=>t.track===track&&t.kind==='audio');
    if(replace&&!confirm('将替换当前'+kind+'轨上的所有音频片段，继续吗？'))return;
    busy=true;tell('正在处理音频…');
    try{
     const result=await action(replace);
     tell('已写入'+kind+'轨 · '+seconds(result.duration)+(result.lipSync?result.alignment==='estimated'?' · 口型为估算':' · 口型已更新':'')+' · 可撤销');
    }finally{busy=false}
   };
   file.onchange=attempt(()=>{
    const item=file.files[0];file.value='';
    if(item)return run(()=>importAudio(item,track));
   });
   left.prepend(subtitle(kind+'片段'),file,btn('导入'+kind,()=>file.click(),'ac-main'),hint(isVoice?'整轨旁白最多 24 MB，不超过影片时长。':'整轨配乐最多 64 MB，超长时裁到片尾。'));
   if(isVoice){
    const reference=installPerformanceVideo();
    left.append(reference.panel);restore.push(reference.dispose);
    const handoff=voiceHandoff({revision:()=>production.describe().revision,apply:file=>run(()=>importAudio(file,track))});
    restore.push(handoff.dispose);
    if(capturePerformance&&commitPerformance){
     const director=installPerformanceDirector({capture:capturePerformance,commit:commitPerformance});
     left.append(director.panel);restore.push(director.dispose);
    }
    left.append(handoff.panel,btn('匹配本地旁白',()=>run(replace=>production.narrate({revision:production.describe().revision,replace}))),
     hint('只支持本机已收录的标准字幕，不使用云端语音。'));
   }
   else left.append(hint('导入后可单独试听或与人声混合播放。暂不支持节拍编曲。'));
   const show=clipProps(),tools=stack();params.after(tools);borrow(by('contextActions'),tools);
   const wave=el('canvas');wave.width=900;wave.height=80;wave.setAttribute('aria-label','所选音频实际波形');
   wave.className='ac-wave';
   const updateWave=()=>{
    const src=by('lanes').querySelector('.lane[data-track="'+track+'"] .selected .clip-waveform');
    wave.hidden=!src;
    if(src){const g=wave.getContext('2d');g.clearRect(0,0,900,80);g.drawImage(src,0,0,900,80)}
   };
   const watcher=new MutationObserver(updateWave);
   watcher.observe(by('lanes'),{subtree:true,childList:true});
   restore.push(()=>{watcher.disconnect();const b=by('contextAudition');if(b?.getAttribute('aria-pressed')==='true')b.click()});
   draw=(state,tracks,c)=>{
    const list=tracks.filter(t=>t.kind==='audio'&&t.track===track);
    target.replaceChildren(clips(list,'尚无'+kind+'。请先加入画面，再导入音频。'));
    const match=c?.kind==='audio'&&c.track===track;
    params.replaceChildren(subtitle(match?'试听与音量':'音轨设置'));
    tools.hidden=!match;
    show(match||isVoice&&c?.track===4,'选择'+kind+'片段，可调整音量和起止时间。');
    detail.replaceChildren(wave);updateWave();
    if(isVoice)detail.append(subtitle('解说字幕'),clips(state.script,'文案工作台可添加字幕。'));
    else detail.append(subtitle('人声参考'),clips(tracks.filter(t=>t.track===5),'尚无旁白。'));
   };
   return;
  }
  if(id==='assets'){
   left.prepend(subtitle('本机素材'),insert('＋ 导入媒体','import'),hint('点击文件加入时间轴，文件留在本机。'));
   const electronicShelf=by('electronicsShelf');if(electronicShelf)borrow(electronicShelf,left);
   borrow(by('assets'),left);
   left.append(insert('重连工程素材','relinkProjectMedia'));
   const show=clipProps();
   draw=(state,tracks,c)=>{
    const used=tracks.filter(t=>t.asset);
    detail.replaceChildren(subtitle('媒体使用位置'),clips(used,'暂无外部媒体片段。'));
    params.replaceChildren(subtitle('所选片段'),hint(new Set(used.map(t=>t.asset)).size+' 项素材 · '+used.length+' 次引用'));
    show(!!c?.asset,'从媒体列表选择已使用的片段可继续调整。');
   };
   return;
  }
  if(id==='render'){
   left.prepend(subtitle('导出检查'));
   ui.openExport();
   borrow(by('oneExportPanel'),right);
   borrow(by('cancel'),right);
   restore.push(()=>app.querySelector('.library')?.classList.remove('drawer-open'));
   draw=state=>{
    target.replaceChildren(...state.steps.slice(2,6).map(row=>hint(row.title+' · '+row.detail)),
     hint('本机浏览器编码，最长 '+BROWSER_EXPORT_MAX_SECONDS+' 秒。实拍视频原声可在片段属性中开关。'));
    const pending=state.script.find(c=>c.voiceStale);
    if(pending&&sentenceDirector)target.append(btn('核对第一句待更新旁白',()=>{
     check();selectClip(pending.id,pending.start);navigate('voice');
    }));
   };
   return;
  }
  if(id==='project'){
   left.prepend(subtitle('保存与恢复'),insert('保存工程','save'),insert('备份工程 JSON','jsonOut'));
   if(openProjectFile)left.append(btn('从 JSON 打开副本',()=>{check();openProjectFile()}));
   left.append(insert('重连工程素材','relinkProjectMedia'),hint('JSON 不包含媒体文件，请同时保留原始素材。'));
   right.append(subtitle('工程设置'),btn('查看运行环境',()=>ui.openRuntime()));
   const useBrowser=by('oneUseBrowserExport');
   const showRender=event=>{
    event.preventDefault();event.stopImmediatePropagation();
    useBrowser.closest('dialog')?.close();navigate('render');
   };
   useBrowser?.addEventListener('click',showRender,true);
   restore.push(()=>useBrowser?.removeEventListener('click',showRender,true));
   for(const [key,text] of [['ratio','画幅'],['frameRate','帧率']]){
    const field=by(key),control=dropdown([...field.options].map(o=>[o.value,o.textContent]));
    control.id='a3-'+key;control.value=field.value;
    control.onchange=attempt(()=>{
     check();
     if(field.disabled)throw Error('当前无法修改工程设置。');
     field.value=control.value;field.dispatchEvent(new Event('change',{bubbles:true}));
     control.value=field.value;
    });
    right.append(label(text,control));
   }
   draw=state=>{
    by('a3-ratio').value=state.ratio;by('a3-frameRate').value=String(state.fps);
    detail.replaceChildren(subtitle('工程概览'),el('strong',seconds(state.duration)+' · '+state.ratio+' · '+state.fps+' fps'));
    for(const row of state.steps){
     const b=route(['project','writing','scene','character','voice','editing','render'][row.id-1],row.title);
     b.append(el('small',row.detail));b.className='ac-step';b.dataset.done=String(row.done);
     if(row.id===1){b.onclick=()=>by('a3-ratio').focus();b.title='调整画幅'}
     detail.append(b);
    }
   };
  }
 }
 const mirror=new MutationObserver(()=>{if(id&&by('notice').textContent)tell(by('notice').textContent)});
 const updates=new MutationObserver(()=>{
  if(!draw||id!=='three'&&changed())return;
  refreshPanels();
 });
 function refreshPanels(){
  const tracks=readTracks();
  draw(production.describe(),tracks,tracks.find(c=>c.id===getSelectedId()));
 }
 function close(){
  updates.disconnect();mirror.disconnect();
  while(restore.length)restore.pop()();
  id=null;changed=()=>false;draw=null;root.hidden=true;root.replaceChildren();delete app.dataset.a3Catalog;
 }
 function open(key){
  close();
  if(key!=='directory'&&(!info[key]||['character','motion','editing'].includes(key)))return false;
  try{
   id=key;app.dataset.a3Catalog=id;root.dataset.view=id;root.hidden=false;
   const head=el('div',null,'ac-heading');
   const title=el('h1',id==='directory'?'全部工作台':id==='voice'?'声音与表演导演':['templates','tasks'].includes(id)?info[id][0]:info[id][0]+'工作台');title.tabIndex=-1;title.id='a3-catalog-title';
   const back=route('editing','返回剪辑');back.id='a3-back';
   head.append(title,back);tell('');root.append(head,status);
   if(id==='directory')directory();
   else if(id==='templates')templates();
   else if(id==='tasks')tasks();
   else{
    const body=el('div',null,'ac-layout');
    const cols=['tools','center','inspector'].map(k=>el('div',null,'ac-'+k));
    body.append(...cols);root.append(body);
    setup(...cols);refreshPanels();
    updates.observe(by('lanes'),{childList:true});
    mirror.observe(by('notice'),{childList:true,characterData:true,subtree:true});
   }
   root.scrollTop=0;title.focus({preventScroll:true});return true;
  }catch(error){close();by('notice').textContent=error.message;return false}
 }
 return {open,close,canLeave};
}
