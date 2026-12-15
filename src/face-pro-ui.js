import './face-pro-ui.css';

// Markup is constant. Project, channel, voice and actor labels enter via textContent.
const paths={
  back:'M10 5 3 12l7 7M3 12h18',
  film:'M3 3h18v18H3zM7 3v18M17 3v18M3 8h4m10 0h4M3 16h4m10 0h4M7 12h10',
  scene:'M4 6h11v12H4zM15 10l6-4v12l-6-4M8 3h3M8 21h3',
  face:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 9v1m8-1v1M8 14q4 5 8 0',
  audio:'M2 10v4M7 6v12M12 2v20M17 7v10M22 10v4',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM3 17l5-5 4 4 5-6 4 5M9 8a1.4 1.4 0 1 0 0 .1',
  ai:'M10 5q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8zM19 2v6m-3-3h6',
  undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  redo:'m15 5 6 6-6 6M21 11H10a6 6 0 0 0-6 6v2',
  export:'M12 15V3m-4 4 4-4 4 4M7 10H4q-1 0-1 1v9h18v-9q0-1-1-1h-3',
  levels:'M3 5h4m4 0h10M3 12h10m4 0h4M3 19h6m4 0h8M7 3h4v4H7zM13 10h4v4h-4zM9 17h4v4H9z',
  up:'M2 19h20M3 15C14 15 11 5 20 5', down:'M2 19h20M3 5c9 0 6 10 17 10',
  clock:'M21 14a9 9 0 1 1-18 0 9 9 0 0 1 18 0M10 2h4M12 5V2M12 9v5l3 2M18 7l2-2',
  intensity:'M6 18a9 9 0 1 1 12 0M4 12h2m0-6 2 2m4-5v3m6 0-6 6m8 0h-2m-5 1a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0',
  star:'M12 2l3.1 6.1 6.8 1-4.9 4.8 1.2 6.8L12 17.5l-6.2 3.2L7 14 2 9.1l6.9-1z',
  check:'M5 12l4 4L19 6',
  orbit:'M20 3v6h-6M4 21v-6h6M3 10a9 9 0 0 1 16-3l1 2M21 14a9 9 0 0 1-16 3l-1-2',
  zoomIn:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6M10 7v6',
  zoomOut:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6',
  play:'M6 4l14 8-14 8Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',restore:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
  add:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M7 12h10m-5-5v10',
  keys:'M12 2 22 12 12 22 2 12ZM12 9l3 3-3 3-3-3z',
  trash:'M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3M10 10v7m4-7v7',
  tools:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  next:'m8 5 7 7-7 7',step:'M12 2v19M5 14l7 7 7-7',
  info:'M9 17q0-1-2-3a7 7 0 1 1 10 0q-2 2-2 3zM10 21h4',
  mark:'M5 20H3V6h12v3M3 17l3-3h4l9-10 3 3-9 10-4 1M16 7l3 3M15 20h7',
  compare:'M12 2v20M9 5H3v14h6M15 5h5v14h-5M5 15l3-3M5 11l3-3M5 18l3-3',
  profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2z',
};
const icon=k=>`<svg class="fp-i fp-i-${k}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const button=(key,symbol,title,caption='',cls='')=>`<button type="button" class="${cls}" data-fp="${key}" title="${title}" aria-label="${title}">${icon(symbol)}${caption?`<span>${caption}</span>`:''}</button>`;
const controls=[
  ['intensity','强度','intensity',0,1,.01],
  ['duration','持续时间','clock',.1,30,.1],
  ['entry','过渡（入）','up',0,5,.1],
  ['exit','过渡（出）','down',0,5,.1],
];
const steps=[['face','选择表情'],['levels','调整强度'],['film','添加到时间轴']];
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const timecode=time=>{
  const hundredths=Math.round(time*100);
  return [Math.floor(hundredths/6000),Math.floor(hundredths/100)%60,hundredths%100]
    .map(v=>String(v).padStart(2,'0')).join(':').replace(/:(\d\d)$/,'.$1');
};
function control([key,label,symbol,min,max,step]){
  const attrs=`min="${min}" max="${max}" step="${step}"`,seconds=key!=='intensity';
  return `<div class="fp-control">
    <label for="fp-${key}">${icon(symbol)}${label}</label>
    <input data-fp="${key}" id="fp-${key}" type="range" ${attrs}>
    <span class="fp-value"><input data-fp-number="${key}" type="number" inputmode="decimal" aria-label="${label}数值${seconds?'（秒）':''}" ${attrs}>${seconds?'<span>秒</span>':''}</span>
  </div>`;
}
function markup(count){
  return `<div class="fp-shell">
    <div class="fp-top">
      <div class="fp-brand">
        <svg viewBox="0 0 46 40" aria-hidden="true"><path fill="#ff3447" d="M0 39 26 1h13l5 38H33L30 14 13 39z"/><path fill="#dc203b" d="m17 30 5-7h14l3 7z"/></svg>
        <strong>Alan Video Lab</strong><span>AI 科普视频创作工作室</span><small>V1.3 · Alpha 17</small>
      </div>
      ${button('undo','undo','撤销')}${button('redo','redo','重做')}
      ${button('close','back','返回视频编辑','返回编辑器')}
      ${button('export','export','打开视频导出','导出 MP4','fp-primary')}
    </div>
    <nav class="fp-nav" aria-label="编辑工作区">
      ${button('motions','scene','场景与动作','场景与动作')}
      <h2 id="faceProTitle" aria-current="page">${icon('face')}人物表情</h2>
      ${button('voice','audio','口型与配音','口型与配音')}
      ${button('assets','image','素材库','素材库')}
      ${button('ai','ai','AI 创作','AI 创作')}
    </nav>
    <div class="fp-board">
      <div class="fp-steps" role="group" aria-label="快速上手">
        <strong>快速上手</strong>
        ${steps.map(([symbol,label],i)=>`<button type="button" data-fp-step="${i+1}"><b>${i+1}</b>${icon(symbol)}<span>${label}</span></button>`).join(icon('step'))}
        <div class="fp-tip"><strong>${icon('info')}小提示</strong><span>选好表情，拖动预览画面查看不同角度。</span></div>
      </div>
      <section class="fp-hero" aria-label="实时面部预览">
        <div class="fp-lensbar" role="group" aria-label="视角与五官特写">
          <label><span>视角</span><select data-fp="angle" aria-label="面部视角"><option value="auto">自由</option><option value="front">正面</option><option value="threeQuarter">45°</option><option value="profile">侧面</option></select></label>
          <label><span>特写</span><select data-fp="focus" aria-label="五官特写"><option value="face">全脸</option><option value="eyes">眼睛</option><option value="brows">眉毛</option><option value="nose">鼻子</option><option value="mouth">嘴部</option></select></label>
          ${button('split','compare','同步对比 V9 和当前模型','V9 对比')}
          ${button('reference','image','查看角色设计参考图','参考图')}
          <div>${button('zoomOut','zoomOut','拉远镜头')}${button('zoomIn','zoomIn','拉近镜头')}${button('resetView','orbit','重置视角')}</div>
        </div>
        <div class="fp-viewports">
          <canvas id="faceProBaseline" hidden width="1" height="1" aria-label="Alan V9 同步三维对照，拖动可同时转动两侧人物" tabindex="0"></canvas>
          <canvas id="faceProPreview" data-fp="canvas" width="540" height="540" aria-label="Alan 实时面部预览，拖动或用方向键转动，滚动或双指缩放" tabindex="0"></canvas>
          <div class="fp-badges"><span data-fp="live">实时预览</span><span data-fp="model">Alan</span></div>
          <span data-fp="splitStatus" hidden>正在加载 V9…</span>
        </div>
        <div class="fp-draft"><strong data-fp="draftLabel"></strong><span data-fp="draftTarget"></span></div>
        <div class="fp-player">
          ${button('play','play','播放预览')}<span data-fp="clock"></span>
          <input data-fp="seek" type="range" min="0" step="0.01" value="0" aria-label="预览进度（秒）">
          ${button('expand','expand','放大预览')}
        </div>
      </section>
      <section class="fp-catalog" aria-label="选择表情">
        <div class="fp-shelf">
          <h3>${icon('star')}常用表情 <span>(${count})</span></h3>
          ${button('compare','compare','对照修改前后','对照')}
          ${button('showcase','play','播放十二种表情的连续近景','演示')}${button('advanced','tools','高级工具：面部细节与导入','高级工具')}
        </div>
        <div class="fp-grid" role="group" aria-label="表情预设"></div>
        <div class="fp-reference" hidden>
          <div><strong>角色设计参考图</strong><span>仅供对照</span>
            ${button('enlargeReference','expand','放大参考图')}${button('closeReference','back','返回表情卡片','返回表情')}
          </div>
          <img id="faceProReference" alt="Alan 角色设计参考，包含视角、五官细节与十二种表情" draggable="false">
        </div>
      </section>
      <section class="fp-adjust" aria-label="调整表情">
        <div class="fp-shelf"><h3>${icon('levels')}表情调节</h3>${button('keys','keys','组合与关键帧','组合与关键帧')}</div>
        <div class="fp-controls">
          <div class="fp-params">${controls.map(control).join('')}</div>
          <div class="fp-envelope">
            <div><strong data-fp="presetLabel"></strong><span data-fp="summary"></span></div>
            <svg viewBox="0 0 300 58" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="fpFade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#28e4ff" stop-opacity=".34"/><stop offset="1" stop-color="#28e4ff" stop-opacity=".02"/></linearGradient></defs>
              <path d="M0 4H300M0 29H300M0 54H300M75 4V54M150 4V54M225 4V54" stroke="#28526d" stroke-dasharray="3 3"/>
              <path data-fp="fill" fill="url(#fpFade)"/>
              <path data-fp="line" fill="none" stroke="#30ecff" stroke-width="2" vector-effect="non-scaling-stroke"/>
            </svg>
          </div>
          <div class="fp-target">${icon('profile')}<span data-fp="actor"></span></div>
          <small data-fp="dest"></small>
          <small data-fp="support" hidden></small>
        </div>
      </section>
      <div class="fp-shortcuts">
        ${button('annotate','mark','圈选五官，标注修改要求','圈选标注')}
        <span data-fp="status" role="status" aria-live="polite"></span>
      </div>
      <div class="fp-actions">
        ${button('next','next','下一步','下一步','fp-primary')}
        ${button('createActor','profile','添加 Alan 角色','添加 Alan 角色','fp-primary')}
        ${button('updateSegment','check','更新选中片段','更新片段')}
        ${button('insert','add','添加到时间轴','添加到时间轴','fp-primary')}
      </div>
    <section class="fp-timeline" aria-label="表情时间轴">
      <div class="fp-timehead">
        <h3>时间轴</h3><span>拖动片段移动，拖动两端裁剪</span>
        ${button('removeSegment','trash','删除选中的表情片段')}
        <div>${button('timeOut','zoomOut','缩小时间轴')}
          <input data-fp="timeZoom" aria-label="时间轴缩放" type="range" min="1" max="10" step=".25" value="1">
          ${button('timeIn','zoomIn','放大时间轴')}
        </div>
        ${button('timeFit','restore','适应时间轴宽度')}
      </div>
      <div class="fp-tracks">
        <div class="fp-labels"><span>${icon('film')}Alan 表情</span><span>${icon('audio')}配音</span></div>
        <div class="fp-scroll">
          <div class="fp-sheet">
            <div class="fp-ruler" aria-hidden="true"></div>
            <div class="fp-segments" role="group" aria-label="表情片段"></div>
            <div class="fp-sound"><canvas data-fp="wave" aria-label="配音波形"></canvas><small>暂无配音波形</small></div>
            <div class="fp-playhead" aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </section>
    </div>
  </div>`;
}
function setRange(input,v){
  if(input.valueAsNumber!==v)input.value=String(v);
  const p=(input.valueAsNumber-Number(input.min))/(Number(input.max)-Number(input.min)||1);
  input.style.setProperty('--fp-p',100*clamp(p,0,1)+'%');
}
function pressed(node,active){node.setAttribute('aria-pressed',String(active))}
function changeButton(node,symbol,label,value){
  node.title=label;node.setAttribute('aria-label',label);node.innerHTML=icon(symbol);pressed(node,value);
}
function initCamera(canvas,emit){
  const pointers=new Map();
  const distance=()=>{
    const [a,b]=pointers.values();
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  };
  let pinch=0;
  canvas.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pinch=distance();
  };
  canvas.onpointermove=e=>{
    const point=pointers.get(e.pointerId);if(!point)return;
    const dx=e.clientX-point.x,dy=e.clientY-point.y;
    point.x=e.clientX;point.y=e.clientY;
    if(pointers.size===1){if(dx||dy)emit('orbit',{dx,dy});return}
    const d=distance();
    if(Math.abs(d-pinch)>=10){emit('zoom',{delta:Math.sign(d-pinch)});pinch=d}
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.addEventListener('wheel',e=>{
    if(!e.deltaY||e.ctrlKey)return;
    e.preventDefault();emit('zoom',{delta:-Math.sign(e.deltaY)});
  },{passive:false});
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
    if(delta){e.preventDefault();emit('orbit',{dx:delta[0],dy:delta[1]})}
    if(e.code==='Space'){e.preventDefault();emit('play')}
  };
}

// Absolute project seconds, never local GLB time. Dragging stages a bounded ghost;
// a single command on release forms one undo entry. A cancelled gesture has none.
function initTimeline($,field,emit,readContext){
  const frame=$('.fp-scroll'),sheet=$('.fp-sheet'),ruler=$('.fp-ruler'),lane=$('.fp-segments');
  const head=$('.fp-playhead'),zoom=field('timeZoom'),wave=field('wave'),sound=$('.fp-sound small');
  let total=1,playhead=0,waveform,drag,lastFocus,laneKey;
  const blocks=new Map();
  const percentage=t=>100*t/total+'%';
  function setTime(time,follow){
    playhead=clamp(time,0,total);
    head.style.left=percentage(playhead);
    if(!follow||zoom.valueAsNumber===1||drag)return;
    const x=sheet.clientWidth*playhead/total;
    if(x<frame.scrollLeft||x>frame.scrollLeft+frame.clientWidth)frame.scrollLeft=x-.2*frame.clientWidth;
  }
  function drawScale(){
    const width=sheet.clientWidth;if(!width)return;
    const interval=total/Math.max(2,Math.floor(width/105));
    const tick=[.1,.2,.5,1,2,5,10,15,30,60,120,300,600,900,1800,3600].find(v=>v>=interval)||interval;
    ruler.replaceChildren();
    const marker=t=>{
      const el=document.createElement('span');el.style.left=percentage(t);
      el.textContent=Number(t.toFixed(2))+'s';ruler.append(el);
    };
    marker(0);
    for(let t=tick;t<total-46*total/width;t+=tick)marker(t);
    marker(total);
    sheet.style.setProperty('--fp-tick',percentage(tick/4));
    if(!waveform?.length)return;
    // Use peak-preserving bins of actual samples, not decorative or synthetic audio.
    const n=Math.min(4096,width),ctx=wave.getContext('2d');
    wave.width=n*2;wave.height=96;ctx.fillStyle='#20e3e9';
    const bars=Math.min(Math.floor(n/3),waveform.length);
    for(let i=0;i<bars;i++){
      const lo=Math.floor(i*waveform.length/bars),hi=Math.floor((i+1)*waveform.length/bars);
      let peak=0;
      for(let j=lo;j<hi;j++)peak=Math.max(peak,Math.abs(Number(waveform[j])||0));
      const amp=clamp(peak,0,1)*44;
      if(amp)ctx.fillRect(n*2*i/bars,48-amp,Math.max(2,n*1.35/bars),amp*2);
    }
  }
  // On narrow screens a 2-second pose in a 30-second project is too small
  // to trim. Start on the actor window; preserve manual zoom while editing it.
  function focusActor(){
    const width=frame.clientWidth;
    if(!width)return;
    const {start,end,clipId}=readContext(),narrow=width<560;
    const next=[clipId,total,start,end,narrow].join(':');
    if(next===lastFocus)return;
    lastFocus=next;
    if(narrow&&end>start&&clipId!=null){
      setZoom(Math.floor(4*total/(end-start))/4);
      frame.scrollLeft=sheet.clientWidth*start/total;
    }else setZoom(1);
  }
  const observer=new ResizeObserver(()=>{focusActor();drawScale()});
  observer.observe(sheet);observer.observe(frame);
  function setZoom(v){
    const anchor=sheet.clientWidth*playhead/total-frame.scrollLeft;
    setRange(zoom,clamp(v,1,10));sheet.style.width=zoom.valueAsNumber*100+'%';
    frame.scrollLeft=sheet.clientWidth*playhead/total-clamp(anchor,0,frame.clientWidth);
    field('timeOut').disabled=zoom.valueAsNumber===1;field('timeIn').disabled=zoom.valueAsNumber===10;
  }
  zoom.oninput=()=>setZoom(zoom.valueAsNumber);
  field('timeIn').onclick=()=>setZoom(zoom.valueAsNumber+1);
  field('timeOut').onclick=()=>setZoom(zoom.valueAsNumber-1);
  field('timeFit').onclick=()=>setZoom(1);
  function move(segment,mode,delta){
    const ctx=readContext();
    const left=Math.max(0,ctx.start??0),right=Math.min(total,ctx.end??total);
    const end=segment.start+segment.duration;
    const bounded=(x,lo,hi)=>clamp(Math.round(x*100)/100,lo,hi);
    let {start,duration}=segment;
    if(mode==='start'){
      start=bounded(start+delta,Math.max(left,end-30),end-.1);
      duration=end-start;
    }else if(mode==='end')duration=bounded(duration+delta,.1,Math.min(30,right-start));
    else start=bounded(start+delta,left,right-duration);
    return {id:segment.id,start,duration:Number(duration.toFixed(6))};
  }
  function position(node,segment){
    node.style.left=percentage(segment.start);
    node.style.width=percentage(segment.duration);
    const timing=Number(segment.duration.toFixed(2))+'s';
    node.querySelector('small').textContent=` (${timing})`;
    const description=`${node.querySelector('span').textContent} · ${timecode(segment.start)} · ${timing}`;
    node.setAttribute('aria-label',description);
    node.title=description+'。拖动移动，左右两端裁剪；方向键移动，Shift 调整终点，Alt 调整起点';
  }
  function makeSegment(segment){
    const node=document.createElement('button');
    node.type='button';node.dataset.fpSegment=segment.id;
    node.innerHTML='<i data-fp-trim="start" title="裁剪起点"></i><span></span><small></small><i data-fp-trim="end" title="裁剪终点"></i>';
    let suppress=false;
    node.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||drag)return;
      node.setPointerCapture(e.pointerId);suppress=false;
      drag={id:e.pointerId,node,x:e.clientX,mode:e.target.dataset.fpTrim,width:sheet.clientWidth};
    };
    node.onpointermove=e=>{
      if(drag?.node!==node||drag.id!==e.pointerId)return;
      const distance=e.clientX-drag.x;
      if(!drag.patch&&Math.abs(distance)<3)return;
      suppress=true;node.classList.add('fp-drag');
      drag.patch=move(segment,drag.mode,distance*total/drag.width);position(node,drag.patch);
    };
    node.onpointerup=node.onpointercancel=node.onlostpointercapture=e=>{
      if(drag?.node!==node||drag.id!==e.pointerId)return;
      const patch=drag.patch;drag=null;
      node.classList.remove('fp-drag');position(node,segment);
      if(patch&&e.type==='pointerup')emit('editSegment',patch);
    };
    node.onclick=e=>{
      if(!suppress||!e.detail)emit('selectSegment',{id:segment.id});
      suppress=false;
    };
    node.onkeydown=e=>{
      if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
      e.preventDefault();
      emit('editSegment',move(segment,e.altKey?'start':e.shiftKey?'end':'move',e.key==='ArrowRight' ? .1 : -.1));
    };
    return {node,segment};
  }
  sheet.onclick=e=>{
    if(e.target.closest('[data-fp-segment]'))return;
    const rect=sheet.getBoundingClientRect();emit('seek',{time:total*clamp((e.clientX-rect.left)/rect.width,0,1)});
  };
  function set({duration,time=playhead,segments=[],waveform:samples}={}){
    const previousTotal=total;
    total=Number.isFinite(duration)&&duration>0?duration:1;
    setTime(time);focusActor();
    if(laneKey==null||previousTotal!==total||waveform!==samples){
      waveform=samples;wave.hidden=!waveform?.length;sound.hidden=!wave.hidden;
      drawScale();
    }
    // An audition refresh often arrives one frame after a commit. Keep the
    // active DOM target (and pointer capture) unless its actual lane changed.
    const key=JSON.stringify([readContext().clipId,total,segments]);
    if(laneKey===key)return;
    laneKey=key;
    drag?.node.classList.remove('fp-drag');drag=null;
    const focus=document.activeElement?.dataset?.fpSegment;
    const lanes=[],items=[];
    const sorted=segments.filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.duration)&&s.duration>0).sort((a,b)=>a.start-b.start);
    for(const segment of sorted){
      let row=lanes.findIndex(end=>end<=segment.start+1e-7);
      if(row===-1)row=lanes.length;
      lanes[row]=segment.start+segment.duration;items.push({segment,row});
    }
    const active=new Set(sorted.map(s=>s.id));
    for(const [id,block] of blocks)if(!active.has(id)){block.node.remove();blocks.delete(id)}
    items.forEach(({segment,row},index)=>{
      const {id}=segment;
      if(!blocks.has(id))blocks.set(id,makeSegment({...segment}));
      const block=blocks.get(id),{node}=block;
      Object.assign(block.segment,segment);
      node.querySelector('span').textContent=segment.label||'表情';
      pressed(node,!!segment.selected);position(node,segment);
      node.style.top=`calc(${100*row/lanes.length}% + 2px)`;
      node.style.height=`calc(${100/lanes.length}% - 4px)`;
      if(lane.children[index]!==node)lane.insertBefore(node,lane.children[index]??null);
    });
    lane.classList.toggle('fp-empty',!items.length);
    if(focus)blocks.get(focus)?.node.focus({preventScroll:true});
  }
  setZoom(1);set();
  return {set,setTime,drawScale,destroy:()=>observer.disconnect()};
}

/** Native editor supplies model frames, audio, clips and all mutations. */
export function mountFaceProUI({host=document.body,presets,initial={},onAction}){
  const el=document.createElement('dialog');
  el.id='faceProStudio';el.setAttribute('aria-labelledby','faceProTitle');
  el.innerHTML=markup(presets.length);host.append(el);
  const $=selector=>el.querySelector(selector),all=selector=>[...el.querySelectorAll(selector)];
  const field=key=>$('[data-fp="'+key+'"]'),canvas=field('canvas');
  const cards=new Map(),cardCanvases=new Map(),fields=new Map(),labels=new Map(presets.map(p=>[p.id,p.label]));
  const state={preset:presets[0].id,intensity:.8,duration:2,entry:.3,exit:.3};
  const getState=()=>({...state});
  const emit=(name,payload=getState())=>onAction?.(name,payload);
  let context={available:true},supports={},selected=null,step=1,playing,comparing=false;
  const timeline=initTimeline($,field,emit,()=>context);
  function status(message=''){
    const node=field('status');node.textContent=message;node.title=message;
  }
  function setDraftDestination(label=''){field('dest').textContent=label}
  function setModel(label){field('model').textContent=label||'Alan'}
  function syncActions(){
    const available=context.available!==false;
    const support=supports[state.preset],missing=support?.missing;
    const disabled=support?.enabled===false;
    const locked=context.clipId!=null&&!available;
    field('createActor').hidden=available||locked;
    field('insert').hidden=!available&&!locked;
    field('removeSegment').hidden=!available||selected==null;
    field('updateSegment').hidden=!available||selected==null;
    for(const key of ['insert','updateSegment'])field(key).disabled=disabled||locked;
    const reason=locked?'此片段不可编辑，请检查轨道锁定或静音状态':disabled?'模型不支持此表情，请选择其他表情':missing?.length?`仅使用可用形变，缺少 ${missing.length} 个通道`:'';
    field('support').textContent=reason;field('support').hidden=!reason;
    field('draftTarget').textContent=disabled||locked?reason:field('actor').textContent;
    field('draftTarget').classList.toggle('fp-unavailable',disabled||locked);
    field('support').title=Array.isArray(missing)?missing.join('、'):'';
  }
  function setContext(ctx={}){
    context={available:true,...ctx};
    field('actor').textContent=context.available||context.clipId!=null?(context.label||'Alan'):'尚未选择 Alan 片段';
    field('actor').title=field('actor').textContent;
    if(context.clipId!=null)el.dataset.clipId=String(context.clipId);
    else delete el.dataset.clipId;
    syncActions();
  }
  function setDraftMode(id=null){selected=id;syncActions()}
  function setSupports(next={}){
    supports=next instanceof Map?Object.fromEntries(next):next;
    for(const [id,node] of cards){
      const {enabled,missing=[]}=supports[id]??{};
      const badge=node.querySelector('small');
      badge.textContent=enabled===false?'不可用':missing.length?'部分':'';
      badge.hidden=!badge.textContent;
      node.classList.toggle('fp-unavailable',enabled===false);
      node.title=labels.get(id)+(badge.hidden?'':' · '+badge.textContent)+(missing.length?' · 缺少 '+missing.join('、'):'');
    }
    syncActions();
  }
  function setState(patch={}){
    if(labels.has(patch.preset))state.preset=patch.preset;
    for(const [key,,,min,max] of controls){
      if(Number.isFinite(patch[key]))state[key]=clamp(patch[key],min,max);
    }
    const sum=state.entry+state.exit;
    if(sum>state.duration){
      state.entry*=state.duration/sum;
      state.exit=state.duration-state.entry;
    }
    for(const [id,node] of cards)pressed(node,id===state.preset);
    for(const [key,{range,number}] of fields){
      setRange(range,state[key]);
      number.value=state[key].toFixed(key==='intensity'||Number(state[key].toFixed(1))!==state[key]?2:1);
    }
    field('presetLabel').textContent=labels.get(state.preset);
    field('summary').textContent=`${Math.round(state.intensity*100)}% · ${Number(state.duration.toFixed(2))} 秒`;
    field('draftLabel').textContent=labels.get(state.preset)+' · '+field('summary').textContent;
    // Cubic control points reproduce the engine's smoothstep fades exactly.
    const y=54-state.intensity*50,a=300*state.entry/state.duration,b=300*state.exit/state.duration;
    const d=`M0 54 C${a/3} 54 ${2*a/3} ${y} ${a} ${y} H${300-b} C${300-2*b/3} ${y} ${300-b/3} 54 300 54`;
    field('line').setAttribute('d',d);field('fill').setAttribute('d',d+' Z');
    syncActions();
  }
  function change(patch){setState(patch);emit('change')}
  for(const {id,label} of presets){
    const node=document.createElement('button');
    node.type='button';node.dataset.fpPreset=id;node.setAttribute('aria-label',label);
    node.innerHTML=`<canvas width="180" height="180" aria-hidden="true"></canvas><span></span><small hidden></small><i>${icon('check')}</i>`;
    node.querySelector('span').textContent=label;
    node.onclick=()=>change({preset:id});
    cards.set(id,node);cardCanvases.set(id,node.querySelector('canvas'));$('.fp-grid').append(node);
  }
  for(const [key] of controls){
    const range=field(key),number=$('[data-fp-number="'+key+'"]');
    fields.set(key,{range,number});
    range.oninput=()=>change({[key]:range.valueAsNumber});
    number.onchange=()=>{if(Number.isFinite(number.valueAsNumber))change({[key]:number.valueAsNumber});else setState()};
    number.onkeydown=e=>{if(e.key==='Enter')number.blur()};
  }
  function setTimeline(data={}){
    timeline.set(data);setDraftMode(data.segments?.find(s=>s.selected)?.id??null);
  }
  const seek=field('seek'),clock=field('clock');
  function setPlayback({time=0,duration=state.duration,playing:next=playing??false}={}){
    if(playing!==next){
      playing=next;
      changeButton(field('play'),playing?'pause':'play',playing?'暂停预览':'播放预览',playing);
    }
    const sec=clamp(time,0,duration),stamp=`${timecode(sec)} / ${timecode(duration)}`;
    if(stamp!==clock.textContent)clock.textContent=stamp;
    if(Number(seek.max)!==duration)seek.max=duration;
    setRange(seek,sec);timeline.setTime(sec,playing);
  }
  let comparisonVersion='V9';
  function setReviewAvailability({split=false,reference=false,version='V9'}={}){
    comparisonVersion=['V10','V11.2'].includes(version)?version:'V9';
    const control=field('split');
    control.hidden=!split;field('reference').hidden=!reference;
    control.querySelector('span').textContent=comparisonVersion+' 对比';
    control.setAttribute('aria-label','同步对比 '+comparisonVersion+' 和当前模型');
    control.title=control.getAttribute('aria-label');
    field('splitStatus').textContent='正在加载 '+comparisonVersion+'…';
    $('#faceProBaseline').setAttribute('aria-label','Alan '+comparisonVersion+' 同步三维对照，拖动可同时转动两侧人物');
  }
  function setReview(kind,mode){
    const active=mode==='on',pending=mode==='loading',node=field(kind);
    pressed(node,active);node.setAttribute('aria-busy',String(pending));
    if(kind==='split'){
      el.classList.toggle('fp-split',active||pending);
      $('#faceProBaseline').hidden=!(active||pending);
      field('splitStatus').hidden=!pending;
      setCompare(comparing);
    }else if(kind==='reference'){
      if(active){
        if(el.classList.contains('fp-expanded'))expand(false);
        setStep(1);
      }
      const returnFocus=$('.fp-reference').contains(document.activeElement);
      $('.fp-reference').hidden=!active;$('.fp-grid').hidden=active;
      if(!active)enlargeReference(false);
      if(returnFocus&&!active&&el.open)field('reference').focus({preventScroll:true});
    }
  }
  function enlargeReference(active){
    if(el.classList.contains('fp-reference-open')===active)return;
    el.classList.toggle('fp-reference-open',active);
    for(const section of all('.fp-top,.fp-nav,.fp-steps,.fp-hero,.fp-catalog>.fp-shelf,.fp-adjust,.fp-shortcuts,.fp-actions,.fp-timeline'))section.inert=active;
    changeButton(field('enlargeReference'),active?'restore':'expand',active?'缩小参考图':'放大参考图',active);
    if(el.open&&active)field('enlargeReference').focus({preventScroll:true});
  }
  function setCompare(value){
    comparing=!!value;pressed(field('compare'),comparing);
    field('compare').querySelector('span').textContent=comparing?'看修改后':'对照';
    field('live').textContent=el.classList.contains('fp-split')?(comparing?comparisonVersion+' · 修改前':'Alan '+comparisonVersion):(comparing?'修改前':'实时预览');
    field('live').classList.toggle('fp-before',comparing);
  }
  function setStep(value){
    step=clamp(value,1,3);el.dataset.step=String(step);
    for(const node of all('[data-fp-step]'))pressed(node,Number(node.dataset.fpStep)===step);
    const label=step===1?'下一步：调整强度':'下一步：添加到时间轴';
    field('next').querySelector('span').textContent=label;
    field('next').setAttribute('aria-label',label);field('next').title=label;
    $('.fp-controls').scrollTop=0;
  }
  function expand(active){
    el.classList.toggle('fp-expanded',active);
    changeButton(field('expand'),active?'restore':'expand',active?'退出放大':'放大预览',active);
    for(const other of all('.fp-top,.fp-nav,.fp-steps,.fp-catalog,.fp-adjust,.fp-shortcuts,.fp-actions,.fp-timeline'))other.inert=active;
    if(el.open)field('expand').focus({preventScroll:true});
  }
  for(const key of ['close','motions','voice','assets','ai','keys','advanced','annotate','undo','redo','play','export','resetView','insert','createActor','showcase']){
    field(key).onclick=()=>emit(key);
  }
  field('angle').onchange=e=>emit('angle',{angle:e.target.value});
  field('focus').onchange=e=>emit('focus',{focus:e.target.value});
  field('resetView').addEventListener('click',()=>{field('angle').value='auto';field('focus').value='face'});
  field('split').onclick=()=>emit('split');
  field('reference').onclick=field('closeReference').onclick=()=>emit('reference');
  field('enlargeReference').onclick=()=>enlargeReference(!el.classList.contains('fp-reference-open'));
  field('compare').onclick=()=>{setCompare(!comparing);emit('compare',{active:comparing})};
  field('updateSegment').onclick=()=>{if(selected!=null)emit('updateSegment',{id:selected,...getState()})};
  field('removeSegment').onclick=()=>{if(selected!=null)emit('removeSegment',{id:selected})};
  field('zoomIn').onclick=()=>emit('zoom',{delta:1});
  field('zoomOut').onclick=()=>emit('zoom',{delta:-1});
  field('expand').onclick=()=>expand(!el.classList.contains('fp-expanded'));
  seek.oninput=()=>emit('seek',{time:seek.valueAsNumber});
  field('next').onclick=()=>{
    if(!$('.fp-reference').hidden)emit('reference');
    setStep(step+1);
  };
  for(const node of all('[data-fp-step]'))node.onclick=()=>{
    if(!$('.fp-reference').hidden)emit('reference');
    setStep(Number(node.dataset.fpStep));
    const target=step===1?cards.get(state.preset):step===2?field('intensity'):field(context.available?'insert':'createActor');
    target.focus({preventScroll:true});
  };
  initCamera(canvas,emit);initCamera($('#faceProBaseline'),emit);
  el.onkeydown=e=>{
    e.stopPropagation();
    if(el.classList.contains('fp-reference-open'))return;
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'&&!e.target.closest('input')){
      e.preventDefault();emit(e.shiftKey?'redo':'undo');
    }
  };
  el.oncancel=e=>{
    e.preventDefault();
    if(el.classList.contains('fp-reference-open'))enlargeReference(false);
    else if(el.classList.contains('fp-expanded'))expand(false);
    else if(!$('.fp-reference').hidden)emit('reference');
    else emit('close');
  };
  function open(){
    if(el.open)return;
    field('angle').value='auto';field('focus').value='face';
    setStep(1);el.showModal();el.scrollTop=0;timeline.drawScale();
    cards.get(state.preset)?.focus({preventScroll:true});
  }
  function close(){if(el.open){el.close();expand(false)}}
  function destroy(){close();timeline.destroy();el.remove()}
  setStep(1);setState(initial);setContext();setPlayback();setCompare(false);
  setReviewAvailability();setReview('reference','off');setReview('split','off');
  status('选择表情后，调整强度和时长，再添加到时间轴。');
  return {el,canvas,cardCanvases,getState,setState,setTimeline,setPlayback,setContext,setDraftDestination,setDraftMode,setModel,setSupports,setCompare,setReviewAvailability,setReview,status,open,close,destroy};
}
