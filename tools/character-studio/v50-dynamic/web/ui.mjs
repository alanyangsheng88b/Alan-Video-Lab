import {defaults,render} from './scene.mjs';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const stages=[
 ['人物重建','样件与视图','查看正面、侧面和背面。此阶段只展示几何样件，不接收图片或推断背面。'],
 ['高斯编辑','外观层参数','查看三角面绑定的合成高斯。可调整显示大小和透明度，不提供训练、修补或逐点删除。'],
 ['骨骼绑定','绑定与形变检查','播放或拖动下方时间轴，观察骨架示意和表面高斯是否同步。此样件不是 Alan 65 骨架。'],
 ['面部表演','基础面部控制','同一组控制同时影响网格和绑定高斯。仅实现下面四项；不代表 ARKit 52 或口型验收。'],
 ['服装编辑','部件对比','可切换上衣和胸针显示。样件尚无布料碰撞、褶皱或材质模拟。'],
 ['数字演员','动作检查','三段程序化动作可编辑播放进度并导出状态。尚未接入 Alan Video Lab、动捕或语音。']
];
const key='alan-character-v50-synthetic-1', s={...defaults};let tab=1, playing=false, prev=0, raf=0, status='', drag;
try{const v=JSON.parse(localStorage.getItem(key));if(v?.version===1){for(const k of Object.keys(defaults)){const a=defaults[k],b=v.state?.[k];if(typeof b===typeof a&&typeof a!=='number')s[k]=b;else if(typeof a==='number'&&Number.isFinite(b))s[k]=Math.max(k==='yaw'?-360:k==='pitch'?-55:k==='gaze'?-1:0,Math.min(k==='yaw'?360:k==='pitch'?55:k==='zoom'?2:k==='radius'?2:1,b));}
 if(!['mesh','splat','hybrid','bind'].includes(s.mode))s.mode='hybrid';if(!['walk','wave','squat'].includes(s.clip))s.clip='walk';if(!Number.isInteger(v.tab)||!stages[v.tab])throw Error();tab=v.tab;
}}catch{}
const canvas=$('#view'),ctx=canvas.getContext('2d',{alpha:false});
function draw(now){
 raf=0;
 if(playing){if(prev)s.time=(s.time+Math.min(.1,(now-prev)/1000)/2.3)%1;prev=now;raf=requestAnimationFrame(draw);}
 const rect=canvas.getBoundingClientRect(), dpr=Math.min(1.5,devicePixelRatio);
 const w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);if(!ctx||w<2||h<2)return;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const r=render(ctx,w,h,s,tab===3);
 const tick=s.time.toFixed(3);
 $('#time').value=tick;$('#counter').value=tick;
 $('#metrics').textContent=`绑定面 ${r.count.toLocaleString('zh-CN')} · 退化剔除 ${r.culled} · ${s.mode==="hybrid" ? "遮挡跳过 "+ r.occluded +" · " : ""}机位 ${Math.round(s.yaw)}° · 形变校验 ${r.checksum.toFixed(3)}`;
 canvas.dataset.frame=tick;canvas.dataset.pose=r.checksum;canvas.dataset.mode=s.mode;
}
function request(){if(!raf)raf=requestAnimationFrame(draw)}
const label=n=>n.toFixed(2);
function range(name,k,min,max,step){
 const wrap=document.createElement('div');wrap.className='field';
 const l=document.createElement('label'), output=document.createElement('output');l.htmlFor=k;l.append(name,output);output.value=label(s[k]);
 const i=document.createElement('input');i.type='range';i.id=k;i.min=min;i.max=max;i.step=step;i.value=s[k];
 i.oninput=()=>{s[k]=Number(i.value);output.value=label(s[k]);request()};wrap.append(l,i);$('#fields').append(wrap);
}
function button(name,action,on){
 const b=document.createElement('button');b.type='button';b.textContent=name;if(on!==undefined)b.setAttribute('aria-pressed',String(on));b.onclick=action;
 const w=document.createElement('div');w.className='field';w.append(b);$('#fields').append(w);
}
function actions(){
 $('#title').textContent=stages[tab][0];$('#inspector').textContent=stages[tab][1];$('#annotation').textContent=stages[tab][2];$('#fields').replaceChildren();
 $$('#nav button').forEach((b,i)=>b.setAttribute('aria-pressed',i===tab));
 $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',s.mode===b.dataset.mode));
 if(tab===0)range('镜头放大','zoom',.5,2,.01);
 if(tab===1){range('高斯不透明度','opacity',0,.98,.01);range('外观半径','radius',.4,2,.01)}
 if(tab===2){button('显示骨架示意',()=>setMode('bind'),s.mode==='bind');range('镜头放大','zoom',.5,2,.01)}
 if(tab===3){range('微笑','smile',0,1,.01);range('下颌开合','jaw',0,1,.01);range('水平视线','gaze',-1,1,.01);range('闭眼程度','blink',0,1,.01)}
 if(tab===4)for(const [name,k] of [['显示上衣','garment'],['显示胸针','pin']])button(name,()=>{s[k]=!s[k];actions();request();},s[k]);
 if(tab===5){const w=document.createElement('div');w.className='field';const l=document.createElement('label');l.htmlFor='clip';l.textContent='程序化动作';const d=document.createElement('select');d.id='clip';for(const [k,n] of [['walk','迈步'],['wave','挥手'],['squat','屈伸']])d.add(new Option(n,k));d.value=s.clip;d.onchange=()=>{s.clip=d.value;request()};w.append(l,d);$('#fields').append(w)}
 request();
}
function setMode(m){s.mode=m;actions()}
stages.forEach(([n],i)=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{tab=i;actions()};$('#nav').append(b)});
$$('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$$('[data-yaw]').forEach(b=>b.onclick=()=>{s.yaw=Number(b.dataset.yaw);s.pitch=0;request()});
$('#time').oninput=e=>{s.time=Number(e.target.value);request()};
$('#play').onclick=e=>{playing=!playing;prev=0;e.target.textContent=playing?'暂停':'播放';e.target.setAttribute('aria-pressed',playing);request()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)$('#play').click()});
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
canvas.onpointermove=e=>{if(!drag||!canvas.hasPointerCapture(e.pointerId))return;s.yaw=(s.yaw+(e.clientX-drag[0])*.5)%360;s.pitch=Math.max(-55,Math.min(55,s.pitch+(e.clientY-drag[1])*.38));drag=[e.clientX,e.clientY];request()};
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null};
canvas.addEventListener('wheel',e=>{e.preventDefault();s.zoom=Math.max(.5,Math.min(2,s.zoom*Math.exp(-e.deltaY*.001)));request()},{passive:false});
const doc=()=>({version:1,asset:'alan-v50-procedural-01',provenance:'synthetic',tab,state:{...s}});
$('#save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify(doc()));status='已保存到此浏览器';}catch{status='浏览器禁止保存；可导出 JSON'}$('#status').textContent=status};
$('#export').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(doc(),null,2)],{type:'application/json'}));a.href=url;a.download='alan-v50-synthetic-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('#status').textContent='已发起导出（实验状态 JSON，非人物资产）'};
new ResizeObserver(request).observe(canvas);actions();
