import {nativeMosfetPartTree} from './electronics-registry.mjs';
import {canonicalElectronicsEntry} from './electronics-assets.mjs';
import {qualityControl,viewNames,viewHint} from './cinematic-controls.js';
import {proStage,proControls,installProWorkspace} from './sculta-pro.js';
import {previewCamera} from './sculta-viewport.js';
import {createScultaStudio,catalog,examples} from './sculta-model.mjs';
import {serviceOrigin,requestFor,examplePath,obtainResult,verifyBundle,saveFile,decodeFile} from './sculta-access.mjs';
import {diagram} from './sculta-diagram.js';
import {installScultaImported} from './sculta-imported.js';
import './sculta-ui.css';

const by=id=>document.getElementById('sculta'+id);
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el};
const modes={assembled:'装配',section:'剖切',exploded:'爆炸',demo:'演示'};
const tabs={Params:'参数',Parts:'部件',Code:'源码',Chat:'AI 交接'};
const icons={
 engineering:'M4 5h16v14H4zM8 5v4m4-4v6m4-6v4M4 15h4m-4-3h2',
 cinematic:'M4 4l16 4-10 13zM4 4l9 9m7-5-7 5-3 8',
 hybrid:'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
 cad:'M12 3l9 5-9 5-9-5zM3 8v9l9 5 9-5V8m-9 5v9M16 3h5v2',
 assembled:'M12 3l9 5-9 5-9-5zM3 8v9l9 5 9-5V8m-9 5v9',
 section:'M4 4h8v16H4zM16 4h4v16h-4M4 10l6-6M4 16l8-8M6 20l6-6',
 exploded:'M12 2l8 4-8 4-8-4zM4 12l8 4 8-4m-16 6 8 4 8-4',
 demo:'M5 3h14v18H5zM9 8l6 4-6 4z',
 Params:'M3 5h5m4 0h9M3 12h12m4 0h2M3 19h5m4 0h9M8 3h4v4H8zM15 10h4v4h-4zM8 17h4v4H8z',
 Parts:'M3 3h7v6H3zM14 9h7v5h-7zM14 17h7v5h-7zM6 9v10h8M6 12h8',
 Code:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18',
 Chat:'M4 4h16v12H9l-5 4zM8 9h8m-8 3h4',
 Undo:'M9 4l-6 6 6 6M3 10h12a6 6 0 010 12',
 Redo:'M15 4l6 6-6 6M21 10H9a6 6 0 000 12',
 Close:'M6 6l12 12M6 18L18 6',
 check:'M4 12l5 5L20 6',
 file:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h4',
 cloud:'M7 18a5 5 0 010-10 6 6 0 0111 2 4 4 0 010 8M12 21V11m-4 4 4-4 4 4',
 timeline:'M3 5h18M5 9h14v5H5zM5 18h8m4-2v5m-3-2h6',
 eye:'M2 12q10-15 20 0-10 15-20 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 hidden:'M3 3l18 18M2 12q4-6 6-6m1 12q-5-2-7-6m10-7q7 1 10 7l-3 4',
 arrow:'M3 12h17m-6-6 6 6-6 6'
};
// The only formatted markup is constant. All model text and errors are text nodes.
const icon=name=>'<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
const button=(id,symbol,label)=>'<button type="button" id="sculta'+id+'">'+icon(symbol)+label+'</button>';
const strip=(list,kind)=>Object.entries(list).map(([id,label])=>'<button type="button" data-cad-'+kind+'="'+id+'">'+icon(id)+label+'</button>').join('');
const markup=[
 '<div class="cad-head"><strong id="scultaTitle">'+icon('cad')+'科学 CAD</strong><span>STUDIO PRO</span><button id="scultaPro" type="button">切到专业</button>',
 ...['Undo','Redo','Close'].map((id,i)=>'<button type="button" id="sculta'+id+'" title="'+['撤销 CAD 修改','重做 CAD 修改','关闭科学 CAD'][i]+'">'+icon(id)+'</button>'),
 '</div>',
 '<div id="scultaBody" data-check-width>',
 '<div class="cad-stage" data-check-width>',
 '<div class="cad-row"><strong id="scultaName"></strong><span id="scultaSourceLabel"></span></div>',
 '<div id="scultaViewport" aria-live="off"></div>',proStage,
 '<div id="scultaLook" hidden><div role="group" aria-label="模型视图" aria-describedby="scultaLookHint">',
 ...Object.entries(viewNames).map(([view,label])=>'<button type="button" data-sculta-view="'+view+'">'+icon(view)+label+'</button>'),
 '</div><small id="scultaLookHint" role="status"></small></div>',
 '<div id="scultaModes" class="cad-strip" role="group" aria-label="动画模式">'+strip(modes,'mode')+'</div>',
 '<div id="scultaSeekRow"><input id="scultaSeek" aria-label="预览动画进度" type="range" min="0" max="100"><output id="scultaTime" for="scultaSeek"></output></div>',
 '<small id="scultaCaption"></small>',
 '<div id="scultaExports" class="cad-row"></div>',
 '<details id="scultaService"><summary>'+icon('cloud')+'自定义模型 · 生成或导入</summary>',
 '<small id="scultaServiceText"></small>',
 '<div class="cad-row"><a id="scultaConnect" rel="noopener noreferrer" target="_blank" hidden>连接服务 ↗</a>',
 button('Generate','cloud','服务生成'),button('Request','file','下载参数'),button('Choose','file','导入结果'),
 '<input id="scultaImport" hidden type="file" accept=".json,application/json"></div>',
 '<small>本机模式：下载参数交给 Sculta 适配器，再导入相同参数的 result.json。不要上传工程文件。</small></details>',
 '</div>',
 '<div class="cad-editor" data-check-width>',proControls,
 '<div id="scultaPicks" role="group" aria-label="模型预设">',
 '<button type="button" id="scultaMosfet">TO-220</button><button type="button" id="scultaLong">长引脚 18 mm</button><button type="button" id="scultaFlange">五孔法兰</button></div>',
 '<div id="scultaTabs" class="cad-strip" role="group" aria-label="建模工具">'+strip(tabs,'tab')+'</div>',
 '<div id="scultaFields">',
 '<div id="scultaParams"><small id="scultaDescription"></small><button id="scultaEditRecipe" hidden>编辑草图与构造参数</button><div class="cad-row"><strong>尺寸 · mm</strong><span>教学示意，非制造图纸</span></div>',
 '<div id="scultaParameters"></div>',button('Propose','Params','审阅尺寸修改'),
 '<div id="scultaRules"><div class="cad-row"><label for="scultaPrompt">中文改尺寸</label><small>本地规则，不调用 AI</small></div>',
 '<div class="cad-query"><input id="scultaPrompt" maxlength="100" autocomplete="off">'+button('Suggest','arrow','提议')+'</div>',
 '<div id="scultaExamples"></div></div></div>',
 '<div id="scultaParts" hidden><strong>部件与布尔运算</strong><small>选中可高亮；显隐仅影响预览，不会删除部件。</small><div id="scultaPartList"></div><div id="scultaShape"></div></div>',
 '<div id="scultaCode" hidden><label for="scultaSource">参数化源码 · mm</label>',
 '<small id="scultaCodeInfo">仅能修改开头的数值声明。几何公式只读，不执行粘贴的代码。</small>',
 '<textarea rows="11" id="scultaSource" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="8192"></textarea>',
 '<div class="cad-row">'+button('CheckSource','check','验证源码')+button('ResetSource','Undo','还原')+button('SaveSource','file','下载已接受源码')+'</div></div>',
 '<div id="scultaChat" hidden><label for="scultaTarget">限定修改目标</label><select id="scultaTarget"></select>',
 '<small>手动发给 ChatGPT。只复制参数、目标和规则，不自动上传。</small>',
 '<textarea rows="4" id="scultaBrief" aria-label="CAD 任务 JSON" readonly spellcheck="false"></textarea>',
 button('Copy','file','复制任务'),
 '<label for="scultaPatch">粘贴返回的 JSON</label><textarea id="scultaPatch" maxlength="12000" rows="4" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>',
 button('Check','check','校验修改')+'</div></div>',
 '<section id="scultaReview" hidden aria-label="审阅 CAD 修改"><strong id="scultaReviewTitle">接受后更新参数</strong><small id="scultaAffected"></small>',
 '<div id="scultaDiff"></div><details id="scultaChanges" hidden><summary>核对构造参数</summary><pre></pre></details><small id="scultaReviewHint">这一步不修改时间轴。自定义尺寸需重新生成三维模型。</small></section>',
 '</div></div>',
 '<div class="cad-foot"><span id="scultaStatus" role="status"></span>',
 '<div class="cad-row">'+button('Cancel','Close','取消')+button('Reject','Close','拒绝')+button('Accept','check','接受修改')+button('Insert','timeline','追加到片尾')+'</div>',
 '</div>'
].join('');

export function installScultaUI({app,quick,main,insertElectronic,insertElectronicLesson,appendElectronic,canAppendElectronic}){
 // An insecure LAN context lacks the identity and digest primitives. Leave the editor usable.
 if(!globalThis.crypto?.randomUUID||!globalThis.crypto?.subtle){
  const help=node("small","科学 CAD 需要 HTTPS 或 localhost");
  quick.append(help);return;
 }
 const studio=createScultaStudio(),dialog=node('dialog');
 dialog.id='scultaDialog';dialog.setAttribute('aria-labelledby','scultaTitle');dialog.innerHTML=markup;
 document.body.append(dialog);
 quick.querySelector('.studio-section-heading').insertAdjacentHTML('beforeend',button('Open','cad','科学 CAD'));
 document.getElementById('cadGLBImport').insertAdjacentHTML('beforebegin',button('LibraryOpen','cad','科学 CAD 建模'));
 main.querySelector('.studio-preview-info').insertAdjacentHTML('afterbegin',button('Launch','cad','科学 CAD'));
 const connect=by('Connect');
 if(serviceOrigin){
  connect.hidden=false;connect.href=serviceOrigin+'/';
  by('ServiceText').textContent='仅将已接受的模型参数（含自由构造与部件 ID）交给独立建模服务，不发送工程或提示词。首次使用请先在新标签页登录。';
 }else{
  by('ServiceText').textContent='仅向本站的 Sculta 服务发送已接受的模型参数。未部署服务？使用预制示例或本机模式。';
 }
 const all=selector=>[...dialog.querySelectorAll(selector)];
 const status=(message,error=false)=>{
  by('Status').textContent=message;by('Status').classList.toggle('cad-error',error);
 };
 const run=fn=>async()=>{try{await fn()}catch(e){status(e.message,true)}};
 const click=(name,action)=>by(name).onclick=run(action);
 const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
 let state=studio.read(),pending=null,asset=null,display=null,sourceName='',job=null,insertBusy=false;
 let workspace,selection=null,replacement=null;
 let view='hybrid',mode='assembled',progress=0,highlight=null,tab='Params';
 const hidden=new Set();
 const scene=()=>window.alanScultaScene;
 const draft=()=>by('Source').value!==state.source||all('[data-cad-param]').some(el=>el.valueAsNumber!==state.model.parameters[el.dataset.cadParam]);
 // A slight three-quarter angle exposes TO-220 thickness and chamfers.
 // Preview-only orbit: do not alter the clip camera, dimensions or export.
 const home=()=>state.model.template==='mosfet'?{yaw:.31,pitch:.15,zoom:1.06}:{yaw:0,pitch:0,zoom:1};
 const camera=previewCamera({by,home,canMove:()=>!imported.isOpen()&&!!asset&&dialog.open&&!pending&&!replacement&&!insertBusy&&!job?.loading,render:()=>render()});
 const imported=installScultaImported({by,dialog,node,status,insert:insertElectronic,lesson:insertElectronicLesson,append:appendElectronic,canAppend:canAppendElectronic,
  back:()=>{
   if(imported.busy())return;
   imported.close();fill();sync();workspace.choose('Browse');resume();
   by('LibrarySearch').focus({preventScroll:true});
  },
  done:()=>{
   dialog.close();main.scrollIntoView({block:'start'});
   document.getElementById('play').focus({preventScroll:true});
  }
 });
 const length=()=>mode==='demo'?12:8;
 const timeLabel=()=>by('Time').textContent=(progress*length()).toFixed(1)+' / '+length()+' s';
 function sync(){
  const reviewing=!!(pending||replacement),busy=!!job||insertBusy,mesh=!!asset&&!reviewing;
  by('Tour').hidden=app.dataset.sampleState!=='ready'||reviewing;
  by('Orbit').hidden=!mesh;
  const canChoose=mesh&&!!scene()?.setView;
  by('Look').hidden=!canChoose;
  const hint=viewHint(view,state.model.template);
  if(by('LookHint').textContent!==hint)by('LookHint').textContent=hint;
  for(const button of all('[data-sculta-view]')){
   pressed(button,button.dataset.scultaView===view);
   button.disabled=!!job?.loading;
  }
  if(by('Quality')){
   by('Quality').parentElement.hidden=!mesh;
   by('Quality').disabled=!!job?.loading;
  }
  by('OrbitHint').hidden=!mesh;
  by('Viewport').classList.toggle('can-orbit',mesh);
  by('Viewport').tabIndex=mesh?0:-1;
  by('Viewport').title=mesh?'拖动画面或按方向键旋转，仅影响预览':'';
  by('Selected').hidden=!selection||reviewing;
  if(selection){
   by('SelectedName').textContent='时间轴已选 · '+(catalog[selection.template]?.name||'自由建模')+
    (selection.view?' · '+viewNames[selection.view]:'');
   by('Update').disabled=busy||!mesh||draft()||state.model.template!==selection.template;
   by('LoadSelected').disabled=busy;
  }
  by('ReviewTitle').textContent=replacement?'确认更新原片段':'接受后更新参数';
  by('ReviewHint').textContent=replacement?'这一步将更新原时间轴片段，可用工程撤销。':'这一步不修改时间轴。自定义尺寸需重新生成三维模型。';
  by('Accept').lastChild.textContent=replacement?'确认更新':'接受修改';
  by('StageActions').hidden=!mesh&&by('Tour').hidden;
  by('Review').hidden=!reviewing;
  workspace.sync(reviewing);
  by('Accept').hidden=by('Reject').hidden=!reviewing;
  by('Undo').disabled=reviewing||insertBusy||!state.canUndo;
  by('Redo').disabled=reviewing||insertBusy||!state.canRedo;
  by('Cancel').hidden=!job;
  by('Close').disabled=insertBusy;
  by('Insert').hidden=reviewing;
  by('Insert').disabled=busy||!mesh||draft();
  by('Service').hidden=reviewing;
  by('Generate').disabled=by('Choose').disabled=by('Request').disabled=busy||draft();
  by('Exports').hidden=by('SeekRow').hidden=by('Modes').hidden=!mesh;
  by('Body').inert=insertBusy;
  for(const el of all('[data-cad-mode]')){
   pressed(el,el.dataset.cadMode===mode);
   el.disabled=el.dataset.cadMode==='exploded'&&state.model.parts.length<2;
  }
  by('SourceLabel').textContent=replacement?'更新预览 · 3D':reviewing?'提议 · 2D':mesh?sourceName:'参数示意 · 2D';
  by('Caption').textContent=replacement?'更新视图或几何，保留原有动画与镜头':mesh?
   '近似网格 · '+modes[mode]+' '+length()+' 秒'+(hidden.size||highlight?' · 显隐和高亮仅影响预览':' · GLB 单位 m'):
   reviewing?'投影外包尺寸 · 虚线为布尔工具，尚未生成':'二维构造示意 · 生成或导入模型后可追加到片尾。';
  by('Seek').value=String(progress*100);timeLabel();
 }
 function partList(){
  const {model}=state;
  const list=by('PartList'),shape=by('Shape');list.replaceChildren();shape.replaceChildren();
  const knowledge=model.template==='mosfet'?nativeMosfetPartTree(model.parts):null;
  for(const part of model.parts){
   const row=node('div'),title=node('button'),swatch=node('i'),eye=node('button');
   const off=hidden.has(part.id);
   swatch.style.backgroundColor=part.color;
   title.append(swatch,node('span',part.name),node('small',part.id));
   title.dataset.cadPart=part.id;pressed(title,part.id===highlight);title.disabled=off;
   title.onclick=()=>{highlight=highlight===part.id?null:part.id;partList();render()};
   eye.innerHTML=icon(off?'hidden':'eye');eye.setAttribute('aria-label',(off?'显示':'隐藏')+part.name);
   eye.disabled=!off&&hidden.size===model.parts.length-1;
   eye.onclick=()=>{
    if(off)hidden.delete(part.id);
    else{hidden.add(part.id);if(highlight===part.id)highlight=null}
    partList();render();
   };
   row.append(title,eye);list.append(row);
   if(part.id===highlight){
    const item=knowledge?.get(part.id);
    if(item){
     const k=item.knowledge[0];
     const terminal=item.ports[0];
     shape.append(node('strong',item.part.names.zh+' / '+item.part.names.en),
       node('div','教学示意 · '+k.body));
     if(terminal)shape.append(node('div','功能端口：'+terminal.symbol+' · 实际脚号按器件数据手册'));
     if(k.sourceUrl){
      const link=node('a','查看 MOSFET 技术资料');
      link.href=k.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';
      shape.append(link);
     }
    }
    shape.append(node('strong',part.name+' · 构造过程 / mm'));
    for(const p of part.primitives){
     const fmt=v=>Number(v.toFixed(3));
     const desc=p.shape==='box'?'长方体  '+p.size.map(fmt).join(' × '):
      p.shape==='extrude'?'草图拉伸 · '+p.sketch.points.length+' 点 × '+fmt(p.height):
      p.shape==='revolve'?'绕 Y 旋转 · '+p.sketch.points.length+' 点':
      '圆柱 Ø'+fmt(p.diameter)+' × '+fmt(p.height)+' · '+p.axis.toUpperCase()+' 轴';
     shape.append(node('div',({cut:'减去',add:'添加',intersect:'相交'})[p.op]+' '+desc));
    }
   }
  }
 }
 function showTab(name){
  if(name==='Chat'&&state.model.template==='recipe'){workspace.choose('RecipeOpen');by('RecipeViaChat').click();return}
  tab=name;
  for(const el of all('[data-cad-tab]')){
   const current=el.dataset.cadTab===name;
   pressed(el,current);by(el.dataset.cadTab).hidden=!current;
  }
 }
 const brief=()=>by('Brief').value=JSON.stringify(studio.brief(by('Target').value),null,2);
 function fill(){
  const {model}=state;
  by('Name').textContent=model.name;
  const path=examplePath(model,catalog);
  const custom=model.template==='recipe',fields=catalog[model.template]?.parameters||{};
  by('Propose').hidden=by('Rules').hidden=by('CheckSource').hidden=by('ResetSource').hidden=custom;
  by('EditRecipe').hidden=!custom;
  by('Description').textContent=custom?'结构化模型，尺寸随草图与构造步骤变化。':catalog[model.template].description||'教学模型，不作为器件选型或加工依据。';
  by('CodeInfo').textContent=custom?'只读。请在「自由建模」修改草图和实体。':'仅允许修改开头的数值，不执行粘贴的代码。';
  by('Source').readOnly=custom;
  for(const [id,file] of [['Flange','flange'],['Long','mosfet-long'],['Mosfet','mosfet']])
   pressed(by(id),path==='/sculta-examples/'+file+'.json');
  const params=by('Parameters');params.replaceChildren();
  for(const [key,field] of Object.entries(fields)){
   const label=node('label'),input=node('input');
   input.dataset.cadParam=key;input.type='number';input.inputMode='decimal';
   input.setAttribute('aria-label',field.label+'（毫米）');input.value=model.parameters[key];
   input.min=field.min;input.max=field.max;input.step=field.step;
   const range=field.min+'–'+field.max;
   label.append(node('span',field.label),input,node('small',range));
   params.append(label);
  }
  const prompts=model.template==='mosfet'?[model.parameters.leadLength===18?'把引脚长度改为 13 mm':'把引脚长度改为 18 mm',examples[2]]:
   model.template==='flange'?[examples[1],examples[3]]:Object.entries(fields).slice(0,2).map(([key,field])=>{
    const value=model.parameters[key],next=Number((value+field.step<=field.max?value+field.step:value-field.step).toFixed(3));
    return '把'+field.label+'改为 '+next+' mm';
   });
  by('Prompt').value='';by('Prompt').placeholder=prompts[0]||'';
  by('Examples').replaceChildren(...prompts.map(text=>{
   const el=node('button',text);el.onclick=()=>{by('Prompt').value=text;by('Prompt').focus()};return el;
  }));
  by('Source').value=state.source;by('Patch').value='';
  const target=by('Target');target.replaceChildren(new Option('整个模型',model.id));
  for(const part of model.parts){
   const option=new Option(part.name,part.id);
   option.disabled=!Object.values(fields).some(field=>field.targets.includes(part.id));
   if(option.disabled)option.text+='（只读）';
   target.add(option);
  }
  if(!custom)brief();
  by('Parameters').previousElementSibling.hidden=custom;
  if(custom){
   for(const part of model.parts)params.append(node('small',part.id+' · '+part.primitives.length+' 个特征'));
  }
  workspace.refresh(state,asset);partList();showTab(tab);
 }
 function sketch(){
  const model=pending?.after||state.model;
  by('Name').textContent=model.name;
  by('Viewport').replaceChildren(diagram(model,pending?null:highlight,pending?new Set():hidden));
 }
 function downloads(){
  const host=by('Exports');host.replaceChildren();
  if(!asset)return;
  host.append(node('span','下载'));
  for(const [key,file] of Object.entries(asset.files)){
   const el=node('button',key.toUpperCase());
   el.onclick=()=>saveFile(state.model.id+'.'+key,decodeFile(file));
   host.append(el);
  }
 }

 // Requests may finish after the user changes model, mode or project.
 // Only the current transaction can publish a result or enable insertion.
 function stop(){
  if(job){job.abort();job=null}
 }
 function restoreFrame(){
  if(!asset||!display){
   sketch();by('Service').open=true;return;
  }
  view=display.view;mode=display.mode;progress=display.progress;highlight=display.highlight;camera.reset(display.camera);
  hidden.clear();for(const id of display.hidden)hidden.add(id);
  by('Viewport').replaceChildren(display.frame);partList();
 }
 async function render(load){
  stop();
  if(!dialog.open)return;
  if(pending||(!asset&&!load)){sketch();sync();return}
  const token=new AbortController(),{signal}=token;
  job=token;token.loading=!!load;
  const timeout=setTimeout(()=>{if(job===token){stop();restoreFrame();sync();status('处理超时，可重试或导入本机结果',true)}},45000);
  sync();status(load?.example?'正在读取预制示例…':load?.file?'正在核对本机结果…':load?'正在调用建模服务…':'正在预览…');
  try{
   const next=load?await verifyBundle(await obtainResult({...load,model:state.model,signal}),state,signal):asset;
   if(signal.aborted)return;
   if(!scene())throw Error('三维适配器未就绪');
   const orbit=camera.read();
   const frame=await scene().preview(next,{view,mode,progress,hidden:[...hidden],highlight,signal,...orbit});
   if(job!==token)return;
   if(!(frame instanceof HTMLCanvasElement)||!frame.width||!frame.height)throw Error('未获取有效的三维预览');
   frame.setAttribute('role','img');frame.setAttribute('aria-label',state.model.name+' · '+viewNames[view]+' · '+modes[mode]);
   by('Viewport').replaceChildren(frame);
   display={frame,view,mode,progress,hidden:[...hidden],highlight,camera:orbit};
   if(load){
    asset=next;
    sourceName=load.example?'预制示例 · 3D':load.file?'本机导入 · 3D':'服务生成 · 3D';
    workspace.refresh(state,asset);downloads();
   }
   status(draft()?'请先审阅输入的尺寸或源码':'可追加 '+length()+' 秒动画，不覆盖原片段');
  }catch(e){
   if(job!==token)return;
   restoreFrame();
   status(e.message,true);
  }finally{
   clearTimeout(timeout);
   if(job===token){job=null;sync()}
  }
 }
 function resume(){
  const example=examplePath(state.model,catalog);
  if(!asset)sketch();
  if(!example&&!asset&&!pending){
   by('Service').open=true;
   status('请生成或导入与当前尺寸一致的模型');
  }
  return render(!asset&&example?{example}:null);
 }

 function guard(){
  if(insertBusy||app.inert)throw Error('工程正忙，请稍后再试');
 }
 function open(){
  guard();
  if(!dialog.open){
   if(scene()?.pause?.()===false)throw Error('请先停止导出或录制');
   selection=scene()?.target?.()||null;
   // Don't silently restyle a legacy clip when making a dimensional edit.
   if(selection?.view)view=selection.view;
   dialog.showModal();
   workspace.top();resume();
  }
 }
 function openElectronics(entry,record,{explodeOnReady=false}={}){
  guard();
  if(pending||replacement||imported.busy())throw Error('请先完成当前操作');
  if(!dialog.open){
   if(scene()?.pause?.()===false)throw Error('请先停止导出或录制');
   dialog.showModal();
  }
  stop();workspace.top();return imported.open(entry,record,undefined,explodeOnReady);
 }
 function review(create){
  guard();
  if(imported.isOpen())throw Error('标准开发板为只读几何，请先返回器件库');
  if(pending||replacement)throw Error('请先接受或拒绝当前提议');
  if(!dialog.open)open();
  const proposal=create();
  pending=proposal;stop();
  const diff=by('Diff');diff.replaceChildren();
  by('Changes').open=false;by('Changes').hidden=proposal.after.template!=='recipe'&&proposal.before.template!=='recipe';
  by('Changes').querySelector('pre').textContent=by('Changes').hidden?'':JSON.stringify({before:proposal.before.parameters,after:proposal.after.parameters},null,2);
  const show=x=>{
   if(x==null)return '—';
   // Summarise whole features. The accepted and proposed coordinates
   // remain visible together in the expandable full-parameter review.
   if(typeof x==='string'&&x.startsWith('{')){
    let part;try{part=JSON.parse(x)}catch{return x}
    if(part.shape&&Array.isArray(part.center)){
     const action={add:'添加',cut:'减去',intersect:'相交'}[part.op];
     const feature=part.shape==='box'?'长方体 '+part.size.join('×'):
      part.shape==='cylinder'?'圆柱 Ø'+part.diameter+' × '+part.height+' · '+part.axis.toUpperCase()+' 轴':
      (part.shape==='extrude'?'拉伸 '+part.height+' mm':'旋转')+' · '+part.sketch.points.length+' 点';
     return action+feature+' · 中心 '+part.center.join(',');
    }
   }
   return typeof x==='object'?JSON.stringify(x):x;
  };
  const row=(label,before,after)=>{
   const line=node('div');
   line.append(node('span',label),node('span',show(before)),node('strong',show(after)));
   diff.append(line);
  };
  row('修改项','原值','提议值');
  for(const change of proposal.diff)row(change.label,change.before,change.after);
  const affected=proposal.after.parts.filter(p=>proposal.affectedParts.includes(p.id)).map(p=>p.name);
  const removed=proposal.before.template===proposal.after.template?proposal.removedParts||[]:[];
  by('Affected').textContent=[affected.length?'联动部件：'+affected.join('、'):'',removed.length?'移除：'+removed.join('、'):''].filter(Boolean).join(' · ');
  open();sketch();sync();
  workspace.top();
  status('请核对尺寸和联动部件');
  by('Reject').focus({preventScroll:true});
  return structuredClone(proposal);
 }
 function apply(change){
  guard();
  const next=change();stop();
  state=next;pending=null;asset=null;display=null;sourceName='';
  const recipe=state.model.template==='recipe';
  workspace.home();camera.reset();
  highlight=null;hidden.clear();mode=recipe?'demo':'assembled';progress=recipe?0.67:0;
  if(tab==='Chat'||tab==='Code')tab='Params';
  by('Service').open=false;workspace.top();
  fill();downloads();sync();resume();
  return studio.read();
 }
 function reject(id){
  guard();studio.reject(id);pending=null;
  fill();sync();resume();
  return studio.read();
 }
 function history(action){
  if(pending||replacement)throw Error('请先接受或拒绝当前提议');
  return apply(action);
 }
 async function insert(){
  guard();
  if(!asset||job||pending||replacement||draft())throw Error('请先确认参数与三维预览');
  insertBusy=true;sync();status('校验并追加到片尾…');
  try{
   const result=await scene().insert(asset,{mode,view});
   dialog.close();
   main.scrollIntoView({block:'start'});
   document.getElementById('play').focus({preventScroll:true});
   document.getElementById('notice').textContent='已追加 '+result.duration+' 秒 CAD 动画，可用工程撤销';
   return result;
  }finally{insertBusy=false;sync()}
 }
 const api=Object.freeze({
  open,openElectronics,read:studio.read,revision:studio.revision,brief:studio.brief,suggest:studio.suggest,
  previewEsp32Explosion:()=>openElectronics(canonicalElectronicsEntry,undefined,{explodeOnReady:true}),
  recipeBrief:studio.recipeBrief,recipe:parameters=>review(()=>studio.recipe(parameters)),
  proposeRecipe:(packet,target)=>review(()=>studio.proposeRecipe(packet,target)),
  propose:(request,target)=>review(()=>studio.propose(request,target)),
  template:(name,parameters)=>review(()=>studio.template(name,parameters)),
  editSource:(source,revision)=>review(()=>studio.editSource(source,revision)),
  accept:id=>apply(()=>studio.accept(id)),reject,
  undo:()=>history(studio.undo),redo:()=>history(studio.redo)
 });
 window.alanSculta=api;
 workspace=installProWorkspace({dialog,api,by,node,run,pressed,click,status,catalog,openElectronics});
 qualityControl('scultaQuality',by('StageActions'),status,()=>{
  if(!imported.isOpen()&&dialog.open&&asset&&!pending&&!replacement&&!insertBusy&&!job?.loading)render();
 });
 by('StageActions').append(by('Tour'));
 by('StageActions').after(by('Look'));
 for(const el of all('[data-sculta-view]')){
  el.onclick=()=>{
   if(!asset||pending||replacement||insertBusy||job?.loading||view===el.dataset.scultaView)return;
   view=el.dataset.scultaView;render();
  };
 }
 for(const name of ['Open','LibraryOpen','Launch']){
  const el=by(name);el.setAttribute('aria-haspopup','dialog');el.setAttribute('aria-controls',dialog.id);
  click(name,open);
 }
 click('Close',()=>{if(!imported.busy())dialog.close()});
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 dialog.oncancel=event=>{if(insertBusy||imported.busy())event.preventDefault()};
 dialog.onclose=()=>{
  if(dialog.open)return;
  if(imported.isOpen()){imported.close();fill();restoreFrame()}
  stop();
  if(replacement){try{scene().reject(replacement.id)}catch{}replacement=null}
  if(pending){studio.reject(pending.id);pending=null;fill()}
  sync();
 };
 click('Mosfet',()=>api.template('mosfet'));
 click('Long',()=>api.template('mosfet',{leadLength:18}));
 click('Flange',()=>api.template('flange'));
 click('EditRecipe',()=>{workspace.choose('RecipeOpen');by('BuildOpen').click()});
 click('Tour',()=>{
  if(app.dataset.sampleState!=='ready')return;
  dialog.close();main.scrollIntoView({block:'start'});
  const seek=document.getElementById('seek');seek.value='0';seek.dispatchEvent(new Event('input'));
  const play=document.getElementById('play');play.focus({preventScroll:true});play.click();
 });
 click('LoadSelected',()=>{
  const {template,parameters}=selection;
  if(state.model.template===template&&JSON.stringify(parameters)===JSON.stringify(state.model.parameters)){
   workspace.home();status('已是所选片段的尺寸，可直接修改');return;
  }
  if(template==='recipe')api.recipe(parameters);else api.template(template,parameters);
 });
 click('Update',async()=>{
  guard();
  if(!selection||!asset||job||draft()||pending||replacement)return;
  const {clipId,revision}=selection;
  insertBusy=true;sync();status('正在核对所选片段与部件…');
  try{
   replacement=await scene().propose(asset,{clipId,revision,view});
   by('Affected').textContent=replacement.summary;by('Diff').replaceChildren();
   by('Changes').hidden=!replacement.diff?.length;
   by('Changes').open=false;
   by('Changes').querySelector('pre').textContent=replacement.diff?.join('\n')||'';
   workspace.top();
   status('请核对变更，确认后更新所选片段');
  }finally{insertBusy=false;sync()}
 });
 click('Accept',async()=>{
  if(!replacement)return api.accept(pending.id);
  const id=replacement.id;
  insertBusy=true;sync();
  try{
   await scene().accept(id);replacement=null;dialog.close();main.scrollIntoView({block:'start'});
   document.getElementById('notice').textContent='已更新选中片段，可用工程撤销';
  }catch(e){
   try{scene().reject(id)}catch{}
   replacement=null;selection=null;throw e;
  }finally{insertBusy=false;sync()}
 });
 click('Reject',()=>{
  if(!replacement)return api.reject(pending.id);
  try{scene().reject(replacement.id)}finally{replacement=null;sync()}
  status('已放弃更新，原片段不变');
 });
 click('Undo',api.undo);click('Redo',api.redo);
 click('Insert',insert);
 click('Cancel',()=>{
  stop();restoreFrame();sync();status('已取消，本次未写入工程');
 });
 click('Request',()=>saveFile(state.model.id+'-request.json',JSON.stringify(requestFor(state.model),null,2)));
 click('Choose',()=>by('Import').click());
 by('Import').onchange=()=>{
  const input=by('Import'),file=input.files[0];input.value='';
  if(file&&!pending&&!draft())render({file});
 };
 click('Generate',()=>render({}));
 for(const el of all('[data-cad-mode]')){
  el.onclick=()=>{
   mode=el.dataset.cadMode;
   progress=mode==='assembled'?0:mode==='demo'?0.67:0.65;
   render();
  };
 }
 by('Seek').oninput=()=>{
  const value=by('Seek').valueAsNumber;
  by('Time').textContent=(value*length()/100).toFixed(1)+' / '+length()+' s';
 };
 by('Seek').onchange=()=>{progress=by('Seek').valueAsNumber/100;render()};
 for(const el of all('[data-cad-tab]'))el.onclick=()=>showTab(el.dataset.cadTab);
 by('Parameters').oninput=by('Source').oninput=()=>{
  status(draft()?'输入尚待审阅，预览仍为已接受的尺寸':'');sync();
 };
 click('Propose',()=>{
  const changes={};
  for(const input of all('[data-cad-param]')){
   const key=input.dataset.cadParam;
   if(input.valueAsNumber!==state.model.parameters[key])changes[key]=input.valueAsNumber;
  }
  api.propose({revision:state.revision,targetId:state.model.id,changes});
 });
 click('Suggest',()=>api.propose(studio.suggest(by('Prompt').value)));
 by('Prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)by('Suggest').click()};
 click('CheckSource',()=>api.editSource(by('Source').value,state.revision));
 click('ResetSource',()=>{by('Source').value=state.source;sync();status('已还原源码')});
 click('SaveSource',()=>saveFile(state.model.id+'.sculta',state.source));
 by('Target').onchange=()=>{by('Patch').value='';brief()};
 click('Copy',async()=>{
  const text=by('Brief');
  try{await navigator.clipboard.writeText(text.value);status('已复制，粘贴给 ChatGPT 后补充修改要求')}
  catch{text.select();status('已选中任务，请手动复制')}
 });
 click('Check',()=>{
  let request;try{request=JSON.parse(by('Patch').value)}catch{throw Error('请粘贴完整的修改 JSON')}
  api.propose(request,by('Target').value);
 });
 fill();sync();

 // A packaged workspace becomes interactive only after its first frame.
 // Never cover the retry / original project choices after a loading failure.
 if(new URL(location.href).searchParams.get('studio')==='cad'){
  const watch=new MutationObserver(launch);
  function launch(){
   if(app.dataset.sampleState==='failed'){watch.disconnect();return}
   if(app.inert||(app.dataset.sampleState&&!['ready','local'].includes(app.dataset.sampleState)))return;
   watch.disconnect();open();
  }
  watch.observe(app,{attributes:true,attributeFilter:['data-sample-state','inert']});
  queueMicrotask(launch);
 }
}
