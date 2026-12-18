// One isolated motion draft. The editor owns selection, playback, locks and undo.
import {drawMotion, motionLayer, sampleMotionLayer, validateMotion} from './alan-motion.mjs';
import {createMotionScene, motionNames} from './motion-studio-project.mjs';
import {prepareMotionText} from './native-motion-fonts.js';
import {validateScene} from './scene-ir.mjs';
import './alpha3-motion.css';

const templates = ['type','science','ui','cinema','subtitle','text','shape','particles'];
const channels = {
  opacity:['不透明度',0,1,.01], scale:['缩放',.02,5,.01],
  x:['水平位置',-2,2,.01], y:['垂直位置',-2,2,.01],
  rotation:['旋转角度',-3600,3600,1], intensity:['动效强度',0,2,.01]
};
const easings = {smooth:'平滑',linear:'线性',bezier:'贝塞尔',elastic:'弹性',hold:'保持'};
const seconds = (value,fps) => Math.round(value*fps)/fps;
const clock = (value,fps) => {
  const n=Math.round(value*fps), pad=x=>String(x).padStart(2,'0');
  return [Math.floor(n/(fps*60)),Math.floor(n/fps)%60,n%fps].map(pad).join(':');
};
function element(type,text,cls) {
  const e=document.createElement(type);
  if(text!==undefined)e.textContent=text;
  if(cls)e.className=cls;
  if(type==='button')e.type='button';
  return e;
}
function options(select,entries,value) {
  select.replaceChildren(...entries.map(([v,t])=>new Option(t,v)));
  select.value=value;
}
function nextPlacement(clips,time,fps,duration) {
  let at=Math.max(0,seconds(time,fps));
  for(const c of clips.filter(c=>c.track===2).sort((a,b)=>a.start-b.start)){
    if(c.start>=at+duration-1e-8)break;
    if(c.start+c.duration>at+1e-8)at=Math.ceil((c.start+c.duration)*fps-1e-8)/fps;
  }
  return at;
}
const selectedId = p => p.selected?.id??p.selected??null;
const motionClips = p => p.clips.filter(c=>c.kind==='scene'&&c.ir?.motion);
const current = p => {
  const clips=motionClips(p);
  return clips.find(c=>c.id===selectedId(p))??clips.filter(c=>p.time>=c.start&&p.time<c.start+c.duration).at(-1);
};

// Cache just the eight built-in previews. Never retain user clips, text, or
// composed project images. Each thumbnail uses the same native evaluator.
const thumbs=new Map();
function templatePreview(kind){
  if(thumbs.has(kind))return thumbs.get(kind);
  const sample=createMotionScene(kind,'landscape').motion;
  const src=element('canvas');src.width=256;src.height=144;
  const ctx=src.getContext('2d');
  const render=()=>{ctx.clearRect(0,0,src.width,src.height);drawMotion(ctx,sample,2.75)};
  const entry={src,ready:prepareMotionText(sample).catch(()=>{}).then(render)};
  thumbs.set(kind,entry);return entry;
}

export function mountAlpha3Motion({root,read,commit,compare}) {
  const host=element('div',undefined,'a3m');
  // All user/project strings below are written with textContent, Option or value.
  host.innerHTML=`
    <div class="am-library am-panel" role="region" aria-label="动效素材">
      <h2>动效模板</h2>
      <div class="am-grid"></div>
      <div class="am-previous"><h2>工程中的动效</h2><div class="am-project"></div></div>
    </div>
    <div class="am-stage am-panel">
      <div class="am-top"><strong>合成画布</strong><span class="am-resolution"></span>
        <button type="button" data-a3-motion-compare aria-pressed="false">工程对照</button>
      </div>
      <div class="am-frame">
        <canvas id="a3MotionCanvas" aria-label="原生动效实时预览"></canvas>
        <div class="am-ab" hidden></div>
      </div>
      <div class="am-transport">
        <button type="button" data-a3-motion-play aria-label="播放动效"></button>
        <input type="range" min="0" step="1" data-a3-motion-seek aria-label="动效帧">
        <span class="am-clock"></span>
      </div>
    </div>
    <div class="am-controls am-panel" role="region" aria-label="动效参数">
      <div class="am-inspector">
        <h2>样式与参数</h2>
        <div class="am-layers">
          <select data-a3-motion-layer aria-label="当前图层"></select>
          <select data-a3-motion-add aria-label="叠加图层"></select>
        </div>
        <div class="am-fields"></div>
      </div>
      <div class="am-actions">
        <div class="am-where"></div>
        <div class="am-buttons">
          <button type="button" data-a3-motion-reset>还原</button>
          <button type="button" data-a3-motion-apply>加入工程</button>
        </div>
        <div class="am-status" role="status"></div>
      </div>
    </div>
    <div class="am-keys am-panel" role="region" aria-label="动效关键帧">
      <div class="am-key-tools">
        <h2>关键帧</h2>
        <select data-a3-motion-channel aria-label="关键帧属性"></select>
        <button type="button" data-a3-motion-key-add>＋ 关键帧</button>
        <button type="button" data-a3-motion-key-delete>移除</button>
      </div>
      <div class="am-graph">
        <canvas aria-label="关键帧曲线，点按可定位"></canvas>
        <span class="am-head"></span>
      </div>
      <div class="am-key-edit">
        <select data-a3-motion-key-list aria-label="定位关键帧"></select>
        <label>数值<input type="number" data-a3-motion-key-value></label>
        <label>缓动<select data-a3-motion-ease></select></label>
      </div>
      <div class="am-hint"></div>
    </div>`;
  root.replaceChildren(host);
  const get=s=>host.querySelector(s), find=k=>get('[data-a3-motion-'+k+']');
  const canvas=get('#a3MotionCanvas'),ctx=canvas.getContext('2d'), graph=get('.am-graph canvas');
  const play=find('play'),seek=find('seek'),apply=find('apply'),reset=find('reset'),compareButton=find('compare');
  const addKey=find('key-add'),removeKey=find('key-delete'),keyValue=find('key-value'),ease=find('ease');
  const channelSelect=find('channel'),keyList=find('key-list'),layerPicker=find('layer'),layerAdd=find('add');
  const timeText=get('.am-clock'),status=get('.am-status'),hint=get('.am-hint'),results=get('.am-ab');
  let ir,targetId,base,layerId,channel,at,fps,frame,lastFrame,track,offset,baseline;
  let disposed=false,chosen=false,modified=false,stale=false,notice='';
  let raf=0,fontRequest=0,comparison=0,comparing=false,submitting=false;
  const layer=()=>ir.motion.layers.find(l=>l.id===layerId);
  const local=()=>frame/fps;
  const dirty=()=>modified||chosen;
  const state=()=>({ir:structuredClone(ir),at,revision:base.revision,targetId,frame,layerId});
  const keys=()=>layer()?.keys.filter(k=>k[channel]!==undefined)??[];
  const keyHere=()=>keys().find(k=>Math.round(k.time*fps)===frame);
  const labelLayer=(l,i)=>String(i+1).padStart(2,'0')+' · '+(l.title||motionNames[l.kind]);
  options(layerAdd,[['','＋ 图层'],...['text','subtitle','shape','particles'].map(k=>[k,motionNames[k]])],'');
  options(ease,Object.entries(easings),'smooth');


  function guard(p){
    if(stale||base.revision!==p.revision||base.selection!==selectedId(p)||base.ratio!==p.ratio||fps!==p.fps)return '工程或选择已变化，请还原后重新试调。';
    if(targetId&&!p.clips.some(c=>c.id===targetId&&c.ir?.motion))return '原动效已移除，请还原。';
    if(p.locked?.has(track))return '轨道已锁定，请先在剪辑台解锁。';
    if(p.muted?.has(track))return '该轨已关闭，请先在剪辑台启用。';
    if(p.blocked)return '请先完成播放、录制或待审修改。';
    if(!targetId&&at+ir.duration>3600)return '插入时间超出工程上限，请移动播放头。';
    return '';
  }
  function feedback(message=notice){
    notice=message;
    const p=read(),reason=guard(p);
    const invalid=host.querySelector('input:invalid');
    apply.disabled=!!(reason||invalid||submitting||!ir.motion.layers.length||(targetId&&!modified));
    reset.disabled=!(dirty()||reason||invalid);
    compareButton.hidden=!compare||!p.clips.length;
    compareButton.disabled=!!(reason||invalid||comparing);
    compareButton.title='将此帧与工程中的原画面对比';
    host.dataset.dirty=String(dirty());
    status.textContent=reason||(invalid?'请检查标出的数值。':notice||(dirty()?'尚未应用，试调不会改动原片。':targetId?'已与工程同步。':'选模板，改文字或参数，再加入工程。'));
    status.dataset.warning=String(!!(reason||invalid));
  }
  function restoreView(){
    comparison++;comparing=false;results.hidden=true;results.replaceChildren();canvas.hidden=false;
    compareButton.textContent='工程对照';compareButton.setAttribute('aria-pressed','false');
  }
  function paint(){
    const {width,height}=canvas;
    ctx.clearRect(0,0,width,height);
    if(!ir.motion.transparent){ctx.fillStyle='#081326';ctx.fillRect(0,0,width,height)}
    drawMotion(ctx,ir.motion,local());
    timeText.textContent=clock(local(),fps);
    seek.value=String(frame);
    seek.setAttribute('aria-valuetext',frame+' 帧，共 '+(lastFrame+1)+' 帧');
    get('.am-head').style.left=(frame/Math.max(1,lastFrame))*100+'%';
  }
  function loadFonts(){
    const id=++fontRequest;
    const text=ir.motion.layers.map(l=>l.title+l.subtitle).join('');
    if(text&&[400,700].every(w=>document.fonts.check(w+' 32px "Noto Sans SC"',text)))return;
    prepareMotionText(ir.motion).then(()=>{
      if(disposed||id!==fontRequest)return;
      if(!raf)paint();
    }).catch(()=>{if(!disposed&&id===fontRequest)feedback('专用字体加载失败，正使用系统字体。')});
  }
  function playIcon(running){
    play.innerHTML=running?
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>':
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v18l15-9z"/></svg>';
    play.setAttribute('aria-label',running?'暂停动效':'播放动效');
    play.setAttribute('aria-pressed',String(running));
  }
  function stop(){
    if(raf){cancelAnimationFrame(raf);raf=0;playIcon(false)}
  }
  function jump(index){
    stop();restoreView();
    frame=Math.max(0,Math.min(lastFrame,Math.round(index)));
    paint();keyControls();feedback('');
  }
  playIcon(false);
  play.onclick=()=>{
    if(raf){stop();keyControls();return}
    restoreView();feedback('');
    const start=performance.now(),first=frame===lastFrame?0:frame;
    playIcon(true);
    const step=now=>{
      if(disposed)return;
      const next=(first+Math.floor(Math.max(0,now-start)*fps/1000))%(lastFrame+1);
      if(next!==frame){frame=next;paint();keyControls()}
      raf=requestAnimationFrame(step);
    };
    raf=requestAnimationFrame(step);
  };
  seek.oninput=()=>jump(seek.valueAsNumber);
  graph.onclick=e=>{const box=graph.getBoundingClientRect();jump((e.clientX-box.left)*lastFrame/box.width)};
  function drawCurve(){
    const g=graph.getContext('2d'),w=graph.width=720,h=graph.height=104;
    g.strokeStyle='#284361';g.lineWidth=1;
    for(let i=1;i<12;i++){const x=w*i/12;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}
    const active=layer();
    if(!active){keyList.replaceChildren();return}
    const points=keys(),values=[];
    // Evaluate the native outgoing easing, not a second timeline implementation.
    const count=points.length>1||active.path?180:1;
    for(let x=0;x<=count;x++)values.push(sampleMotionLayer(active,x*lastFrame/(count*fps))[channel]);
    const lo=Math.min(...values),hi=Math.max(...values),y=v=>hi===lo?h/2:12+(h-24)*(hi-v)/(hi-lo);
    g.beginPath();values.forEach((v,i)=>g.lineTo(i*w/count,y(v)));
    g.lineWidth=3;g.strokeStyle=points.length?'#35d6e7':'#56769d';g.stroke();
    for(const key of points){
      const x=key.time*fps/Math.max(1,lastFrame)*w;
      g.beginPath();g.arc(x,y(sampleMotionLayer(active,key.time)[channel]),7,0,2*Math.PI);g.fillStyle='#ffcc71';g.fill();
    }
    options(keyList,[['','定位关键帧'],...points.map(k=>[String(k.time),clock(k.time,fps)])],'');
  }
  function keyControls(){
    const k=keyHere(),active=!!layer(),kCount=keys().length;
    const [,min,max,step]=channels[channel];
    addKey.disabled=!active||!!k;removeKey.disabled=keyValue.disabled=ease.disabled=!k;
    keyList.disabled=!kCount;keyList.value=k?String(k.time):'';
    keyValue.min=min;keyValue.max=max;keyValue.step='any';keyValue.dataset.step=step;
    if(!k||document.activeElement!==keyValue)keyValue.value=k?String(Number(k[channel].toFixed(6))):'';
    ease.value=k?.ease??'linear';
    hint.textContent=!active?'先添加一个图层。':kCount<2?'移动播放头，在两个不同位置添加关键帧并设置数值。':'缓动从当前关键帧生效，直到下一个关键帧。';
  }
  function changed({fonts=false,rebuild=false}={}){
    stop();restoreView();modified=JSON.stringify(ir.motion)!==baseline;
    if(rebuild)inspector();
    paint();drawCurve();keyControls();feedback('');
    if(fonts)loadFonts();
  }
  channelSelect.onchange=()=>{stop();channel=channelSelect.value;drawCurve();keyControls()};
  keyList.onchange=()=>{if(keyList.value!=='')jump(Number(keyList.value)*fps)};
  addKey.onclick=()=>{
    const l=layer();if(!l||keyHere())return;
    const t=local(),existing=l.keys.find(k=>Math.round(k.time*fps)===frame);
    if(!existing&&l.keys.length>=120){feedback('每层最多 120 个关键帧。');return}
    const k=existing??{time:t,ease:'smooth'};
    // Path displacement is added by sampleMotionLayer after key interpolation.
    k[channel]=sampleMotionLayer({...l,path:undefined},t)[channel];
    if(!existing){l.keys.push(k);l.keys.sort((a,b)=>a.time-b.time)}
    changed({rebuild:true});
  };
  removeKey.onclick=()=>{
    const k=keyHere();if(!k)return;
    delete k[channel];
    if(!Object.keys(channels).some(name=>k[name]!==undefined))layer().keys=layer().keys.filter(other=>other!==k);
    changed({rebuild:true});
  };
  keyValue.required=true;
  keyValue.oninput=()=>{
    if(!keyValue.validity.valid){feedback();return}
    const k=keyHere();if(!k)return;
    k[channel]=keyValue.valueAsNumber;changed();
  };
  ease.onchange=()=>{const k=keyHere();if(!k)return;k.ease=ease.value;changed()};

  function inspector(){
    const fields=get('.am-fields'),open=fields.querySelector('details')?.open;
    fields.replaceChildren();
    const layers=ir.motion.layers,l=layer();
    options(layerPicker,layers.map((row,i)=>[row.id,labelLayer(row,i)]),layerId);
    layerPicker.disabled=!l;layerAdd.disabled=layers.length>=32;
    channelSelect.disabled=!l;
    if(!l){fields.append(element('p','可叠加文字、字幕、图形或粒子。'));return}
    const label=(text,control,parent)=>{
      const box=element('label',undefined,'am-input');
      box.append(element('span',text),control);parent.append(box);
      return box;
    };
    function field(key,text,type='text',args={},parent=fields,owner=l){
      const node=element(type==='select'?'select':'input');
      const keyed=Object.hasOwn(channels,key)&&l.keys.some(k=>k[key]!==undefined);
      node.setAttribute('data-a3-motion-field',key);
      if(type==='select')options(node,Object.entries(args),owner[key]);
      else {
        node.type=type;Object.assign(node,args);
        if(type==='checkbox')node.checked=owner[key];
        else node.value=owner[key];
        if(type==='number')node.required=true;
      }
      const box=label(text,node,parent);
      const meter=element('output',String(node.value));
      if(type==='range'){box.classList.add('am-range');box.append(meter)}
      if(keyed){
        node.disabled=true;
        const link=element('button','用关键帧调整','am-key-link');
        link.onclick=()=>{
          channel=key;channelSelect.value=key;drawCurve();jump(keys()[0].time*fps);
          keyValue.focus();
        };
        box.append(link);
      }
      node.oninput=()=>{
        if(node.disabled)return;
        if(!node.validity.valid){feedback();return}
        owner[key]=type==='checkbox'?node.checked:['number','range'].includes(type)?node.valueAsNumber:node.value;
        if(type==='range')meter.textContent=node.value;
        if(key==='title')layerPicker.selectedOptions[0].textContent=labelLayer(l,layerPicker.selectedIndex);
        changed({fonts:type==='text'});
      };
      return node;
    }
    if(!['shape','particles','group'].includes(l.kind)){
      field('title',l.kind==='subtitle'?'字幕':'标题','text',{maxLength:100});
      field('subtitle','副标题','text',{maxLength:120});
      if(l.kind==='text'){
        const scrim=element('input');scrim.type='checkbox';scrim.checked=l.backdrop==='scrim';
        scrim.dataset.a3MotionField='backdrop';
        label('亮背景下加暗底',scrim,fields);
        scrim.oninput=()=>{
          if(scrim.checked)l.backdrop='scrim';else delete l.backdrop;
          changed();
        };
      }
    }
    const pair=element('div',undefined,'am-field-pair');fields.append(pair);
    if(l.kind==='science'){
      field('resistance','电阻 Ω','number',{min:.001,max:1e8,step:'any'},pair);
      field('capacitance','电容 µF','number',{min:.000001,max:1e6,step:'any'},pair);
      field('voltage','电压 V','number',{min:.001,max:1e4,step:'any'},pair);
      field('windowMs','时窗 ms','number',{min:.000001,max:1e8,step:'any'},pair);
    }
    if(l.kind==='ui'){
      field('sampleRate','采样 kHz','number',{min:1,max:768,step:'any'},pair);
      field('buffer','缓冲大小','number',{min:1,max:65536,step:1},pair);
    }
    if(l.kind==='shape')field('shape','形状','select',{circle:'圆',line:'线条',rect:'矩形'});
    if(['cinema','particles'].includes(l.kind))field('particleCount','粒子数量','number',{min:1,max:500,step:1});
    if(l.kind!=='group'){
      field('color','主题色','color');
      field('speed','动效速度','range',{min:.1,max:4,step:.05});
      field('intensity','动效强度','range',{min:0,max:2,step:.01});
    }
    field('transparent','透明叠加到下层画面','checkbox',{},fields,ir.motion);
    const more=element('details');more.open=!!open;
    more.append(element('summary','更多样式与图层设置'));fields.append(more);
    if(l.kind==='type')field('characterGap','逐字延时','range',{min:0,max:20,step:.5},more);
    if(!['shape','particles','group'].includes(l.kind))field('font','字体','select',{sans:'黑体',serif:'衬线',mono:'等宽'},more);
    for(const k of ['x','y','scale','opacity','rotation']){
      const [name,min,max,step]=channels[k];
      field(k,name,'range',{min,max,step},more);
    }
    field('mask','遮罩','select',{none:'无',circle:'圆形',wipe:'擦入'},more);
    field('blend','混合','select',{'source-over':'正常',screen:'滤色',multiply:'正片叠底',lighter:'相加',overlay:'叠加'},more);
    if(['type','ui','science','cinema','group'].includes(l.kind))field('volume','导出音量','range',{min:0,max:1,step:.01},more);
    field('hidden','隐藏图层','checkbox',{},more);
    if(layers.length>1&&!layers.some(item=>item.parent===l.id)){
      const drop=element('button','移除当前图层','am-drop');
      drop.onclick=()=>{
        ir.motion.layers=layers.filter(row=>row!==l);layerId=ir.motion.layers.at(-1).id;
        channel='opacity';channelSelect.value=channel;changed({rebuild:true});
      };
      more.append(drop);
    }
    options(channelSelect,Object.entries(channels).filter(([k])=>k!=='intensity'||l.kind!=='group').map(([k,[t]])=>[k,t]),channel);
  }
  layerPicker.onchange=()=>{stop();layerId=layerPicker.value;channel='opacity';inspector();drawCurve();keyControls();feedback('')};
  layerAdd.onchange=()=>{
    if(!layerAdd.value)return;
    layerId='mg-'+crypto.randomUUID().slice(0,12);
    ir.motion.layers.push(motionLayer(layerAdd.value,layerId,ir.duration));
    channel='opacity';layerAdd.value='';changed({fonts:true,rebuild:true});
  };

  function projectList(p){
    const dest=get('.am-project');dest.replaceChildren();
    for(const c of motionClips(p)){
      const row=element('button',c.name||c.ir.title,'am-existing');
      row.append(element('span',clock(c.start,fps)));
      row.setAttribute('aria-pressed',String(targetId===c.id));
      row.onclick=()=>{
        if(c.id===targetId||!canReplace())return;
        const snapshot=read(),target=motionClips(snapshot).find(item=>item.id===c.id);
        if(!target){feedback('该片段已被移除。');return}
        load(snapshot,target);
      };
      dest.append(row);
    }
    get('.am-previous').hidden=!dest.childElementCount;
  }
  function canReplace(){
    return !modified||window.confirm('切换会放弃本次未应用的参数修改。确定切换？');
  }
  function choose(kind){
    if(!canReplace())return;
    load(read(),null,kind,true);
  }
  for(const kind of templates){
    const card=element('button',undefined,'am-card');
    card.setAttribute('data-a3-motion-template',kind);
    const thumb=element('canvas'),preview=templatePreview(kind);
    thumb.setAttribute('aria-hidden','true');
    thumb.width=preview.src.width;thumb.height=preview.src.height;
    preview.ready.then(()=>{if(!disposed)thumb.getContext('2d').drawImage(preview.src,0,0)});
    card.append(thumb,element('span',motionNames[kind]));card.onclick=()=>choose(kind);
    get('.am-grid').append(card);
  }

  function load(p,target,kind='type',picked=false,keepFrame=null){
    stop();restoreView();
    base={revision:p.revision,selection:selectedId(p),ratio:p.ratio};
    fps=p.fps===60?60:30;
    targetId=target?.id??null;track=target?.track??2;offset=target?.offset??0;
    // The draft copies only one clip's IR; never a second project/timeline.
    ir=target?structuredClone(target.ir):createMotionScene(kind,p.ratio==='9:16'?'portrait':'landscape');
    ir.motion=validateMotion(ir.motion,ir.duration);
    at=target?.start??nextPlacement(p.clips,p.time,fps,ir.duration);
    baseline=JSON.stringify(ir.motion);
    stale=modified=false;chosen=picked;
    if(keepFrame===null||!layer()){
      layerId=ir.motion.layers.find(l=>l.kind!=='group')?.id??ir.motion.layers[0]?.id;
      channel='opacity';
      get('.am-inspector').scrollTop=0;
    }
    lastFrame=Math.max(0,Math.ceil(ir.duration*fps-1e-8)-1);
    seek.max=lastFrame;
    const t=target&&p.time>=at&&p.time<at+target.duration?p.time-at+offset:target?offset:2.4;
    frame=Math.max(0,Math.min(lastFrame,keepFrame??Math.round(t*fps)));
    // Bound interactive backing storage; export keeps the full project size.
    const [w,h]=({'16:9':[16,9],'9:16':[9,16],'4:3':[12,9],'1:1':[10,10]})[p.ratio]??[16,9];
    const unit=innerWidth>1600?80:innerWidth>1000?60:48;
    if(canvas.width!==w*unit)canvas.width=w*unit;
    if(canvas.height!==h*unit)canvas.height=h*unit;
    for(const item of host.querySelectorAll('[data-a3-motion-template]'))item.setAttribute('aria-pressed',String(!target&&item.dataset.a3MotionTemplate===kind));
    get('.am-resolution').textContent=p.ratio+' · '+ir.duration+' 秒 · '+fps+' fps';
    get('.am-where').textContent=(target?'编辑原片段':at>seconds(p.time,fps)+1e-8?'避开重叠，插入':'插入动效轨')+' · '+clock(at,fps)+' 起';
    apply.textContent=target?'应用到原片段':'加入工程';
    projectList(p);inspector();drawCurve();jump(frame);loadFonts();
  }
  reset.onclick=()=>{
    const p=read(),target=!stale&&targetId?motionClips(p).find(c=>c.id===targetId):null;
    load(p,target??current(p));
  };
  apply.onclick=()=>{
    if(submitting||apply.disabled)return;
    stop();restoreView();
    try{
      const reason=guard(read());if(reason)throw Error(reason);
      const next=state();
      next.ir=validateScene(next.ir);
      submitting=true;
      const id=commit(next);
      const p=read(),saved=motionClips(p).find(c=>c.id===id);
      if(!saved)throw Error('未找到写入的动效，请检查工程。');
      load(p,saved,null,false,frame);
      notice='已写入工程，可在剪辑台撤销。';
    }catch(error){notice=error.message}
    finally{submitting=false;feedback()}
  };
  compareButton.onclick=async()=>{
    if(!results.hidden){restoreView();feedback('');return}
    stop();
    const token=++comparison;
    try{
      const p=read(),reason=guard(p);if(reason)throw Error(reason);
      const draft=validateScene(ir);
      const target=p.clips.find(c=>c.id===targetId);
      if(target&&(local()<offset-1e-8||local()>=offset+target.duration-1e-8))throw Error('当前帧在已裁剪区间外，请定位到片段内。');
      const after=target?p.clips.map(c=>c.id===targetId?{...c,ir:draft}:c):
        [...p.clips,{id:'draft-'+crypto.randomUUID(),kind:'scene',scene:'generated',name:draft.title,track:2,start:at,offset:0,duration:draft.duration,ir:draft}];
      comparing=true;feedback('正在合成同一帧…');
      const result=await compare({before:p.clips,after,note:{time:at+local()-offset,fps}});
      if(disposed||token!==comparison)return;
      if(guard(read())){restoreView();feedback('');return}
      for(const [src,name] of [[result.before,'当前工程'],[result.after,'应用预览']]){
        const figure=element('figure'),img=element('img');
        img.alt=name;img.src=src;
        figure.append(img,element('figcaption',name));results.append(figure);
      }
      results.hidden=false;canvas.hidden=true;compareButton.textContent='返回画布';compareButton.setAttribute('aria-pressed','true');
      comparing=false;feedback('工程对照 · '+clock(result.time,fps));
    }catch(error){if(!disposed&&token===comparison){comparing=false;feedback(error.message)}}
  };

  function refresh(){
    if(disposed||submitting)return;
    const p=read();
    if(base.revision!==p.revision||base.selection!==selectedId(p)||base.ratio!==p.ratio||fps!==p.fps){
      if(!dirty()){load(p,motionClips(p).find(c=>c.id===targetId)??current(p));return}
      stale=true;
      stop();restoreView();
    }
    feedback();
  }
  const initial=read();
  load(initial,current(initial));
  return {state,dirty,refresh,dispose(){
    disposed=true;stop();comparison++;fontRequest++;host.remove();
    // Dispose native drawing buffers eagerly on rapid mobile navigation.
    for(const c of host.querySelectorAll('canvas')){c.width=0;c.height=0}
  }};
}
