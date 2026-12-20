import {drawMotion,motionLayer,motionTemplate,sampleMotionLayer} from './alan-motion.mjs';
import {editableMotionExamples,motionNames} from './motion-studio-project.mjs';
import {prepareMotionText} from './native-motion-fonts.js';
import {isMotionTextLayer} from './motion-layer-title.mjs';
import './native-motion-studio.css';

const el=(tag,label)=>{const n=document.createElement(tag);if(label!=null)n.textContent=label;return n}
const btn=(label,click)=>{const b=el('button',label);b.type='button';b.onclick=click;return b}
const opts=(values)=>values.map(v=>Array.isArray(v)?new Option(...v):new Option(v,v));
const short=(v)=>Number(v.toFixed(3));
const animProps=['x','y','scale','rotation','opacity','intensity'];
export function installNativeMotionShelf(host,actions){
 const box=el('details');box.id='motionShelf';box.append(el('summary','✦ 原生动效'));
 const grid=el('div');grid.className='motion-presets';
 const orientation=el('select');orientation.id='motionOrientation';orientation.setAttribute('aria-label','模板画幅');
 orientation.append(...opts([['横屏 16:9','landscape'],['竖屏 9:16','portrait']]));
 const layout=el('div');layout.className='motion-row';layout.append(orientation);
 const overlay=el('input');overlay.type='checkbox';overlay.id='motionOverlay';const label=el('label','叠在当前画面');label.prepend(overlay);layout.append(label);
 const featured=btn('加入 Alan × CAD 混合示例',()=>actions.insert('unified',orientation.value,false));
 featured.dataset.motionFeatured='unified';featured.className='motion-featured';
 const count=el('small','横屏、竖屏各 5 个可编辑示例，均加入当前时间轴。');
 box.append(el('small','点选加入播放头，或拖入「原生动效」轨道。新工程会采用示例画幅；混合示例会适配已有横竖屏工程。'),layout,featured,count,grid);
 let lastCanvas=null,seq=0;
 const templates=new Map();
 for(const kind of ['type','ui','science','cinema','blank','mixed']){
  const b=btn(motionNames[kind],()=>actions.insert(kind,orientation.value,overlay.checked));b.dataset.nativeMotion=kind;
  if(!['blank','mixed'].includes(kind)){
   const cv=el('canvas');cv.width=224;cv.height=126;cv.setAttribute('aria-hidden','true');b.prepend(cv);
   templates.set(kind,cv);const paint=(t)=>{const g=cv.getContext('2d');g.clearRect(0,0,cv.width,cv.height);drawMotion(g,motionTemplate(kind,orientation.value),t,cv.width,cv.height)};
   b.onpointerenter=b.onfocus=()=>{lastCanvas=cv;const order=++seq,started=performance.now();if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const tick=at=>{if(order!==seq||!box.open||lastCanvas!==cv)return;paint((at-started)/1000%6);requestAnimationFrame(tick)};requestAnimationFrame(tick)};
   b.onpointerleave=b.onblur=()=>{if(lastCanvas===cv){lastCanvas=null;seq++;paint(2.7)}};
  }
  const desc=el('small',editableMotionExamples.find(x=>x.kind===kind)?.description??'从头添加图层');
  b.append(desc);
  b.draggable=true;b.ondragstart=e=>e.dataTransfer.setData('text/plain','nativeMotion:'+kind+','+orientation.value+','+Number(overlay.checked));grid.append(b);
 }
 const redraw=async()=>{if(!box.open)return;const format=orientation.value;
 for(const b of grid.children){
  const item=editableMotionExamples.find(x=>x.kind===b.dataset.nativeMotion&&x.orientation===format);
  if(item)b.dataset.motionExample=item.id;
 }
 try{for(const [kind,cv] of templates){const portrait=format==='portrait';const motion=motionTemplate(kind,format);await prepareMotionText(motion);if(format!==orientation.value||!box.open)return;cv.width=portrait?126:224;cv.height=portrait?224:126;cv.style.aspectRatio=portrait?'9/16':'16/9';drawMotion(cv.getContext('2d'),motion,2.7,cv.width,cv.height)}}catch(e){actions.notice(e.message)}};
 orientation.onchange=box.ontoggle=redraw;
 host.before(box);
 return box;
}
const selections=new Map();
export function pickNativeMotionLayer(clip){
 const layers=clip?.ir?.motion?.layers??[];
 return layers.find(l=>l.id===selections.get(clip.id))??
  layers.find(isMotionTextLayer)??layers[0];
}
export function selectNativeMotionLayer(clip,layerId){
 if(!clip.ir.motion.layers.some(l=>l.id===layerId))throw Error('图层已变化，请重新选择。');
 selections.set(clip.id,layerId);
}
export function renderNativeMotionInspector(host,clip,api){
 const panel=el('section');panel.id='motionInspector';panel.append(el('h4','原生动效 · 图层与关键帧'));
 const m=clip.ir.motion,d=clip.ir.duration,layers=m.layers,selected=pickNativeMotionLayer(clip);
 const locked=api.blocked;
 const error=(e)=>api.notice(e.message??String(e));
 const commit=fn=>{try{if(locked)throw Error('请先解锁动效轨道');const ir=structuredClone(clip.ir);fn(ir.motion);api.commit(ir)}catch(e){error(e)}};
 const update=fn=>commit(raw=>fn(raw.layers.find(l=>l.id===selected.id),raw.layers));
 const row=()=>{const r=el('div');r.className='motion-row';panel.append(r);return r};
 const fields=(target)=>{const group=el('div');group.className='motion-fields';target.append(group);return group};
 function field(parent,label,key,initial,write,config={}){
  const l=el('label',label),f=el(config.options?'select':'input');f.dataset.motionField=key;f.disabled=locked;
  if(config.options)f.append(...opts(config.options));else {f.type=config.type??'number';for(const k of ['min','max','step','maxLength'])if(config[k]!==undefined)f[k]=config[k]}
  if(f.type==='checkbox')f.checked=!!initial;else f.value=initial??'';
  f.onchange=()=>{if(f.type==='number'&&!f.reportValidity())return;write(f.type==='checkbox'?f.checked:f.type==='number'?f.valueAsNumber:f.value);};
  l.append(f);parent.append(l);return f;
 }
 const track=fields(panel);
 field(track,'透明叠加','transparent',m.transparent,v=>commit(x=>x.transparent=v),{type:'checkbox'});
 field(track,'安全区预览','safeArea',m.safeArea,v=>commit(x=>x.safeArea=v),{min:0,max:.25,step:.01});
 const bar=row(),kind=el('select');kind.setAttribute('aria-label','新增图层类型');kind.append(...opts(['text','subtitle','shape','particles','type','ui','science','cinema','group'].map(k=>[motionNames[k],k])));
 const newId=()=> 'motion-'+crypto.randomUUID().slice(0,8);
 const append=()=>commit(raw=>{const l=motionLayer(kind.value,newId(),d);raw.layers.push(l);selections.set(clip.id,l.id)});
 const add=btn('＋ 图层',append);add.disabled=locked;bar.append(kind,add);
 const list=el('div');list.className='motion-layer-list';panel.append(list);
 for(const l of layers){
  const b=btn((l.parent?'↳ ': '')+(l.hidden?'隐藏 · ':'')+motionNames[l.kind]+' · '+(l.title||l.id),()=>{
   const target=panel.parentElement??host,scroller=target.closest('.assistant'),scroll=scroller?.scrollTop;
   selectNativeMotionLayer(clip,l.id);panel.remove();renderNativeMotionInspector(target,clip,api);
   if(scroller&&scroll!=null)scroller.scrollTop=scroll;
   target.querySelector('#motionInspector [aria-pressed="true"]')?.focus({preventScroll:true});
  });
  b.dataset.motionLayer=l.id;b.setAttribute('aria-pressed',String(l===selected));list.append(b);
 }
 if(!selected){panel.append(el('small','选择图层类型，再点「＋ 图层」。'));host.prepend(panel);return}
 const buttons=row();
 const duplicate=btn('复制图层',()=>update((l,a)=>{const copy={...structuredClone(l),id:newId()};a.splice(a.indexOf(l)+1,0,copy);selections.set(clip.id,copy.id)}));
 const remove=btn('删除图层',()=>update((l,a)=>{for(const x of a)if(x.parent===l.id)delete x.parent;a.splice(a.indexOf(l),1)}));
 const move=by=>update((l,a)=>{const i=a.indexOf(l),at=i+by;if(at>=0&&at<a.length){a.splice(i,1);a.splice(at,0,l)}});
 buttons.append(btn('往后放',()=>move(-1)),btn('往前放',()=>move(1)),duplicate,remove);
 for(const b of buttons.children)b.disabled=locked;
 const common=fields(panel);
 const edit=(key)=>v=>update(l=>l[key]=v);
 field(common,'标题','title',selected.title,title=>{
  try{api.commitTitle(selected.id,title)}catch(e){
   panel.querySelector('[data-motion-field=title]').value=selected.title;
   error(e);
  }
 },{type:'text',maxLength:100});
 if(!['group','shape','particles'].includes(selected.kind))field(common,'副标题','subtitle',selected.subtitle,edit('subtitle'),{type:'text',maxLength:120});
 if(selected.kind!=='group')field(common,'强调色','color',selected.color,edit('color'),{type:'color'});
 if(!['group','shape','particles'].includes(selected.kind))field(common,'字形（缺字时回退）','font',selected.font,edit('font'),{options:[['黑体','sans'],['等宽','mono'],['衬线','serif']]});
 if(selected.kind!=='group')field(common,'动画速度','speed',selected.speed,edit('speed'),{min:.1,max:4,step:.1});
 field(common,'强度','intensity',selected.intensity,edit('intensity'),{min:0,max:2,step:.05});
 if(selected.kind==='science')for(const [key,label,min,max,step] of [['resistance','电阻 Ω',1,1e7,1],['capacitance','电容 µF',.001,1e6,.001],['voltage','电压 V',.01,100,.01],['windowMs','时间窗 ms',.001,1e6,.001]])field(common,label,key,selected[key],edit(key),{min,max,step});
 if(['cinema','particles'].includes(selected.kind))field(common,'粒子数量','particleCount',selected.particleCount,edit('particleCount'),{min:1,max:500,step:1});
 if(selected.kind==='type')field(common,'逐字间隔 / 模板帧','characterGap',selected.characterGap,edit('characterGap'),{min:0,max:20,step:1});
 if(selected.kind==='ui'){
  field(common,'仪表名称','station',selected.station,edit('station'),{type:'text',maxLength:60});
  field(common,'采样率 kHz','sampleRate',selected.sampleRate,edit('sampleRate'),{min:1,max:768,step:1});
  field(common,'缓冲(samples)','buffer',selected.buffer,edit('buffer'),{min:1,max:65536,step:1});
 }
 if(selected.labels)for(const [i,v] of selected.labels.entries())field(common,'标签 '+(i+1),'label'+i,v,n=>update(l=>l.labels[i]=n),{type:'text',maxLength:selected.kind==='ui'?12:30});
 const advanced=el('details');advanced.open=api.advanced?.has(clip.id)??false;advanced.ontoggle=()=>{if(advanced.open)api.advanced?.add(clip.id);else api.advanced?.delete(clip.id)};
 advanced.append(el('summary','位置、时间、遮罩和关键帧'));panel.append(advanced);
 const more=fields(advanced);
 field(more,'隐藏图层','hidden',selected.hidden,edit('hidden'),{type:'checkbox'});
 const bounds={x:[-2,2,.01],y:[-2,2,.01],scale:[.02,5,.01],rotation:[-3600,3600,1],opacity:[0,1,.01],start:[0,d,.01],end:[0,d,.01],volume:[0,1,.05]};
 for(const [key,label] of [['x','X 位移'],['y','Y 位移'],['scale','缩放'],['rotation','旋转°'],['opacity','透明度'],['start','出现 s'],['end','结束 s'],['volume','节目音效音量']]){
  const [min,max,step]=bounds[key];field(more,label,key,selected[key],edit(key),{min,max,step});
 }
 field(more,'混合','blend',selected.blend,edit('blend'),{options:['source-over','screen','multiply','lighter','overlay']});
 field(more,'遮罩','mask',selected.mask,edit('mask'),{options:[['无','none'],['圆形','circle'],['擦出','wipe']]});
 if(selected.kind==='shape')field(more,'形状','shape',selected.shape,edit('shape'),{options:[['矩形','rect'],['圆形','circle'],['线条','line']]});
 const path=el('label','路径点（X,Y；每行一个）'),text=el('textarea');text.rows=2;text.maxLength=700;text.disabled=locked;text.value=(selected.path??[]).map(a=>a.join(',')).join('\n');
 text.onchange=()=>update(l=>{if(!text.value.trim())delete l.path;else l.path=text.value.trim().split('\n').map(s=>s.split(',').map(q=>Number(q.trim())))});
 path.append(text);more.append(path);
 if(selected.kind!=='group')field(more,'所属组','parent',selected.parent??'',v=>update(l=>{if(v)l.parent=v;else delete l.parent}),{options:[['无分组',''],...layers.filter(l=>l.kind==='group').map(l=>[l.title||l.id,l.id])]});
 const rail=el('div');rail.className='motion-key-rail';rail.setAttribute('aria-label','图层关键帧，可拖动');advanced.append(rail);
 const keys=selected.keys,kt=el('select');kt.setAttribute('aria-label','选择关键帧');
 for(const [i,k] of keys.entries()){
  kt.append(new Option(short(k.time)+' s',String(i)));
  const marker=btn('◆',()=>{kt.value=String(i);kt.onchange();api.seek(k.time)});marker.style.left=100*k.time/d+'%';marker.setAttribute('aria-label','关键帧 '+short(k.time)+'秒');marker.disabled=locked;rail.append(marker);
  let x=null;marker.onpointerdown=e=>{x=e.clientX;marker.setPointerCapture(e.pointerId)};
  marker.onpointercancel=()=>{x=null;marker.style.left=100*k.time/d+'%'};
  const timeAt=e=>{const r=rail.getBoundingClientRect();return Math.max(selected.start,Math.min(selected.end,Math.round((e.clientX-r.left)/r.width*d*api.fps)/api.fps))};
  marker.onpointermove=e=>{if(x!==null&&Math.abs(e.clientX-x)>3)marker.style.left=100*timeAt(e)/d+'%'};
  marker.onpointerup=e=>{if(x===null)return;const moved=Math.abs(e.clientX-x)>3;x=null;if(!moved)return;const at=timeAt(e);marker.style.left=100*k.time/d+'%';if(keys.some((p,j)=>j!==i&&p.time===at))return api.notice('此帧已有关键帧');update(l=>{l.keys[i].time=at;l.keys.sort((a,b)=>a.time-b.time)});api.seek(at)};
 }
 const keybar=el('div');keybar.className='motion-row';advanced.append(keybar);
 const record=btn('◆ 播放头记关键帧',()=>update(l=>{const at=api.localTime();if(at<l.start||at>l.end)throw Error('播放头不在图层时段内');
  const k={time:at,ease:'smooth',...Object.fromEntries(animProps.map(p=>[p,l[p]]))};
  l.keys=l.keys.filter(p=>p.time!==at).concat(k).sort((a,b)=>a.time-b.time);
 }));
 const discard=btn('删除关键帧',()=>update(l=>l.keys.splice(Number(kt.value),1)));
 record.disabled=locked;discard.disabled=locked||!keys.length;kt.disabled=!keys.length;
 keybar.append(record,kt,discard);
 const detail=fields(advanced),graph=el('canvas');graph.width=220;graph.height=75;graph.style.width='100%';graph.setAttribute('aria-label','实际透明度曲线');advanced.append(graph);
 const ctx=graph.getContext('2d');ctx.fillStyle='#091522';ctx.fillRect(0,0,220,75);ctx.strokeStyle='#80dcce';ctx.beginPath();for(let i=0;i<=220;i++){const v=sampleMotionLayer(selected,i*d/220);const y=70-65*v.opacity;i===0?ctx.moveTo(i,y):ctx.lineTo(i,y)}ctx.stroke();
 const show=()=>{detail.replaceChildren();if(!keys.length)return;const i=Number(kt.value),k=keys[i];
  const set=fn=>update(l=>fn(l.keys[i]));
  field(detail,'缓动','ease',k.ease,v=>set(x=>{x.ease=v;if(v==='bezier')x.bezier??=[.25,.1,.25,1];else delete x.bezier}),{options:[['线性','linear'],['平滑','smooth'],['保持','hold'],['贝塞尔','bezier'],['弹性','elastic']]});
  for(const p of animProps){const [min,max,step]=bounds[p]??[0,2,.05];field(detail,p,p,k[p]??selected[p],v=>set(x=>x[p]=v),{min,max,step})}
  if(k.ease==='bezier')for(const [j,v] of (k.bezier??[]).entries())field(detail,'控制点 '+(j+1),'bezier'+j,v,n=>set(x=>x.bezier[j]=n),{min:0,max:1,step:.01});
 };kt.onchange=show;show();
 const save=row();
 const store=btn('保存为模板 JSON',()=>api.save(clip.ir));save.append(store);
 host.prepend(panel);
}
