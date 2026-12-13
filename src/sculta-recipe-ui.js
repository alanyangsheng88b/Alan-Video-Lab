import {exampleRecipe} from './sculta-recipe.mjs';

const markup=[
 '<div class="cad-row"><strong>自由建模 · mm</strong><button id="scultaRecipeDemo">试用底板与衬套</button></div>',
 '<div class="pro-pair"><button id="scultaRecipeViaChat">中文交给 ChatGPT</button><button id="scultaBuildOpen">手动构造</button></div>',
 '<div id="scultaRecipeChat">',
 '<label for="scultaRecipeTarget">允许改动的范围</label><select id="scultaRecipeTarget"></select>',
 '<label for="scultaRecipeRequest">希望做什么？</label>',
 '<textarea id="scultaRecipeRequest" rows="3" maxlength="600" placeholder="例如：做一块 34 × 22 × 3 mm 的底板，在对角开两个孔，再加上独立的圆环。"></textarea>',
 '<small>1 · 复制这份任务，手动交给 ChatGPT。含所选尺寸、构造规则和要求，不含工程素材。本站不会自动发送。</small>',
 '<textarea id="scultaRecipeBrief" aria-label="自由建模任务 JSON" readonly spellcheck="false" rows="4"></textarea>',
 '<button id="scultaRecipeCopy">复制建模任务</button>',
 '<label for="scultaRecipePatch">2 · 粘贴 AI 返回的 JSON</label>',
 '<textarea id="scultaRecipePatch" rows="4" maxlength="20000" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="仅粘贴这一轮任务的修改 JSON"></textarea>',
 '<button id="scultaRecipeCheck">校验并审阅</button></div>',
 '<div id="scultaBuild" hidden>',
 '<div class="cad-row"><strong>部件</strong><button id="scultaAddSolid">＋ 部件</button><button id="scultaRemoveSolid">移除部件</button></div>',
 '<select id="scultaBuildPart" aria-label="构造部件"></select>',
 '<div class="pro-query"><label>部件 ID<input id="scultaSolidId" maxlength="24" spellcheck="false" autocapitalize="off"></label><label>材质色<input type="color" id="scultaSolidColor"></label></div>',
 '<small>英文小写开头，可用数字与下划线。若要更新原片段，请保留原 ID。</small>',
 '<label for="scultaBuildFeature">构造顺序</label>',
 '<select id="scultaBuildFeature"></select>',
 '<div id="scultaFeatureFields"></div>',
 '<div class="pro-pair"><button id="scultaAddFeature">＋ 布尔特征</button><button id="scultaRemoveFeature">移除特征</button></div>',
 '<button id="scultaBuildReview">校验并审阅构造</button>',
 '<details id="scultaRecipeRaw"><summary>专业 · 直接编辑构造 JSON</summary>',
 '<small>手动构造会更新以下 JSON。直接修改 JSON 后，用下方按钮单独审阅，仅替换 CAD 工作区。</small>',
 '<textarea id="scultaRecipeJson" rows="8" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="16384" aria-label="自定义构造 JSON"></textarea>',
 '<button id="scultaRecipeJsonCheck">校验并审阅 JSON</button></details></div>',
 '<small>接受后先显示尺寸示意；生成三维网格成功后，才可追加 12 秒演示。</small>'
].join('');
const labels={box:'长方体',cylinder:'圆柱',extrude:'草图拉伸',revolve:'轮廓旋转'};
const operations={add:'添加',cut:'减去',intersect:'相交'};
const initial=shape=>({
 box:{size:[24,4,16]},
 cylinder:{diameter:5,height:10,axis:'y'},
 extrude:{height:4,sketch:{plane:'xz',points:[[-12,-8],[8,-8],[12,-4],[12,8],[-12,8]]}},
 revolve:{sketch:{plane:'ry',points:[[6,-5],[6,-2],[3,0],[3,5]]}}
})[shape];
const parse=text=>{try{return JSON.parse(text)}catch{throw Error('请粘贴有效的 JSON，勿包含说明文字或代码围栏')}};
const option=(name,value)=>new Option(name,String(value));

export function installRecipe({by,api,node,click,pressed,status,run}){
 by('Recipe').innerHTML=markup;
 const target=by('RecipeTarget'),part=by('BuildPart'),feature=by('BuildFeature');
 let revision,draft,partIndex=0,index=0;
 const solid=()=>draft.solids[partIndex],step=()=>solid().features[index];
 function build(open){
  if(by('Status').classList.contains('cad-error'))status('');
  by('RecipeChat').hidden=open;by('Build').hidden=!open;
  pressed(by('BuildOpen'),open);pressed(by('RecipeViaChat'),!open);
 }
 function brief(){
  const payload=api.recipeBrief(target.value);
  by('RecipeBrief').value=JSON.stringify({request:by('RecipeRequest').value,...payload},null,2);
 }
 function update(){
  by('RecipeJson').value=JSON.stringify(draft,null,2);
  const item=step();
  feature.options[index].textContent=(index+1)+' · '+operations[item.op]+' '+labels[item.shape];
  part.options[partIndex].textContent=solid().id;
 }
 function choice(title,list,value,set){
  const label=node('label',title),input=node('select');
  for(const [key,name] of Object.entries(list))input.add(option(name,key));
  input.value=value;input.onchange=()=>set(input.value);label.append(input);return label;
 }
 function field(label,value,set){
  const box=node('label',label),input=node('input');
  input.type='number';input.inputMode='decimal';input.step='0.001';input.value=value;
  input.oninput=()=>{set(input.valueAsNumber);update()};
  box.append(input);return box;
 }
 function fields(){
  const item=step(),host=by('FeatureFields');
  const group=(...elements)=>{const row=node('div');row.className='pro-values';row.append(...elements);host.append(row)};
  host.replaceChildren();
  const op=choice('运算',operations,item.op,value=>{item.op=value;update()});
  op.querySelector('select').disabled=index===0;
  group(op,choice('实体',labels,item.shape,value=>{
   solid().features[index]={op:item.op,shape:value,center:item.center,...initial(value)};
   fields();
  }));
  group(...item.center.map((n,i)=>field('中心 '+'XYZ'[i],n,v=>item.center[i]=v)));
  if(item.shape==='box')group(...item.size.map((n,i)=>field('XYZ'[i]+' 长度',n,v=>item.size[i]=v)));
  if(item.shape==='cylinder')group(field('直径',item.diameter,n=>item.diameter=n),
   field('高度',item.height,n=>item.height=n),choice('轴线',{x:'X',y:'Y',z:'Z'},item.axis,v=>{item.axis=v;update()}));
  if(item.sketch){
   const extruded=item.shape==='extrude',points=item.sketch.points;
   if(extruded)group(field('沿 Y 拉伸高度',item.height,n=>item.height=n));
   host.append(node('small',extruded?'XZ 平面 · 按边界顺序输入顶点，末点自动闭合。':'绕 Y 轴旋转 · 从下往上，依次输入半径和高度。'));
   const profile=node('div');profile.className='pro-profile';host.append(profile);
   const graph=document.createElementNS('http://www.w3.org/2000/svg','svg');
   graph.setAttribute('viewBox','0 0 260 118');graph.setAttribute('role','img');graph.setAttribute('aria-label',extruded?'拉伸草图':'旋转截面');
   profile.append(graph);
   const trace=()=>{
    graph.replaceChildren();
    if(!points.flat().every(Number.isFinite))return;
    const xy=extruded?points:[[0,points[0][1]],...points,[0,points.at(-1)[1]]];
    const x=xy.map(p=>p[0]),y=xy.map(p=>p[1]),minX=Math.min(...x),minY=Math.min(...y);
    const w=Math.max(...x)-minX,h=Math.max(...y)-minY,scale=Math.min(242/(w||1),100/(h||1));
    const poly=document.createElementNS(graph.namespaceURI,'polygon');
    poly.setAttribute('points',xy.map(([a,b])=>[130+(a-minX-w/2)*scale,59-(b-minY-h/2)*scale].join(',')).join(' '));
    graph.append(poly);
   };
   trace();
   for(const [i,point] of points.entries()){
    const remove=node('button','−');
    remove.setAttribute('aria-label','移除顶点 '+(i+1));remove.disabled=points.length<=3;
    remove.onclick=()=>{points.splice(i,1);fields()};
    group(...point.map((n,k)=>field((extruded?'XZ':'RY')[k]+(i+1),n,v=>{point[k]=v;trace()})),remove);
   }
   const add=node('button','＋ 轮廓点');
   add.disabled=points.length>=16;
   add.onclick=()=>{
    const [a,b]=points.at(-1),first=points[0];
    points.push(extruded?[+((a+first[0])/2+(b-first[1])*0.08).toFixed(3),+((b+first[1])/2-(a-first[0])*0.08).toFixed(3)]:[a,+(b+1).toFixed(3)]);
    fields();
   };
   host.append(add);
  }
  by('RemoveFeature').disabled=index===0;
  by('AddFeature').disabled=solid().features.length>=6||draft.solids.flatMap(p=>p.features).length>=24;
  update();
 }
 function edit(){
  part.replaceChildren(...draft.solids.map((p,i)=>option(p.id,i)));part.value=String(partIndex);
  const p=solid();by('SolidId').value=p.id;by('SolidColor').value=p.color||'#88aabb';
  feature.replaceChildren(...p.features.map((f,i)=>option((i+1)+' · '+operations[f.op]+' '+labels[f.shape],i)));
  feature.value=String(index);
  by('RemoveSolid').disabled=draft.solids.length===1;
  by('AddSolid').disabled=draft.solids.length>=12||draft.solids.flatMap(p=>p.features).length>=24;
  fields();
 }
 part.onchange=()=>{partIndex=Number(part.value);index=0;edit()};
 feature.onchange=()=>{index=Number(feature.value);fields()};
 by('SolidId').oninput=()=>{solid().id=by('SolidId').value;update()};
 by('SolidColor').oninput=()=>{solid().color=by('SolidColor').value;update()};
 click('AddSolid',()=>{
  let n=1;while(draft.solids.some(s=>s.id==='part'+n))n++;
  draft.solids.push({id:'part'+n,color:'#36b9dc',features:[{op:'add',shape:'box',center:[0,10,0],...initial('box')}]});
  partIndex=draft.solids.length-1;index=0;edit();
 });
 click('RemoveSolid',()=>{draft.solids.splice(partIndex,1);partIndex=index=0;edit()});
 click('AddFeature',()=>{
  const features=solid().features;
  features.push({op:'cut',shape:'cylinder',center:[...features[0].center],...initial('cylinder')});
  index=features.length-1;edit();
 });
 click('RemoveFeature',()=>{solid().features.splice(index,1);index--;edit()});
 click('BuildReview',()=>api.recipe(structuredClone(draft)));
 click('RecipeJsonCheck',()=>api.recipe(parse(by('RecipeJson').value)));
 click('RecipeDemo',()=>api.recipe(exampleRecipe()));
 click('BuildOpen',()=>build(true));click('RecipeViaChat',()=>build(false));
 target.onchange=()=>{by('RecipePatch').value='';brief()};
 by('RecipeRequest').oninput=brief;
 click('RecipeCopy',async()=>{
  const text=by('RecipeBrief');
  try{await navigator.clipboard.writeText(text.value);status('已复制任务，请交给 ChatGPT，再粘贴返回内容')}
  catch{text.select();status('已选中任务，请手动复制')}
 });
 click('RecipeCheck',()=>{
  const packet=parse(by('RecipePatch').value);
  api.proposeRecipe(packet,target.value);
 });
 build(false);
 return {refresh(state){
  if(revision===state.revision)return;
  revision=state.revision;
  const {model}=state,current=model.template==='recipe';
  target.replaceChildren(option(current?'整个自由模型':'新建自由模型，替换工作区草稿',model.id));
  if(current)for(const p of model.parts)target.add(option('仅部件 '+p.id,p.id));
  by('RecipePatch').value='';by('RecipeRequest').value='';
  draft=structuredClone(current?model.parameters:exampleRecipe());
  partIndex=index=0;brief();edit();
 }};
}
