const storeKey='alpha4-prototype-scene';
const saved=JSON.parse(localStorage.getItem(storeKey)||'null');
let scene=saved||{tab:'表情',pose:'站立',action:'讲解',cap:'戴帽',face:'平静',power:.6,frame:363,locked:false,scene:'电子实验室',motion:'RC 波形',sound:65}, draft=null, mode='人物', sub='表情', ab=false, portrait=false,past=[],future=[];
const q=s=>document.querySelector(s), clone=o=>({...o}), update=(m)=>{q('#status').textContent=m; draw()}, write=()=>localStorage.setItem(storeKey,JSON.stringify(scene));
function commit(next){past.push(clone(scene));future=[];scene=next;write()}
function face(s){return '<svg aria-label="示意角色" viewBox="0 0 180 165" role="img"><circle cx="90" cy="76" r="54" fill="#f4c3a6"/>'+(s.cap==='戴帽'?'<path d="M35 54 Q52 3 98 15 Q141 16 145 52 L121 58 Z" fill="#243049"/>':'<path d="M37 60 Q44 12 92 18 Q133 20 143 55 Q115 43 99 53 L87 34 L64 58Z" fill="#392c29"/>')+'<path d="M55 62h26v13H55zm44 0h26v13H99z" fill="none" stroke="#3e638a" stroke-width="4"/><circle cx="67" cy="68" r="3"/><circle cx="111" cy="68" r="3"/><path d="M70 94 Q90 '+(s.face==='微笑'?Math.round(95+28*s.power):96)+' 111 94" fill="none" stroke="#85494c" stroke-width="4"/><path d="M37 164 Q43 125 90 124 Q137 125 143 164Z" fill="#7eb9dc"/></svg>'}
function draw(){
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
 const d=draft||scene;const tabs={表情:['平静','微笑'],姿势:['站立','双手展示'],动作:['讲解','挥手'],服装:['戴帽','脱帽']};const keys={表情:'face',姿势:'pose',动作:'action',服装:'cap'};
 let stage='',tools='';
 if(mode==='人物'){
  stage='<div class="renders">'+(ab?'<div>原稿'+face(scene)+'</div>':'')+'<div>'+(ab?'候选':'Alan · 当前视图')+face(d)+'</div></div><p class="note">矢量示意 · '+d.pose+' / '+d.action+' · '+(portrait?'9:16':'16:9')+'</p><button data-do="ratio">切换画幅</button>';
  tools='<div class="tabs">'+Object.keys(tabs).map(x=>'<button data-tab="'+x+'" aria-pressed="'+(x===sub)+'">'+x+'</button>').join('')+'</div><h2>'+sub+'预设</h2><div class="actions">'+tabs[sub].map(x=>'<button class="card" data-preset="'+x+'" aria-pressed="'+(x===d[keys[sub]])+'">'+x+'</button>').join('')+'</div>'+(sub==='表情'?'<p><label>表情强度 <output id="strength">'+Math.round(d.power*100)+'%</output><input id="power" type="range" min="0" max="100" value="'+Math.round(d.power*100)+'"></label></p>':'')+'<div class="actions"><button data-do="compare" aria-pressed="'+ab+'">同机位对照</button><button data-do="discard" '+(!draft?'disabled':'')+'>取消草稿</button><button class="primary" data-do="apply" '+(!draft||scene.locked?'disabled':'')+'>应用到当前片段</button></div><p class="note">'+(scene.locked?'片段已锁定，请到剪辑解锁。':draft?'草稿 · 尚未写入工程':'已与当前片段同步')+'</p>';
 }else if(mode==='剪辑'){
  stage='<h2>RC 充放电 · 工程预览</h2>'+face(scene)+'<p>'+scene.scene+' · '+scene.motion+' · 旁白 '+scene.sound+'%</p>';
  tools='<h2>片段属性</h2><p>'+scene.face+' · '+scene.action+' · '+scene.cap+'</p><div class="actions"><button data-do="lock">'+(scene.locked?'解锁片段':'锁定片段')+'</button><button data-do="undo" '+(!past.length?'disabled':'')+'>撤销</button><button data-do="redo" '+(!future.length?'disabled':'')+'>重做</button></div>';
 }else{
  const k={场景:'scene',动效:'motion',声音:'sound'}[mode],opts={scene:['电子实验室','录影棚'],motion:['RC 波形','动态标题'],sound:[35,65,90]}[k];stage='<h2>'+mode+' · 独立预览</h2><p>'+scene[k]+(k==='sound'?'%':'')+'</p><svg viewBox="0 0 300 100" aria-label="试验波形"><path d="M0 75 C46 75 67 14 116 20 S195 75 300 25" fill="none" stroke="#53e1ef" stroke-width="3"/></svg>';tools='<h2>'+mode+'设置</h2>'+opts.map(x=>'<button data-key="'+k+'" data-option="'+x+'">'+x+(k==='sound'?'%':'')+'</button>').join(' ');
 }
 q('#app').innerHTML='<div class="context"><h1>'+mode+'工作台</h1><span>RC 充放电 · 片段 A · 帧 <output id="frameLabel">'+scene.frame+'</output></span></div><div class="work"><section class="stage">'+stage+'</section><section class="panel profile">'+tools+'</section></div>'+(mode==='剪辑'?'<section class="timeline"><label>时间轴（0–899 帧）<input id="frame" type="range" min="0" max="899" value="'+scene.frame+'"></label>'+['人物','科学画面','字幕','人声','音乐'].map(x=>'<div class="track"><span>'+x+'</span><output>RC · '+x+'</output></div>').join('')+'</section>':'');
}
document.body.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const x=b.dataset;
 if(x.view){mode=x.view;draw();return}if(x.tab){sub=x.tab;draw();return}if(x.preset){draft={...(draft||scene),[{表情:'face',姿势:'pose',动作:'action',服装:'cap'}[sub]]:x.preset};update('已预览，应用前不写入片段');return}
 if(x.key){commit({...scene,[x.key]:x.key==='sound'?Number(x.option):x.option});update('已同步到共享工程');return}
 if(x.do==='compare'){ab=!ab;draw()}if(x.do==='ratio'){portrait=!portrait;draw()}if(x.do==='discard'){draft=null;update('草稿已取消')}
 if(x.do==='apply'&&draft&&!scene.locked){const {face,pose,action,cap,power}=draft;commit({...scene,face,pose,action,cap,power});draft=null;update('已应用到片段 · 可撤销')}
 if(x.do==='lock'){commit({...scene,locked:!scene.locked});draw()}
 if(x.do==='undo'&&past.length){future.push(scene);scene=past.pop();write();update('已撤销')}
 if(x.do==='redo'&&future.length){past.push(scene);scene=future.pop();write();update('已重做')}
});
document.body.addEventListener('input',e=>{if(e.target.id==='power'){draft={...(draft||scene),power:+e.target.value/100};q('#strength').textContent=e.target.value+'%';const views=document.querySelectorAll('.renders>div');views[views.length-1].querySelector('svg').outerHTML=face(draft)}if(e.target.id==='frame'){scene.frame=+e.target.value;q('#frameLabel').textContent=scene.frame;write()}});
document.body.addEventListener('change',e=>{if(e.target.id==='power'){draw();q('#power')?.focus()}});
draw();
