import {inVideo} from './video-entry.mjs'
import {updateClip} from '../../packages/alan-character-timeline/index.mjs'
import {visemePanel} from './viseme.mjs'
import {EXPRESSIONS,POSES,MOTIONS,FACE_CONTROLS,SLOTS,TARGETS} from '../../packages/alan-character-core/index.mjs'
import {icon} from './icons.mjs'
export const qualityNames={low:'轻量',medium:'均衡',closeup:'特写候选',v112:'历史对照'}
const angleNames={front:'正面',quarter:'45°',side:'侧面',back:'背面'}
const titles={rig:['骨架与姿势','关节属性'],model:['官方角色','模型属性'],wardrobe:['服装与配件','穿搭方案'],face:['表情库','表情强度'],motion:['姿势与动作','动作属性'],render:['相机视角','灯光与渲染'],assets:['本机资产','导出与复用']}
const partNames={Head:'头部',Hips:'骨盆',LeftHand:'左手',RightHand:'右手',LeftFoot:'左脚',RightFoot:'右脚'}
const txt=(tag,message,cls='')=>{const n=document.createElement(tag);n.className=cls;if(message)n.textContent=message;return n}
const div=cls=>txt('div','',cls)
const title=t=>txt('h3',t)
const note=t=>txt('p',t)
const percentage=v=>Math.round(v*100)+'%'
const digits=v=>v.toFixed(2)
const pretty=n=>n.toLocaleString('en-US')
function btn(text,click,svg,cls='',active){
 const node=txt('button','',cls)
 if(svg)node.append(icon(svg))
 if(text)node.append(txt('span',text))
 if(active!==undefined)node.setAttribute('aria-pressed',String(!!active))
 node.onclick=click;return node
}
function link(text,href,copy=false){
 const a=txt('a',text,'link');a.href=href;if(copy)a.dataset.bridge='';a.append(icon('arrow'));return a
}
function select(name,options,value,cb){
 const n=txt('label',name,'line'),control=document.createElement('select')
 for(const [key,label] of Object.entries(options))control.add(new Option(label,key))
 control.value=value;control.onchange=()=>cb(control.value)
 n.append(control);return n
}
function row(label,value){const n=txt('div',label,'datum');n.append(txt('strong',value));return n}
function tabs(items,value,switcher){
 const n=div('seg')
 for(const [k,title] of Object.entries(items))n.append(btn(title,()=>switcher(k),null,'',k===value))
 return n
}
function sections(label,items,active=false){
 const d=document.createElement('details');d.open=active;d.dataset.section=label
 d.append(txt('summary',label),...items);return d
}
function fromList(list){return Object.fromEntries(list.map(i=>[i.id,i.label]))}
function image(size=192){const c=document.createElement('canvas');c.width=c.height=size;c.setAttribute('aria-hidden','true');return c}

export function panels(ui){
 const {library:L,inspector:R,actor,manifest,light,tab,joint,rig,group,activity,s,raw,apply,change,
  selectTab,thumb,lights,saveAs,notice,drawer}=ui
 const model=manifest.models[s.quality],mobile=ui.isPhone
 const keep=[L,R].map(n=>[n.scrollTop,n.dataset.tab===tab?[...n.querySelectorAll('details[open]')].map(d=>d.dataset.section):[]])
 L.dataset.tab=R.dataset.tab=tab
 L.replaceChildren(txt('h2',titles[tab][0]));R.replaceChildren(txt('h2',titles[tab][1]))
 const save=(kind,text)=>btn(text,()=>saveAs(kind),'save','wide')
 const next=(text,v)=>btn(text,()=>selectTab(v),'arrow','wide next')
 const slider=(label,min,max,step,value,cb,format=percentage)=>{
  const el=txt('label',label,'slider'),out=txt('output',format(value)),inp=document.createElement('input')
  Object.assign(inp,{type:'range',min,max,step,value});inp.setAttribute('aria-label',label)
  inp.oninput=()=>{ui.liveStart();out.textContent=format(+inp.value);cb(+inp.value)}
  inp.onchange=ui.liveEnd;inp.onblur=ui.liveEnd
  el.append(out,inp);return el
 }
 const keyEdit=(patch,live=false)=>apply(patch,{live,keyed:true})
 function presets(kind){
  const list=ui.presets.filter(p=>!kind||kind===p.kind),holder=div('saved')
  for(const p of list){
   const n=div('saved-item')
   const rec=btn(p.name,()=>ui.recall(p),null,'name')
   rec.prepend(txt('small',ui.kindNames[p.kind]+' · '+qualityNames[p.state.quality]))
   const down=btn('',()=>ui.saveJSON(p,'Alan-'+p.kind),'download'),del=btn('',()=>ui.forget(p),'cross')
   down.setAttribute('aria-label','导出 '+p.name);del.setAttribute('aria-label','删除 '+p.name)
   n.append(rec,down,del);holder.append(n)
  }
  if(!list.length)holder.append(note(kind?'当前浏览器还没有已保存的预设。':'点击「存方案」，这里将保留每次保存的独立版本。'))
  return holder
 }
 function rigEdit(){
  const box=div('rig'),data=actor.getRig(),record=data.joints.find(j=>j.name===joint)
  if(!record)return box
  const opts=Object.fromEntries(data.joints.map(j=>[j.name,partNames[j.name]||j.name]))
  const c=data.constraints[joint],rotation=[...(s.bones[joint]||[0,0,0])]
  const degree=n=>Math.round(n*180/Math.PI),meter=n=>n.toFixed(3)+' m'
  function live(fn){
   actor.pause()
   try{fn();ui.schedule()}catch(err){notice(err.message,true)}
  }
  box.append(btn(rig?'隐藏骨骼':'显示骨骼',()=>ui.setRig(!rig),'pose','wide',rig),
   select('关节',opts,joint,v=>ui.setRig(true,v)))
  const pinned=ui.locks.bones.includes(joint)
  box.append(btn(pinned?'允许导演调整此关节':'锁定关节 · 禁止导演修改',()=>ui.toggleLock('bones',joint),'lock','wide',pinned),
   btn('继续到 AI 导演',()=>selectTab('director'),'director','wide'))
  if(rig)box.append(note('点选画布关节，拖动 X / Y / Z 旋转。拖十字移动目标，拖 P 调肘膝方向。'))
  if(c?.target){
   const out=txt('p',(!c.reachable||c.limited||c.poleLimited?'已达约束限制':c.grounded?'脚底接触地面':'目标已锁定')+' · 偏差 '+(c.error*1000).toFixed(1)+' mm','constraint')
   if(!c.reachable||c.limited||c.poleLimited)out.classList.add('warning')
   box.append(out)
  }
  const part=joint.startsWith('Left')?'Left':joint.startsWith('Right')?'Right':null
  const poleId=part+(joint.endsWith('Hand')?'ArmPole':'LegPole')
  if(TARGETS.includes(joint)){
   const arr=[...(s.targets[joint]||record.position)]
   if(joint==='Head'&&!s.targets.Head)arr[2]+=.8
   box.append(title(joint==='Head'?'头部注视点':'IK · 角色坐标'))
   for(const [i,a] of ['X','Y','Z'].entries())box.append(slider(a+' 目标',i===1?-.25:-1.6,1.6,.002,arr[i],v=>{
    arr[i]=v;live(()=>actor.setTarget(joint,arr.slice()))
   },meter))
   if(joint.endsWith('Foot'))box.append(btn('脚底贴地',()=>change(()=>actor.setTarget(joint,[arr[0],c.floor,arr[2]])),'check','wide'))
   if(s.targets[joint])box.append(btn('解除目标',()=>change(()=>actor.setTarget(joint,null)),'reset','wide'))
   if(c){
    const pole=[...c.pole],lines=['X','Y','Z'].map((a,i)=>slider(a+' 方向点',-2,2,.002,pole[i],v=>{
     pole[i]=v;live(()=>actor.setPole(joint,pole.slice()))
    },meter))
    if(s.targets[poleId])lines.push(btn('复位方向',()=>change(()=>actor.setPole(joint,null)),'reset','wide'))
    box.append(sections(joint.endsWith('Hand')?'手肘方向 · Pole':'膝盖方向 · Pole',lines))
   }
  }
  if(part&&joint.includes('Hand')){
   const grip=(label,digit)=>slider(label,0,1,.01,ui.gripValue(part,digit),v=>live(()=>{
    actor.setGrip(part,v,digit)
   }))
   box.append(title(part==='Left'?'左手控制':'右手控制'),grip('整手抓握'),
    sections('独立手指',Object.entries({Thumb:'拇指',Index:'食指',Middle:'中指',Ring:'无名指',Pinky:'小指'}).map(([k,l])=>grip(l,k))))
  }
  if(!record.limits.some(([min,max])=>max>min)){
   box.append(note('这是骨骼末端标记。请选择上一级关节旋转。'))
   if(record.parent)box.append(btn('选择上一级关节',()=>ui.setRig(true,record.parent),'pose','wide'))
   return box
  }
  box.append(title('FK · 局部旋转'))
  for(const [i,axis] of ['X','Y','Z'].entries()){
   const [min,max]=record.limits[i]
   if(max-min<.001)continue
   box.append(slider(axis+' 轴旋转',Math.ceil(min*180/Math.PI),Math.floor(max*180/Math.PI),1,degree(rotation[i]),v=>{
    rotation[i]=v*Math.PI/180;live(()=>actor.setBone(joint,rotation.slice()))
   },v=>Math.round(v)+'°'))
  }
  box.append(btn('复位关节',()=>change(()=>actor.setBone(joint,null)),'reset','wide'))
  if(TARGETS.includes(joint)||/(ForeArm|Leg)$/.test(joint)&&!joint.endsWith('UpLeg')){
   const nudge=div('nudge')
   for(const [i,a] of ['X','Y','Z'].entries())for(const sign of [-1,1]){
    const b=btn(a+(sign>0?'＋':'−'),()=>change(()=>actor.translateJoint(joint,[0,1,2].map(k=>k===i ? .005*sign : 0),'local')))
    b.title='沿局部 '+a+' 轴移动 '+(sign*5)+' 毫米';nudge.append(b)
   }
   box.append(sections('局部移动 · 5 mm',[nudge]))
  }
  return box
 }
 if(tab==='rig'){
  const data=actor.getRig(),opts=div('seg rig-presets')
  for(const [k,v] of Object.entries({default:'默认',T:'T 姿',A:'A 姿'}))opts.append(btn(v,()=>change(()=>actor.resetPose(k))))
  const quick=div('quick-joints')
  for(const [k,v] of Object.entries(partNames))quick.append(btn(v,()=>ui.setRig(true,k),null,'',joint===k))
  const tree=div('tree')
  const order=(parent,depth=0)=>{
   for(const record of data.joints.filter(j=>j.parent===parent)){
    const {name}=record,b=btn(partNames[name]||name,()=>ui.setRig(true,name),null,'',joint===name)
    b.title=name;b.dataset.joint=name;b.style.setProperty('--depth',Math.min(8,depth))
    tree.append(b);order(name,depth+1)
   }
  }
  for(const root of new Set(data.joints.map(j=>j.parent).filter(p=>!data.joints.some(j=>j.name===p))))order(root)
  const search=document.createElement('input')
  search.type='search';search.placeholder='查找关节 · 例如 Hand';search.setAttribute('aria-label','查找关节')
  search.value=ui.search
  const filter=()=>{
   ui.filter(search.value)
   for(const b of tree.children)b.hidden=!(b.dataset.joint+b.textContent).toLowerCase().includes(search.value.toLowerCase().trim())
  }
  search.oninput=filter;filter()
  const actions=div('pose-actions'),paste=btn('粘贴',ui.pastePose,'paste')
  paste.disabled=!ui.hasPose
  actions.append(btn('镜像',()=>change(()=>actor.mirrorPose()),'mirror'),btn('复制',ui.copyPose,'copy'),paste)
  L.append(opts,actions,save('pose','保存姿势'),quick,title('骨骼层级 · '+data.joints.length),search,tree)
  R.append(rigEdit(),sections('我的姿势',[presets('pose')]))
  if(mobile)L.append(btn('调整关节',()=>drawer('inspector'),'adjust','wide'))
 }
 if(tab==='model'){
  const hero=div('avatar'),portrait=image(300),stamp=txt('span','已校验','stamp')
  stamp.prepend(icon('check'));hero.append(portrait,stamp)
  const info=div('identity');info.append(txt('strong','Alan'),txt('span',s.quality==='v112'?'V11.2':'V11.3 · G4'))
  L.append(hero,info,title('模型精度'))
  thumb(portrait,'quarter')
  for(const [k,en] of Object.entries({low:'LOW',medium:'MEDIUM',closeup:'CLOSE-UP'})){
   const m=manifest.models[k]
   const b=btn(qualityNames[k],()=>ui.switchLOD(k),null,'tier',s.quality===k)
   b.dataset.quality=k;b.append(txt('small',en),txt('em',(m.bytes/1e6).toFixed(1)+' MB'))
   L.append(b)
  }
  L.append(btn(s.quality==='v112'?'返回 V11.3':'对照 V11.2',()=>ui.switchLOD(s.quality==='v112'?ui.lastQuality:'v112'),'history','wide',s.quality==='v112'))
  if(s.quality==='closeup')L.append(note('特写候选用于检查细节，尚未达到正式 Ultra 标准。'))
  L.append(link('移动版候选 · 画质对比','/lod/'))
  if(mobile)L.append(next('下一步 · 换装','wardrobe'))
  const data=div('metrics')
  data.append(row('三角面',pretty(model.triangles)),row('骨骼',String(model.bones)),row('表情通道',String(model.morphs)),row('材质 / 纹理',model.materials+' / '+model.textures))
  R.append(data,title('模型表面'),slider('粗糙度',.1,2,.01,s.material.roughness,v=>keyEdit({material:{roughness:v}},true)),
   btn('编辑骨骼 · IK / FK',()=>selectTab('rig'),'pose','wide'),
   sections('版本校验',[row('角色版本',model.version),row('坐标系','Y 向上 · Z 向前'),note('模型 SHA-256'),txt('code',model.sha256)]),
   title('开始创作'),next('搭配服装','wardrobe'),btn('尝试表情',()=>selectTab('face'),'face','wide'),
   btn('预览动作',()=>selectTab('motion'),'motion','wide'))
 }
 if(tab==='wardrobe'){
  L.append(link('服装物理 · 试穿当前工程','?studio=cloth&take=draft'))
  L.append(note('点眼睛显示或隐藏单件，切换原色和工作室材质。'))
  for(const {id,label} of SLOTS){
   const n=div('garment'),value=s.wardrobe[id],show=value!==false
   const visible=btn(label,()=>ui.manual({op:'wardrobe.set',wardrobe:{[id]:!show}},'换装 · '+label),id,'toggle',show)
   visible.append(icon(show?'eye':'off'));visible.dataset.slot=id
   n.append(visible)
   if(show)n.append(tabs({base:'原色',studio:'工作室'},value==='studio'?'studio':'base',v=>change(()=>actor.setWardrobe({[id]:v==='base'?true:'studio'}))))
   L.append(n)
  }
  L.append(save('wardrobe','保存穿搭'))
  const original=()=>Object.fromEntries(SLOTS.map(k=>[k.id,true]))
  R.append(btn('经典装束',()=>change(()=>actor.setWardrobe(original())),'wardrobe','wide'),
   btn('无帽造型',()=>change(()=>actor.setWardrobe({...original(),cap:false})),'cap','wide'),
   btn('工作室配色',()=>change(()=>actor.setWardrobe(Object.fromEntries(SLOTS.map(k=>[k.id,'studio'])))),'render','wide'),
   title('我的搭配'),presets('wardrobe'),next('下一步 · 表情','face'))
 }
 if(tab==='face'){
  const grid=div('gallery')
  for(const {id,label} of EXPRESSIONS){
   const b=btn(label,()=>ui.manual({op:'face.expression',id,intensity:s.intensity},'表情 · '+label),null,'card',s.expression===id)
   b.dataset.expression=id
   const img=image(150);b.prepend(img);grid.append(b);thumb(img,'front',true,id)
  }
  L.append(grid,save('expression','保存表情'))
  R.append(slider('强度',0,1,.01,s.intensity,v=>keyEdit({intensity:v},true)))
  if(!s.keyframes.length){
   R.append(select('混合表情',{'':'不混合',...fromList(EXPRESSIONS)},s.expressionBlend?.id||'',v=>keyEdit({expressionBlend:v?{id:v,intensity:.45}:null})))
   if(s.expressionBlend)R.append(slider('混合强度',0,1,.01,s.expressionBlend.intensity,v=>keyEdit({expressionBlend:{...s.expressionBlend,intensity:v}},true)))
  }else R.append(note('关键帧已启用，表情在相邻帧间混合。'))
  const gaze=[...s.gaze]
  R.append(visemePanel(ui),title('视线方向'))
  for(const [i,dir] of ['左右','上下'].entries())R.append(slider(dir,-1,1,.01,gaze[i],v=>{gaze[i]=v;keyEdit({gaze},true)}))
  const controls={...s.faceControls}
  const control=(id,label)=>slider(label,0,1,.01,controls[id]||0,v=>{controls[id]=v;keyEdit({faceControls:controls},true)})
  R.append(title('面部细调'),control('jawOpen','下颌开合'),
   btn('恢复默认视线与五官',()=>keyEdit({gaze:[0,0],faceControls:{}}),'reset','wide'))
  const groups=[['眼睛与眼睑',/^eye/],['眉毛与脸颊',/^(brow|cheek|nose)/],['唇部与下颌',/^(jaw|mouth|tongue)/]]
  for(const [name,re] of groups)R.append(sections(name,FACE_CONTROLS.filter(c=>re.test(c.id)&&c.id!=='jawOpen').map(c=>control(c.id,c.label))))
  R.append(sections('已存表情',[presets('expression')]),next('下一步 · 动作','motion'))
 }
 if(tab==='motion'){
  const motion=activity==='motion',list=motion?MOTIONS:POSES
  L.append(tabs({motion:'动作 '+MOTIONS.length,pose:'姿势 '+POSES.length},activity,ui.chooseActivity))
  const groups=Object.fromEntries(list.map(r=>[r.group,r.group]))
  L.append(select('分类',{'':'全部',...groups},group,ui.chooseGroup))
  const picks=motion?['explain','walk','greet','point','pivot','chip']:['present','welcome','attention','locate','consider','board']
  const display=group?list.filter(r=>r.group===group):[...picks.map(k=>list.find(r=>r.id===k)),...list.filter(r=>!picks.includes(r.id))]
  const catalog=div('catalog')
  const owner=s.motionLayers?.filter(layer=>layer.clipId).at(-1)?.clipId
  const active=owner&&raw.timeline?.clips.find(clip=>clip.id===owner)
  function chooseRecipe(id,label){
   if(!active)return motion?change(()=>actor.playMotion(id,{fade:.24})):ui.manual({op:'pose.preset',id},'姿势 · '+label)
   if(!motion){
    notice('当前位置由动作片段控制。请移到片段外选择姿势，或先调整片段。')
    return
   }
   if(active.motion!==id&&!confirm('当前时间由动作片段控制。将此片段替换为「'+label+'」？'))return
   const timeline=updateClip(raw.timeline,active.id,{motion:id})
   apply({timeline,playing:true,time:active.start})
  }
  for(const {id,label} of display){
   const b=btn(label,()=>chooseRecipe(id,label),motion?'play':'pose','',motion?s.motion===id:!s.motion&&s.pose===id)
   b.dataset[activity]=id;catalog.append(b)
  }
  L.append(catalog)
  R.append(save(activity,motion?'保存动作':'保存姿势'))
  if(active)R.append(note('当前片段：'+fromList(MOTIONS)[active.motion]+'。在时间轴选中片段，点「参数」调整。'))
  else if(s.motion)R.append(btn('停止并恢复姿势',()=>change(()=>actor.stopMotion()),'reset','wide'))
  R.append(slider('播放速度',.25,2,.05,s.speed,v=>apply({speed:v},{live:true}),v=>digits(v)+'×'))
  if(['walk','approach','pause'].includes(s.motion))R.append(slider('步幅',.65,1.2,.01,s.stride,v=>keyEdit({stride:v},true)))
  R.append(btn('编辑骨骼 · IK / FK',()=>selectTab('rig'),'pose','wide'),title('动画时间轴'),
   btn('打开六轨编辑',ui.openSequence,'tracks','wide'),note('点轨道旁的菱形打帧。拖动关键帧或片段，双击片段编辑循环、速度和淡入淡出。'))
  if(s.keyframes.length)R.append(title('基础关键帧 · '+s.keyframes.length))
  for(const k of raw.keyframes){
   const r=div('saved-item')
   const del=btn('',()=>apply({keyframes:raw.keyframes.filter(v=>v.time!==k.time)}),'cross')
   del.setAttribute('aria-label','删除 '+k.time+' 秒关键帧')
   r.append(btn(k.time.toFixed(2)+' s · '+fromList(EXPRESSIONS)[k.expression],()=>ui.seek(k.time),'key','name'),del)
   R.append(r)
  }
  R.append(sections('我的预设',[presets(activity)]),next('下一步 · 渲染','render'))
 }
 if(tab==='render'){
  const shots=div('gallery views')
  for(const [id,label] of Object.entries(angleNames)){
   const b=btn(label,()=>ui.focus(id,false),null,'card')
   const img=image();b.prepend(img);shots.append(b);thumb(img,id,false)
  }
  L.append(shots,btn('面部特写',()=>ui.focus('front',true),'face','wide'),btn('截取高清 PNG',ui.screenshot,'capture','wide'))
  R.append(title('布光方案'),tabs({studio:'摄影棚',soft:'暖柔光',film:'电影感'},light.preset,v=>lights({preset:v})),
   slider('曝光',.4,1.6,.01,light.exposure,v=>lights({exposure:v},true),digits),
   btn('接触阴影',()=>lights({shadow:!light.shadow}),light.shadow?'check':'render','wide',light.shadow),title('背景'))
  const bg=div('swatches')
  for(const [k,title] of Object.entries({studio:'雾蓝',slate:'深海',paper:'柔白',transparent:'透明'})){
   const b=btn(title,()=>lights({background:k}),null,'',light.background===k)
   const sw=div('swatch');sw.dataset.bg=k;b.prepend(sw);bg.append(b)
  }
  R.append(bg,note('透明背景导出 PNG 时会保留透明通道。仅导出角色时不包含灯光与背景。'),next('下一步 · 导出','assets'))
 }
 if(tab==='assets'){
  L.append(btn('另存为新版本',()=>saveAs(),'save','wide emphasis'),btn('导入 GLB / ZIP / 工程',ui.pick,'publish','wide'),
   note('导入已授权的原模型、角色或动画 GLB、工作室 ZIP 和可编辑 JSON 工程。'),title('已保存 · '+ui.presets.length),presets())
  const zip=btn('下载离线包 ZIP',ui.pack,'assets','wide emphasis');zip.id='release-zip'
  const version=txt('input');version.type='text';version.value=ui.releaseVersion;version.maxLength=40
  version.id='release-version';version.setAttribute('aria-label','发布版本');version.oninput=()=>ui.setVersion(version.value)
  const line=txt('label','发布版本','line');line.append(version)
  R.append(btn('导出方案 JSON',()=>ui.saveJSON(ui.snapshot(),'Alan-project'),'save','wide'),
   note('保留分轨、道具、锁定和协作记录。外部声音文件请另存。'),
   title('个人离线包'),line,zip,note('含所选原模型，未加密。仅限授权使用。服装变化需用配套 SDK 播放。'),
   btn('导出完整角色 GLB',()=>ui.exportGLB(false),'download','wide emphasis'),
   note('包含角色、骨骼、形变、当前表演和场景道具。'),
   btn('导出骨骼动画 GLB',()=>ui.exportGLB(true),'motion','wide'),
   note('GLB 烘焙当前穿搭及表演，不包含动态换装。'),
   btn('导出资产清单',()=>ui.saveJSON(manifest,'Alan-manifest'),'download','wide'),
   note('下载仅供本人授权使用。方案与清单不包含模型，需在获授权的应用中打开。'),
   link('在独立播放器验证 ZIP','/portable/'),title('带到其他应用'),
   link('Video Lab · 入轨','/examples/?app=video',true),
   link('AirHarp · 节奏演奏','/examples/?app=airharp',true),
   link('IoT · 设备助手','/examples/?app=iot',true),
   ...(inVideo?[link('返回视频剪辑','/?studio=editor')]:[link('下载 SDK · 1.1.0','/downloads/alan-character-sdk-1.1.0.tgz'),
   sections('已验证示例',[link('挥手 · 完整角色','/private/examples/Alan-greet.glb'),link('挥手 · 骨骼动作','/private/examples/Alan-greet-motion.glb')])]),
   sections('版本与兼容性',[row('角色版本',model.version),row('文件格式','glTF 2.0 · GLB'),row('SDK','1.x · Three.js r170'),note('模型 SHA-256'),txt('code',model.sha256)]))
 }
 for(const [i,el] of [L,R].entries()){
  for(const d of el.querySelectorAll('details'))if(keep[i][1].includes(d.dataset.section))d.open=true
  el.scrollTop=keep[i][0]
 }
}
