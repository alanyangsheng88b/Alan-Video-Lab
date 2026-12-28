import {BROWSER_EXPORT_MAX_SECONDS,canBrowserExportDuration} from './project-limits.mjs';
import './production-ui.css';
import {MOTION_SCENES} from './motion-library-scenes.mjs';

// The production rail is another view of the editor, not a standalone movie.
// Only static constants enter HTML strings. User and model text use DOM setters.
const glyph={
 film:'M4 4h16v16H4zM8 4v16m8 0V4M4 9h4m8 0h4M4 15h4m8 0h4M8 12h8',
 script:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h6',
 scene:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 actor:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M3 9l9 3 9-3M12 12v4m-5 6 5-6 5 6',
 voice:'M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4',
 edit:'M3 6h5m5 0h8M3 12h11m5 0h2M3 18h4m5 0h9M8 4h5v4H8zm6 6h5v4h-5zm-7 6h5v4H7z',
 export:'M12 15V3m-4 8 4 4 4-4M4 14v6h16v-6',
 guide:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-13 4 3-6 6-3-3 6z',
 ai:'M9 4q1 8 8 9-7 1-8 8-1-7-8-8 7-1 8-9zM19 2v6m-3-3h6',
 undo:'m9 5-6 6 6 6M3 11h10q7 0 7 8',redo:'m15 5 6 6-6 6m6-6H11q-7 0-7 8',
 save:'M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6',
 play:'M6 4l14 8L6 20z',pause:'M7 5v14M17 5v14',
 prev:'M5 5v14M18 5 8 12l10 7z',next:'M19 5v14M6 5l10 7-10 7z',
 expand:'M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5',
 arrow:'M4 12h16m-6-6 6 6-6 6',back:'M4 12h16M10 6l-6 6 6 6',
 check:'m4 12 5 5L20 6',close:'M6 6l12 12M6 18 18 6',
 mark:'M11 5H3v16h16v-8m-11 3 1-4L19 2l3 3-10 10z',
 face:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 9v1m8-1v1M8 14q4 5 8 0',
 upload:'M12 15V3m-4 4 4-4 4 4M4 14v6h16v-6',
 music:'M9 17V5l12-3v13M9 17a3 3 0 1 1-3-3h3m12 1a3 3 0 1 1-3-3h3M9 9l12-3',
 camera:'M3 6h12v12H3zM15 10l6-4v12l-6-4',
};
export const stages=[
 ['film','创建项目','选主题、时长和画幅。已有作品可直接进入下一步。','创建'],
 ['script','脚本与分镜','点击时间码看对应画面，直接修改每句讲解。','脚本'],
 ['scene','场景与素材','选中一个镜头，搭配背景或加入科学模型。','场景'],
 ['actor','人物表演','选择角色片段，调整动作和表情。','表演'],
 ['voice','配音与字幕','让旁白跟上字幕，再调低背景音乐。','声音'],
 ['edit','视频剪辑','逐帧检查构图，微调镜头或标注修改。','剪辑'],
 ['export','预览与导出','从头看一遍，确认画幅、声音和输出格式。','导出']
];
const motions={idle:'待机',wave:'挥手',explain:'讲解',point:'指向',think:'思考',show:'展示'};
const tracks={1:'场景',2:'视频',3:'图片',4:'字幕',5:'旁白',6:'配乐',7:'角色'};
const presets=[['GaN','氮化镓如何控制电流？'],['MOSFET','MOSFET 如何开关？'],['SiC','SiC 碳化硅功率管'],['ADC','ADC 如何采样？'],['运放','运放如何放大信号？'],['PCB','PCB 的分层结构']];
const icon=key=>`<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${glyph[key]}"/></svg>`;
const button=(action,symbol,label,cls='',short=false)=>`<button type="button" data-prod="${action}" aria-label="${label}" title="${label}" class="${cls}">${symbol?icon(symbol):''}${short?'':`<span>${label}</span>`}</button>`;
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node};
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':');
const stamp=(time,fps)=>clock(time)+':'+String(Math.floor(time*fps+1e-6)%fps).padStart(2,'0');
const frameOptions='<option value="30">30 fps</option><option value="60">60 fps</option>';
const $=id=>document.getElementById(id);
const activeAt=(rows,t)=>rows.find(c=>c.start<=t&&c.end>t)??rows[0];
const audioInput=(id,symbol,title)=>`<label class="pr-upload">${icon(symbol)}${title}<input type="file" id="${id}" aria-label="${title}" accept="audio/*,.wav,.m4a,.mp3"></label>`;

function markup(){
 return `<div class="pr-header">
  <strong class="pr-brand"><b>A</b><span>大A科普视频工作室<small>ALAN VIDEO LAB</small></span></strong>
  <div class="pr-modes" role="group" aria-label="创作模式">
   ${[['guide','guide','新手引导'],['pro','edit','专业编辑'],['auto','ai','AI 创作']].map(([mode,k,label])=>`<button type="button" data-prod-mode="${mode}">${icon(k)}${label}</button>`).join('')}
  </div>
  <div class="pr-actions">${button('undo','undo','撤销','',true)}${button('redo','redo','重做','',true)}${button('save','save','保存工程','',true)}</div>
 </div>
 <nav class="pr-nav" aria-label="视频制作七步">
  ${stages.map(([k,title,,short],i)=>`<button type="button" data-prod-step="${i+1}" aria-label="${i+1}. ${title}"><i>${i+1}</i><span>${title}</span><small>${short}</small></button>`).join('')}
 </nav>
 <div class="pr-work">
  <section class="pr-monitor" aria-label="工程预览">
   <div class="pr-topline"><strong id="productionTitle"></strong><span id="productionSpec"></span></div>
   <div class="pr-frame">
    <canvas id="productionScreen" aria-label="实时工程画面"></canvas>
    <div id="productionEmpty" hidden>${icon('film')}<strong>从一个主题开始</strong><span>生成分镜后，在这里预览影片</span></div>
    ${button('expand','expand','专注预览','pr-expand',true)}
   </div>
   <div class="pr-transport">
    ${button('prev-frame','prev','上一帧','',true)}${button('play','play','播放','pr-play',true)}${button('next-frame','next','下一帧','',true)}
    <output id="productionTime"></output>
    <input type="range" min="0" id="productionSeek" aria-label="定位播放头" value="0">
    <span id="productionLength"></span>
    ${button('mark','mark','画面批注','pr-mark',true)}
   </div>
   <div class="pr-tracks">
    <div class="pr-topline"><strong>时间轴</strong><span id="productionCounts"></span>${button('cut','edit','精细剪辑')}</div>
    <div id="productionTracks"></div>
   </div>
  </section>
  <section class="pr-inspector" aria-label="步骤设置">
   <div class="pr-purpose"><div><h2 id="productionHeading"></h2><small id="productionProgress"></small></div><p id="productionPurpose"></p></div>
   <div class="pr-scroll">
    <div data-prod-panel="1">
     <label>视频主题<input id="productionTopic" maxlength="400" placeholder="例如：为什么氮化镓能快速开关？"></label>
     <div class="pr-templates" aria-label="科普模板">${presets.map(([name],i)=>`<button type="button" data-prod-template="${i}">${name}</button>`).join('')}</div>
     <div class="pr-fields">
      <label>时长 · 秒<input id="productionDuration" type="number" min="6" max="60" step="1" value="30"></label>
      <label>画幅<select id="productionRatio"><option value="16:9">16:9 横屏</option><option value="9:16">9:16 竖屏</option><option value="1:1">1:1 方形</option><option value="4:3">4:3 横屏</option></select></label>
      <label>帧率<select id="productionFPS">${frameOptions}</select></label>
      <label>应用方式<select id="productionPlacement"><option value="replace">替换当前影片</option><option value="append">接在片尾</option></select></label>
     </div>
     ${button('plan','script','生成分镜草稿','pr-primary')}
     <small id="productionPlanHint">本地科普模板 · 确认前不改变工程</small>
     <div id="productionAuto" hidden>
      <strong>${icon('ai')} 使用已连接的 AI 模型</strong>
      <small>仅点下方按钮才将主题发送到本机 8787 服务及其配置的模型，可能产生费用。先审阅，再应用。</small>
      ${button('model','ai','调用 AI 生成分镜')}
     </div>
     ${button('sample','film','切换工程')}
    </div>
    <div data-prod-panel="2" hidden>
     <div id="productionLines"></div>
     ${button('plan-script','script','检查脚本修改','pr-primary')}
     ${button('new-film','ai','换主题或生成分镜')}
    </div>
    <div data-prod-panel="3" hidden>
     <label>当前场景<select id="productionScene"></select></label>
     <div class="pr-scenes">${MOTION_SCENES.slice(0,4).map(s=>`<button data-prod-scene="${s.id}" type="button"><img src="${s.thumbnail}" alt="">${s.label}</button>`).join('')}</div>
     <button data-prod-scene="solid" type="button">纯色背景</button>
     <div class="pr-pair">${button('cad','scene','科学 CAD') }${button('motion','actor','场景与动作库')}</div>
    </div>
    <div data-prod-panel="4" hidden>
     <label>角色片段<select id="productionActor"></select></label>
     <div class="pr-grid">${Object.entries(motions).map(([id,name])=>`<button type="button" data-prod-motion="${id}">${name}</button>`).join('')}</div>
     ${button('face','face','表情与口型','pr-primary')}
     ${button('motion','actor','预览动作与姿势')}
    </div>
    <div data-prod-panel="5" hidden>
     <div id="productionSound"></div>
     ${button('record','voice','生成中文配音','pr-primary')}
     <small>用 Kokoro 拼接标准模板台词。改写后可导入录音，按音量估算口型。</small>
     <div class="pr-pair">${audioInput('productionVoiceFile','upload','导入旁白')}${audioInput('productionMusicFile','music','导入配乐')}</div>
     <small>从片头替换对应音轨。录音应与影片等长，配乐过长会裁切。仅导入已授权音频。</small>
     ${button('lines','script','修改字幕')}
     <details><summary>更多配音工具</summary>
      ${button('listen','play','系统语音试听（不导出）')}
      <small>本机 8787 服务会将当前位置的字幕交给 MiniMax 合成，可能产生费用。</small>
      ${button('minimax','voice','调用 MiniMax 配当前句')}
     </details>
    </div>
    <div data-prod-panel="6" hidden>
     <label>选择镜头<select id="productionShot"></select></label>
     <label>镜头视角 · 度<input type="number" id="productionFOV" min="20" max="80" step="0.1"></label>
     <label>调色强度<output id="productionGradeText"></output><input type="range" id="productionGrade" min="0" max="1" step=".01"></label>
     ${button('camera','camera','检查镜头修改','pr-primary')}
     ${button('mark','mark','圈选画面交给 AI')}
     ${button('cut','edit','打开多轨剪辑台')}
    </div>
    <div data-prod-panel="7" hidden>
     <div id="productionReview"></div>
     ${button('restart','play','从头预览')}
     <div class="pr-fields">
      <label>格式<select id="productionFormat"><option value="mp4">MP4</option><option value="webm">WebM</option></select></label>
      <label>分辨率<select id="productionQuality"><option value="1080">1080p</option><option value="720">720p</option></select></label>
      <label>输出帧率<select id="productionExportFPS">${frameOptions}</select></label>
      <label>预览画质<select id="productionRender"><option value="auto">自动</option><option value="edit">性能</option><option value="preview">均衡</option><option value="hd">高清</option><option value="final">电影级</option></select></label>
     </div>
     <small>导出使用最终画质，浏览器直接导出最长 ${BROWSER_EXPORT_MAX_SECONDS} 秒。混入未静音的独立音轨与启用的视频原声。</small>
    </div>
    <div id="productionReviewPlan" hidden>
     <strong id="productionSummary"></strong><p id="productionDifference"></p>
     <div id="productionPreviewLines"></div>
    </div>
   </div>
   <div class="pr-bottom">
    <div id="productionStatus" role="status" aria-live="polite"></div>
    <div class="pr-footer">
     ${button('back','back','上一步') }${button('next',null,'下一步','pr-primary') }
     ${button('reject','back','返回调整') }${button('commit','check','确认应用','pr-primary')}
     ${button('export','export','导出视频','pr-primary') }${button('cancel','close','取消导出')}
    </div>
   </div>
  </section>
 </div>`;
}

export function installProductionWorkspace({api,screen,read,tracks:clips,pause,seek,selectClip,importAudio,generate,setGain}){
 const d=el('dialog');
 d.id='productionStudio';d.setAttribute('aria-label','视频制作工作室');d.innerHTML=markup();
 document.body.append(d);
 const $$=selector=>[...d.querySelectorAll(selector)],one=s=>d.querySelector(s),act=id=>one(`[data-prod="${id}"]`);
 const canvas=$('productionScreen'),context=canvas.getContext('2d',{alpha:false});
 const watch=$('productionTime'),scrub=$('productionSeek'),progress=$('productionProgress');
 const message=$('productionStatus'),scroll=one('.pr-scroll');
 const launch=el('button');
 launch.id='openProductionStudio';launch.type='button';launch.setAttribute('aria-haspopup','dialog');
 launch.setAttribute('aria-controls',d.id);launch.innerHTML=icon('film')+'<span>七步创作</span>';
 $('openMotionLibrary').before(launch);
 let step=1,mode='guide',summary,rows=[],proposal=null,working=false,frameId;
 let previousKey='',previousPlay=null,previousTime=-1,previousExporting=null,previousResult;
 let drafts=new Map();
 const local=()=>!read().busy&&!working;
 const current=(list,id)=>list.find(c=>c.id===$(id).value)??activeAt(list,read().time);
 function status(text,error=false){
  message.textContent=text;message.dataset.error=String(error);
 }
 function paint(){
  if(!d.open||!screen.width||!screen.height)return;
  if(canvas.width!==screen.width||canvas.height!==screen.height){canvas.width=screen.width;canvas.height=screen.height}
  context.drawImage(screen,0,0);
 }
 function frame(){
  if(!d.open)return;
  const s=read();
  if(s.project!==previousKey||s.result!==previousResult)sync();
  if(s.exporting!==previousExporting){previousExporting=s.exporting;footer()}
  if(s.playing!==previousPlay){
   previousPlay=s.playing;
   const name=s.playing?'暂停':'播放';
   act('play').setAttribute('aria-label',name);act('play').title=name;act('play').innerHTML=icon(s.playing?'pause':'play');
  }
  if(s.time!==previousTime){
   previousTime=s.time;scrub.value=String(s.time);
   watch.textContent=stamp(s.time,summary.fps);
   d.style.setProperty('--pr-at',Math.min(100,s.time*100/Math.max(summary.duration,.001))+'%');
  }
  frameId=requestAnimationFrame(frame);
 }
 function open(){
  if(d.open||$('app').inert||read().exporting)return;
  pause();proposal=null;previousTime=-1;previousPlay=null;
  d.classList.remove('pr-big');d.showModal();
  sync();paint();frame();
 }
 function professional(){
  pause();d.close();
  launch.scrollIntoView({block:'nearest',inline:'nearest'});launch.focus({preventScroll:true});
 }
 function timeline(){
  const container=$('productionTracks');container.replaceChildren();
  $('productionCounts').textContent=`${summary.counts.tracks} 轨 · ${rows.length} 个片段`;
  for(const track of [1,2,3,7,4,5,6]){
   const items=rows.filter(c=>c.track===track);
   if(!items.length)continue;
   const lane=el('div',null,'pr-lane');lane.dataset.track=String(track);
   const parts=el('div');
   for(const item of items){
    const block=el('button',item.name);block.type='button';block.title=`${clock(item.start)} · ${item.name}`;
    block.dataset.prodClip=item.id;block.style.left=item.start/summary.duration*100+'%';
    block.style.width=item.duration/summary.duration*100+'%';
    block.classList.toggle('pr-muted',item.muted);parts.append(block);
   }
   lane.append(el('span',tracks[track]),parts);container.append(lane);
  }
 }
 function populate(id,list){
  const field=$(id),active=activeAt(list,read().time);field.replaceChildren();
  field.disabled=!list.length;
  if(!list.length)field.add(new Option('请先创建包含该轨道的影片',''));
  for(const [i,item] of list.entries()){
   const name=item.motion?motions[item.motion]??item.name:item.name;
   field.add(new Option(`${i+1} · ${clock(item.start)}–${clock(item.end)} · ${name}`,item.id));
  }
  if(active)field.value=active.id;
 }
 function showGrade(){$('productionGradeText').textContent=Math.round(+$('productionGrade').value*100)+'%'}
 function showCurrent(){
  const scene=current(summary.scenes,'productionScene'),actor=current(summary.actors,'productionActor');
  const camera=current(summary.scenes,'productionShot');
  for(const item of $$('[data-prod-scene]')){
   item.setAttribute('aria-pressed',String(scene?.set===item.dataset.prodScene));item.disabled=!scene;
  }
  for(const item of $$('[data-prod-motion]')){
   item.setAttribute('aria-pressed',String(actor?.motion===item.dataset.prodMotion));item.disabled=!actor;
  }
  $('productionFOV').value=String(+(camera?.fov??40).toFixed(2));
  $('productionGrade').value=String(camera?.grade??.5);showGrade();act('camera').disabled=!camera;
 }
 function showLines(){
  const list=$('productionLines');list.replaceChildren();act('plan-script').disabled=!summary.script.length;
  if(!summary.script.length)list.append(el('p','还没有分镜。先生成影片，或在专业编辑里添加字幕。'));
  for(const [i,line] of summary.script.entries()){
   const row=el('div',null,'pr-line'),text=el('textarea'),jump=el('button',`镜头 ${i+1}  ·  ${clock(line.start)}–${clock(line.end)}`);
   jump.dataset.prodTime=String(line.start);jump.type='button';text.rows=2;text.maxLength=180;
   text.dataset.prodLine=line.id;text.value=drafts.get(line.id)??line.text;
   text.setAttribute('aria-label','第 '+(i+1)+' 段讲解');row.append(jump,text);list.append(row);
  }
 }
 function sound(){
  const list=$('productionSound');list.replaceChildren();
  for(const track of [5,6]){
   const items=rows.filter(c=>c.track===track&&c.kind==='audio'),c=items[0];
   const field=el('label'),title=el('strong',track===5?'旁白':'配乐');
   const file=c?.asset==='sample-voice'?'Kokoro · 普通话旁白':c?.name;
   const state=!c?'未添加':!c.available?'素材未找到':c.muted?'已静音':items.length>1?items.length+' 段':file;
   const head=el('div',null,'pr-level');head.append(title,el('span',state));field.append(head);
   if(c){
    const slider=el('input');slider.type='range';slider.dataset.prodGain=String(track);
    slider.min=0;slider.max=1;slider.step=.01;slider.value=String(c.gain??1);
    slider.setAttribute('aria-label',title.textContent+'音量');field.append(slider);
   }
   list.append(field);
  }
  act('record').disabled=!summary.script.length;
 }
 function preflight(){
  const list=$('productionReview');list.replaceChildren();
  const audible=track=>rows.some(c=>c.kind==='audio'&&c.track===track&&c.available&&!c.muted&&(c.gain??1)>0);
  const result=read().result;
  list.append(el('strong',`${summary.ratio} · ${Number(summary.duration.toFixed(2))} 秒 · ${summary.script.length} 段字幕`));
  list.append(el('span',[audible(5)?'有旁白':'无可听旁白',audible(6)?'有配乐':'无可听配乐'].join(' · ')));
  if(result)list.append(el('span',`已生成 ${result.format.toUpperCase()} · ${(result.bytes/1048576).toFixed(2)} MB`));
  if(!canBrowserExportDuration(summary.duration))list.append(el('span','请在专业剪辑台将有效影片裁至 '+BROWSER_EXPORT_MAX_SECONDS+' 秒内。'));
  const quality=window.alanCinematic;
  $('productionExportFPS').value=String(summary.fps);$('productionQuality').value=$('quality').value;
  $('productionRender').value=quality.auto()?'auto':quality.quality();
 }
 function sync(){
  const s=read(),first=!summary;
  summary=api.describe();rows=clips();
  previousKey=s.project;previousResult=s.result;previousTime=-1;
  if(first){
   $('productionFPS').value=String(summary.fps);
   $('productionRatio').value=summary.ratio;
   $('productionTopic').value=presets[0][1];pickTemplate();
  }
  const sample=$('sampleSwitch');act('sample').hidden=!sample;
  if(sample)act('sample').querySelector('span').textContent=sample.title;
  $('productionTitle').textContent=summary.scenes[0]?.name||rows[0]?.name||'新建影片';
  $('productionSpec').textContent=summary.ratio+'  ·  '+summary.fps+' fps';
  $('productionEmpty').hidden=!!rows.length;canvas.hidden=!rows.length;
  scrub.step=String(1/summary.fps);scrub.max=String(summary.duration);
  $('productionLength').textContent='/ '+clock(summary.duration);
  act('undo').disabled=!s.undo;act('redo').disabled=!s.redo;
  for(const id of ['play','prev-frame','next-frame','restart'])act(id).disabled=!rows.length;
  timeline();showLines();sound();preflight();
  populate('productionScene',summary.scenes);populate('productionActor',summary.actors);populate('productionShot',summary.scenes);
  showCurrent();showStep();
 }
 function footer(){
  const busy=read().exporting;
  d.setAttribute('aria-busy',String(working||busy));
  for(const action of ['back','next','reject','commit','export','cancel']){
   const show=busy?action==='cancel':proposal?['reject','commit'].includes(action):
    (action==='back'&&step>1)||(action==='next'&&step<7)||(action==='export'&&step===7);
   act(action).hidden=!show;
   act(action).disabled=working||(action==='export'&&(!rows.length||!canBrowserExportDuration(summary.duration)));
  }
  if(step<7)act('next').querySelector('span').textContent='下一步 · '+stages[step][1];
 }
 function showStep(){
  d.dataset.step=String(step);d.dataset.mode=mode;
  for(const item of $$('[data-prod-mode]'))item.setAttribute('aria-pressed',String(item.dataset.prodMode===mode));
  for(const item of $$('[data-prod-step]')){
   const n=Number(item.dataset.prodStep),state=summary.steps[n-1];
   item.setAttribute('aria-current',n===step?'step':'false');item.dataset.done=String(state.done);
   const marker=item.querySelector('i');
   marker.innerHTML=state.done&&n!==step?icon('check'):String(n);
   item.title=stages[n-1][1]+' · '+state.detail;
  }
  for(const panel of $$('[data-prod-panel]'))panel.hidden=!!proposal||Number(panel.dataset.prodPanel)!==step;
  $('productionReviewPlan').hidden=!proposal;
  $('productionHeading').textContent=proposal?'确认修改':step===1&&mode==='auto'?'AI 自动创作':stages[step-1][1];
  $('productionPurpose').textContent=proposal?'还未写入，确认后可以撤销。':stages[step-1][2];
  progress.textContent=`${step} / 7  ·  ${summary.steps[step-1].done?'已完成':'待完成'}`;
  $('productionAuto').hidden=mode!=='auto';
  act('plan').querySelector('span').textContent=mode==='auto'?'自动编排影片与配音':'生成分镜草稿';
  $('productionPlanHint').textContent=mode==='auto'?'本地模板自动编排，标准台词可合成旁白。':'本地科普模板 · 确认前不改变工程';
  if(!proposal&&!working)status(summary.steps[step-1].detail);
  footer();
 }
 function go(n){
  if(proposal)discard();
  step=n;scroll.scrollTop=0;
  if([3,4,6].includes(n)){
   populate('productionScene',summary.scenes);populate('productionActor',summary.actors);populate('productionShot',summary.scenes);
   showCurrent();
  }
  showStep();
 }
 function pickTemplate(){
  for(const item of $$('[data-prod-template]')){
   item.setAttribute('aria-pressed',String($('productionTopic').value===presets[Number(item.dataset.prodTemplate)][1]));
  }
 }
 function discard(){
  if(!proposal)return;
  try{api.reject(proposal.draft.id)}catch{/* Revision changed externally. */}
  proposal=null;showStep();
 }
 function review(request){
  pause();
  const draft=api.plan(request);
  proposal={request,draft};
  const film=['film','storyboard'].includes(request.op);
  $('productionSummary').textContent=draft.summary;
  $('productionDifference').textContent=film?`${request.placement==='replace'?'替换当前影片及音轨':'追加到片尾'} · ${draft.duration} 秒 · ${draft.shots.length} 个镜头`:'只调整选中的内容，其余轨道保留。';
  const list=$('productionPreviewLines');list.replaceChildren();
  for(const shot of film?draft.shots:[]){
   const row=el('div',null,'pr-line');
   row.append(el('strong',`${clock(shot.start)} – ${clock(shot.end)} · ${motions[shot.motion]??'讲解'}`),el('p',shot.text));list.append(row);
  }
  if(request.op==='script')for(const line of request.lines){
   const old=summary.script.find(c=>c.id===line.id)?.text;if(old===line.text)continue;
   const row=el('div',null,'pr-line');
   row.append(el('del',old),el('p',line.text));list.append(row);
  }
  status(film?'确认后写入时间轴，可在下一步逐句修改。':'请确认修改范围。');
  showStep();scroll.scrollTop=0;
 }


 async function run(task){
  if(working)return;
  working=true;footer();
  try{return await task()}
  catch(error){status(error.message||'操作未完成，请重试。',true)}
  finally{working=false;footer()}
 }
 async function createFilm(useModel){
  pause();
  const req={revision:summary.revision,duration:Number($('productionDuration').value),
   ratio:$('productionRatio').value,fps:Number($('productionFPS').value),placement:$('productionPlacement').value};
  const topic=$('productionTopic').value.trim();
  if(!topic)throw Error('请填写视频主题。');
  if(!Number.isInteger(req.duration)||req.duration<6||req.duration>60)throw Error('影片时长请填 6 至 60 的整数秒。');
  if(!useModel)return review({...req,op:'film',topic});
  await run(async()=>{
   status('正在请求已连接的模型…');
   let source;
   try{source=await generate({...req,topic})}
   catch{throw Error('本机 AI 服务未响应。请检查连接，或使用本地科普模板。')}
   review({...req,op:'storyboard',source});
  });
 }
 async function audio(file,track,label=''){
  const item=await importAudio(file,track);
  sync();
  const lip=item.lipSync?(item.alignment==='native'?' · Kokoro 原生时长口型':' · 实测音量，口型估算'):'';
  status((label||tracks[track])+'已加入 · '+Number(item.duration.toFixed(2))+' 秒'+lip);
 }
 async function record(){
  pause();
  await run(async()=>{
   status('正在合成旁白…');
   const result=await api.narrate({revision:summary.revision,replace:true});
   sync();status('已加入 Kokoro 标准男声'+(result.lipSync?' · 原生时长口型':''));
  });
 }
 async function commit(){
  pause();
  const {draft,request}=proposal;
  api.accept(draft.id);proposal=null;
  if(['film','storyboard','script'].includes(request.op))drafts.clear();
  sync();go(['film','storyboard'].includes(request.op)?2:step);
  status('已应用 · '+draft.summary);
  if(mode==='auto'&&request.op==='film'&&request.placement==='replace')await record();
 }
 function nativeTool(name){
  pause();
  const target=$(name);
  if(!target||target.disabled)throw Error('当前工具不可用，请检查源片段。');
  target.click();
 }
 function exportFilm(){
  pause();
  if(!local())throw Error('请先结束正在进行的操作。');
  const fps=$('productionExportFPS').value;
  $('quality').value=$('productionQuality').value;
  if($('frameRate').value!==fps){
   $('frameRate').value=fps;$('frameRate').dispatchEvent(new Event('change'));sync();
  }
  nativeTool($('productionFormat').value==='mp4'?'export':'exportWebM');footer();
 }
 function toggleBig(){
  const expanded=d.classList.toggle('pr-big');
  const btn=act('expand');btn.setAttribute('aria-pressed',String(expanded));btn.setAttribute('aria-label',expanded?'返回编辑':'专注预览');
 }
 async function apply(target){
  const b=target.dataset,id=b.prod;
  if(working||read().exporting&&id!=='cancel')return;
  if(b.prodStep)return go(Number(b.prodStep));
  if(b.prodMode){
   if(b.prodMode==='pro'){discard();return professional()}
   mode=b.prodMode;go(mode==='auto'?1:step);return;
  }
  if(b.prodTemplate!==undefined){
   $('productionTopic').value=presets[Number(b.prodTemplate)][1];pickTemplate();return;
  }
  if(b.prodTime!==undefined){pause();seek(Number(b.prodTime));return}
  if(b.prodClip){
   const item=rows.find(c=>c.id===b.prodClip);if(!item)return;
   pause();selectClip(item.id);seek(item.start);go(({1:3,7:4,4:2,5:5,6:5})[item.track]??6);return;
  }
  const revision=summary.revision;
  if(b.prodScene)return review({revision,op:'scene',id:$('productionScene').value,set:b.prodScene});
  if(b.prodMotion)return review({revision,op:'motion',id:$('productionActor').value,motion:b.prodMotion});
  switch(id){
   case 'next':return go(step+1);
   case 'back':return go(step-1);
   case 'lines':return go(2);
   case 'new-film':return go(1);
   case 'plan':return createFilm(false);
   case 'model':return createFilm(true);
   case 'plan-script':return review({revision,op:'script',lines:$$('[data-prod-line]').map(e=>({id:e.dataset.prodLine,text:e.value}))});
   case 'camera':return review({revision,op:'camera',id:$('productionShot').value,fov:Number($('productionFOV').value),grade:Number($('productionGrade').value)});
   case 'commit':return commit();
   case 'reject':return discard();
   case 'undo':case 'redo':pause();discard();$(id).click();sync();status(id==='undo'?'已撤销':'已重做');return;
   case 'play':$('play').click();return;
   case 'prev-frame':return nativeTool('back');
   case 'next-frame':return nativeTool('forward');
   case 'restart':pause();seek(0);$('play').click();return;
   case 'expand':toggleBig();return;
   case 'save':return nativeTool('save');
   case 'sample':return nativeTool('sampleSwitch');
   case 'motion':return nativeTool('openMotionLibrary');
   case 'face':return nativeTool('openFacePro');
   case 'cad':return nativeTool('scultaLaunch');
   case 'mark':return nativeTool('reviewOpen');
   case 'cut':discard();professional();return;
   case 'listen':return nativeTool('scienceVoice');
   case 'minimax':return nativeTool('scienceMiniMax');
   case 'record':
    if(rows.some(c=>c.kind==='audio'&&c.track===5)&&!confirm('用模板配音替换现有旁白？可使用撤销恢复。'))return;
    return record();
   case 'export':return exportFilm();
   case 'cancel':$('cancel').click();return;
  }
 }
 function error(e){status(e.message||'无法完成操作，请重试。',true)}
 d.addEventListener('click',e=>{
  const target=e.target.closest('button');if(!target)return;
  apply(target).catch(error);
 });
 d.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,textarea,input,select,summary')){
   e.preventDefault();act('play').click();
  }
 });
 d.addEventListener('cancel',e=>{
  e.preventDefault();
  if(working||read().exporting)return;
  if(d.classList.contains('pr-big'))toggleBig();
  else if(proposal)discard();
  else professional();
 });
 d.addEventListener('close',()=>cancelAnimationFrame(frameId));
 d.addEventListener('input',e=>{
  const field=e.target;
  if(field===scrub&&!read().exporting){pause();seek(Number(scrub.value))}
  if(field.id==='productionGrade')showGrade();
  if(field.id==='productionTopic')pickTemplate();
  if(field.dataset.prodLine)drafts.set(field.dataset.prodLine,field.value);
 });
 d.addEventListener('change',e=>{
  const field=e.target;
  if(working||read().exporting)return;
  try{
   if(field.id==='productionPlacement'){
    const append=field.value==='append'&&rows.length>0;
    if(append){$('productionRatio').value=summary.ratio;$('productionFPS').value=String(summary.fps)}
    $('productionRatio').disabled=$('productionFPS').disabled=append;
   }
   if(['productionShot','productionScene','productionActor'].includes(field.id)){
    const item=rows.find(c=>c.id===field.value);
    if(item){pause();selectClip(item.id);seek(item.start);showCurrent()}
   }
   if(field.id==='productionRender'){
    const quality=window.alanCinematic;
    if(field.value==='auto')quality.setAuto(true);else quality.setQuality(field.value);
   }
   if(field.dataset.prodGain){pause();setGain(+field.dataset.prodGain,+field.value);sync()}
   if(field.type==='file'&&field.files?.length){
    const file=field.files[0],track=field.id==='productionVoiceFile'?5:6;field.value='';
    if(rows.some(c=>c.kind==='audio'&&c.track===track)&&!confirm('用新音频替换当前'+tracks[track]+'？可撤销。'))return;
    pause();status('正在处理音频…');run(()=>audio(file,track));
   }
  }catch(e){error(e)}
 });
 new MutationObserver(()=>{
  if(!d.open)return;
  const text=$('notice').textContent;
  if(text)status(text,/失败|无法|错误|未能/.test(text));
 }).observe($('notice'),{childList:true,subtree:true,characterData:true});
 launch.addEventListener('click',open);
 return {paint,open};
}
