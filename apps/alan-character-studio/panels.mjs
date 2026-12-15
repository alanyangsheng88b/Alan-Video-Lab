import {Vector3} from 'three'
import {EXPRESSIONS,POSES,MOTIONS,FACE_CONTROLS,SLOTS,JOINTS,TARGETS} from '../../packages/alan-character-core/index.mjs'
import {icon} from './icons.mjs'
export const qualityNames={low:'轻量',medium:'均衡',closeup:'特写候选',v112:'历史对照'}
const angleNames={front:'正面',quarter:'45°',side:'侧面',back:'背面'}
const titles={model:['官方角色','模型属性'],wardrobe:['服装与配件','穿搭方案'],face:['表情库','表情强度'],motion:['姿势与动作','动作属性'],render:['相机视角','灯光与渲染'],assets:['本机资产','导出与复用']}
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
function remove(item,id){
 const copy={...item};delete copy[id];return copy
}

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
  const box=div('rig')
  const opts=Object.fromEntries(JOINTS.filter(j=>actor.bones.has(j)).map(j=>[j,partNames[j]||j]))
  box.append(btn(rig?'隐藏骨骼':'显示骨骼',()=>ui.setRig(!rig),'pose','wide',rig),
   select('关节',opts,joint,v=>ui.setRig(true,v)))
  if(rig)box.append(note('在模型上点选关节，拖动任意轴微调角度。'))
  const rotation=[...(s.bones[joint]||[0,0,0])]
  for(const [i,axis] of ['X','Y','Z'].entries())box.append(slider(axis+' 轴旋转',-180,180,1,rotation[i]*180/Math.PI,v=>{
   rotation[i]=v*Math.PI/180;keyEdit({bones:{...s.bones,[joint]:rotation}},true)
  },v=>Math.round(v)+'°'))
  box.append(btn('复位关节',()=>keyEdit({bones:remove(s.bones,joint)}),'reset','wide'))
  if(TARGETS.includes(joint)&&actor.bones.has(joint)){
   const pos=s.targets[joint]||actor.root.worldToLocal(actor.bones.get(joint).getWorldPosition(new Vector3())).toArray()
   box.append(title('IK · '+(partNames[joint]||joint)),note('目标位置（米），以角色脚下为原点。'))
   const arr=[...pos]
   for(const [i,a] of ['X','Y','Z'].entries())box.append(slider(a+' 目标',i===1?-.2:-1,1.4,.005,arr[i],v=>{
    arr[i]=v;keyEdit({targets:{...s.targets,[joint]:arr}},true)
   },digits))
   if(s.targets[joint])box.append(btn('解除目标',()=>keyEdit({targets:remove(s.targets,joint)}),'reset','wide'))
  }
  return box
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
  if(mobile)L.append(next('下一步 · 换装','wardrobe'))
  const data=div('metrics')
  data.append(row('三角面',pretty(model.triangles)),row('骨骼',String(model.bones)),row('表情通道',String(model.morphs)),row('材质 / 纹理',model.materials+' / '+model.textures))
  R.append(data,title('模型表面'),slider('粗糙度',.1,2,.01,s.material.roughness,v=>apply({material:{roughness:v}},{live:true})),
   sections('骨骼与 IK',[rigEdit()]),
   sections('版本校验',[row('角色版本',model.version),row('坐标系','Y 向上 · Z 向前'),note('模型 SHA-256'),txt('code',model.sha256)]),
   title('开始创作'),next('搭配服装','wardrobe'),btn('尝试表情',()=>selectTab('face'),'face','wide'),
   btn('预览动作',()=>selectTab('motion'),'motion','wide'))
 }
 if(tab==='wardrobe'){
  L.append(note('点眼睛显示或隐藏单件，切换原色和工作室材质。'))
  for(const {id,label} of SLOTS){
   const n=div('garment'),value=s.wardrobe[id],show=value!==false
   const visible=btn(label,()=>change(()=>actor.setWardrobe({[id]:!show})),id,'toggle',show)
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
   const b=btn(label,()=>keyEdit({expression:id,expressionBlend:null}),null,'card',s.expression===id)
   b.dataset.expression=id
   const img=image(150);b.prepend(img);grid.append(b);thumb(img,'front',true,id)
  }
  L.append(grid,save('expression','保存表情'))
  R.append(slider('强度',0,1,.01,s.intensity,v=>keyEdit({intensity:v},true)))
  if(!s.keyframes.length){
   R.append(select('混合表情',{'':'不混合',...fromList(EXPRESSIONS)},s.expressionBlend?.id||'',v=>change(()=>actor.setExpressionBlend(v||null,.45))))
   if(s.expressionBlend)R.append(slider('混合强度',0,1,.01,s.expressionBlend.intensity,v=>apply({expressionBlend:{...s.expressionBlend,intensity:v}},{live:true})))
  }else R.append(note('关键帧已启用，表情在相邻帧间混合。'))
  const gaze=[...s.gaze]
  R.append(title('视线方向'))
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
  for(const {id,label} of display){
   const b=btn(label,()=>change(()=>motion?actor.playMotion(id,{fade:.24}):actor.setPose(id)),motion?'play':'pose','',motion?s.motion===id:!s.motion&&s.pose===id)
   b.dataset[activity]=id;catalog.append(b)
  }
  L.append(catalog)
  R.append(save(activity,motion?'保存动作':'保存姿势'))
  if(s.motion)R.append(btn('停止并恢复姿势',()=>change(()=>actor.stopMotion()),'reset','wide'))
  R.append(slider('播放速度',.25,2,.05,s.speed,v=>apply({speed:v},{live:true}),v=>digits(v)+'×'))
  if(['walk','approach','pause'].includes(s.motion))R.append(slider('步幅',.65,1.2,.01,s.stride,v=>apply({stride:v},{live:true})))
  R.append(sections('骨骼与 IK',[rigEdit()]),title('关键帧 · '+s.keyframes.length),note('点击「打帧」保存表情、视线和骨骼。移动播放头后再调整，可自动添加新帧。'))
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
  L.append(btn('另存为新版本',()=>saveAs(),'save','wide emphasis'),btn('导入 GLB / 方案',ui.pick,'publish','wide'),
   note('支持已校验的 Alan 原始模型、本工作室导出的 GLB 和 JSON 方案。'),title('已保存 · '+ui.presets.length),presets())
  R.append(btn('导出完整角色 GLB',()=>ui.exportGLB(false),'download','wide emphasis'),
   note('包含角色、骨骼、面部形变和当前表演。'),
   btn('导出骨骼动画 GLB',()=>ui.exportGLB(true),'motion','wide'),
   btn('发布包 ZIP',ui.pack,'assets','wide'),
   note('内含角色、独立动作和 SHA-256 清单。解压后导入 GLB。'),
   btn('导出方案 JSON',()=>ui.saveJSON(ui.snapshot(),'Alan-project'),'save','wide'),
   btn('导出资产清单',()=>ui.saveJSON(manifest,'Alan-manifest'),'download','wide'),
   note('下载仅供本人授权使用。方案与清单不包含模型，需在获授权的应用中打开。'),
   title('带到其他应用'),
   link('Video Lab · 入轨','/examples/?app=video',true),
   link('AirHarp · 节奏演奏','/examples/?app=airharp',true),
   link('IoT · 设备助手','/examples/?app=iot',true),
   link('下载 SDK · 1.0.0','/downloads/alan-character-sdk-1.0.0.tgz'),
   sections('已验证示例',[link('挥手 · 完整角色','/private/examples/Alan-greet.glb'),link('挥手 · 骨骼动作','/private/examples/Alan-greet-motion.glb')]),
   sections('版本与兼容性',[row('角色版本',model.version),row('文件格式','glTF 2.0 · GLB'),row('SDK','1.x · Three.js r170'),note('模型 SHA-256'),txt('code',model.sha256)]))
 }
 for(const [i,el] of [L,R].entries()){
  for(const d of el.querySelectorAll('details'))if(keep[i][1].includes(d.dataset.section))d.open=true
  el.scrollTop=keep[i][0]
 }
}
