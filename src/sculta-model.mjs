import {mosfetParts} from './sculta-mosfet.mjs';
import {electronicsCatalog,electronicsParts} from './sculta-electronics.mjs';
import {compileRecipe,exampleRecipe} from './sculta-recipe.mjs';

// First-party template compiler. No evaluation or loading of user code, and
// no Sculta runtime bundled in the editor. Closed template and constructive data schemas.
const verify=(ok,message)=>{if(!ok)throw Error(message)};
const own=(v,k)=>Object.hasOwn(v,k);
function freeze(v){
 if(v&&typeof v==='object'){for(const child of Object.values(v))freeze(child);Object.freeze(v)}
 return v;
}
const field=(label,min,max,value,targets,step=.1,linkedParts=targets)=>({label,min,max,default:value,step,targets,linkedParts});
const pins=['gate','drain','source'];
export const catalog=freeze({
 mosfet:{name:'MOSFET · TO-220 教学示意',parameters:{
  bodyWidth:field('塑封体宽度',8,14,10,['body'],.1,['body','tab']),
  bodyHeight:field('塑封体高度',7,13,9,['body'],.1,['body','tab',...pins]),
  bodyDepth:field('塑封体厚度',2.5,6,4,['body'],.1,['body','tab','die']),
  leadLength:field('引脚长度',6,21,13,pins),
  leadPitch:field('引脚间距',2,3.2,2.54,['gate','source'],.01),
  holeDiameter:field('安装孔直径',2,4,3.2,['tab'])
 }},
 flange:{name:'五孔法兰',parameters:{
  width:field('法兰宽度',32,180,40,['plate']),
  height:field('法兰高度',18,100,20,['plate']),
  thickness:field('板厚',1,15,4,['plate']),
  holeDiameter:field('安装孔直径',2,6,3.2,['plate']),
  centerDiameter:field('中心孔直径',3,14,8,['plate'])
 }},
 ...electronicsCatalog
});
export const examples=freeze(['把引脚长度改为 15 mm','把安装孔直径改为 3.5 毫米','把塑封体宽度改为 11 mm','把中心孔直径改为 10 mm']);
function flangeParts({width,height,thickness,holeDiameter,centerDiameter}){
 const cut=(x,z,diameter)=>({op:'cut',shape:'cylinder',axis:'y',center:[x,0,z],diameter,height:thickness+2});
 const x=width/2-5,z=height/2-4.5;
 return [{id:'plate',name:'法兰板',kind:'boolean',color:'#78ABC9',visible:true,primitives:[
  {op:'add',shape:'box',center:[0,0,0],size:[width,thickness,height]},cut(0,0,centerDiameter),
  cut(-x,-z,holeDiameter),cut(x,-z,holeDiameter),cut(-x,z,holeDiameter),cut(x,z,holeDiameter)
 ]}];
}
function record(data,names,required=names){
 verify(data&&typeof data==='object'&&Object.getPrototypeOf(data)===Object.prototype,'仅支持普通 JSON 对象');
 const keys=Reflect.ownKeys(data);
 verify(keys.length<=names.length&&required.every(k=>own(data,k))&&keys.every(k=>{
  const d=Object.getOwnPropertyDescriptor(data,k);
  return names.includes(k)&&d?.enumerable&&own(d,'value');
 }),'请求包含缺失或未授权字段');
}
function parametersFor(template,parameters){
 verify(typeof template==='string'&&own(catalog,template),'请选择支持的模型或自由建模');
 const fields=catalog[template].parameters;
 record(parameters,Object.keys(fields),[]);
 const result={};
 for(const [key,f] of Object.entries(fields)){
  const value=own(parameters,key)?parameters[key]:f.default;
  verify(Number.isFinite(value)&&value>=f.min&&value<=f.max&&Number(value.toFixed(3))===value,
   f.label+'须为 '+f.min+' 至 '+f.max+' mm，最多三位小数');
  result[key]=value;
 }
 return result;
}
const format=n=>String(Number(n.toFixed(6)));

// The trusted recipes are affine in their dimensions. Generate actual
// parametric expressions from the unit basis, keeping a single geometry
// definition for the editor and CLI. Fail closed if a recipe stops matching.
function coordinates(solid){
 const [x,y,z]=solid.center;
 const size=solid.shape==='box'?[solid.size[0],solid.size[2],solid.size[1]]:[solid.diameter/2,solid.height];
 return [...size,x,-z,y]; // Y-up viewer -> Z-up Sculta; GLB reverses this.
}
function recipe(factory,parameters,parts){
 const names=Object.keys(parameters);
 const at=values=>factory(Object.fromEntries(names.map((name,i)=>[name,values[i]??0])))
  .map(p=>p.primitives.map(coordinates));
 const zero=at([]),basis=names.map((_,i)=>at(names.map((_,j)=>i===j?1:0)));
 const lines=['units("mm")',...names.map(k=>k+' = '+format(parameters[k]))];
 parts.forEach((part,i)=>{
  verify(/^[a-z][a-z0-9_]{0,23}$/.test(part.id)&&/^#[\da-f]{6}$/i.test(part.color),'零件名称或颜色无效');
  part.primitives.forEach((primitive,j)=>{
   const args=coordinates(primitive).map((actual,k)=>{
    const c=zero[i][j][k];
    let expr=Number(format(c))?format(c):'',sum=c;
    names.forEach((name,n)=>{
     const factor=Number((basis[n][i][j][k]-c).toFixed(10));
     if(!factor)return;
     sum+=factor*parameters[name];
     expr+=(factor<0?'-':expr?'+':'')+(Math.abs(factor)===1?'':Math.abs(factor)+'*')+name;
    });
    verify(Number.isFinite(actual)&&Math.abs(actual-sum)<1e-7,'模板尺寸无法转换');
    return expr||'0';
   });
   const place='at=('+args.splice(-3).join(', ')+')';
   const axis={x:'x',y:'z',z:'y'}[primitive.axis];
   const shape=primitive.shape==='box'?'box('+args.join(', ')+', '+place+')':
    'cyl('+args.join(', ')+', axis='+axis+', '+place+')';
   verify(j===0?primitive.op==='add':['cut','add'].includes(primitive.op),'不支持的布尔运算');
   lines.push(j===0?part.id+' = '+shape:'  | '+primitive.op+'('+shape+')');
  });
  const rgb=part.color.slice(1).match(/../g).map(v=>format(parseInt(v,16)/255)).join(', ');
  const metal=part.metallic??(['body','die'].includes(part.id)?.04:.72);
  verify(Number.isFinite(metal)&&metal>=0&&metal<=1,'材质金属度无效');
  lines.push('  | mat("'+part.id+'", color=('+rgb+'), metallic='+metal+', roughness=0.42)');
 });
 return lines.join('\n')+'\n';
}
export function compileScultaRequest(input){
 record(input,['template','parameters']);
 if(input.template==='recipe')return compileRecipe(input.parameters);
 const template=input.template,parameters=parametersFor(template,input.parameters);
 const factory=template==='flange'?flangeParts:template==='mosfet'?mosfetParts:p=>electronicsParts(template,p);
 const parts=factory(parameters),source=recipe(factory,parameters,parts);
 const model={id:template,template,name:catalog[template].name,parameters,parts,unit:'mm',engine:'sculta-3d@0.4.6'};
 return {model,source};
}

const aliases={
 diameter:['体径','本体直径','外径','直径'],
 bodyWidth:['塑封体宽度','塑封宽度','封装宽度','主体宽度','本体宽度','外壳宽度','宽度','体宽','宽'],
 bodyHeight:['塑封体高度','塑封高度','封装高度','主体高度','本体高度','外壳高度','高度','体高','高'],
 bodyDepth:['塑封体厚度','塑封厚度','封装厚度','主体厚度','本体厚度','深度','厚度','厚'],
 leadLength:['引脚长度','引脚长','引脚','管脚长度','管脚','针脚长度','针脚','长引脚'],
 leadPitch:['引脚间距','引脚中心距','引脚节距','管脚间距','针脚间距','脚距'],
 holeDiameter:['安装孔直径','散热片孔径','散热片安装孔直径','安装孔径','安装孔','固定孔直径','孔径'],
 width:['法兰宽度','法兰宽','板宽','宽度','宽'],height:['法兰高度','法兰高','板高','高度','高'],
 thickness:['板厚','法兰厚度','厚度','厚'],centerDiameter:['中心孔直径','中心孔径','中心孔','中央孔直径','中孔孔径']
};
function normalized(text,max){
 verify(typeof text==='string'&&text.trim()&&text.length<=max,'请输入简短的尺寸要求');
 return text.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/[。!]$/,'');
}
function templateId(input){
 const id=normalized(input,32);
 if(own(catalog,id))return id;
 if(['mosfet','to-220','to220','场效应管','功率管'].includes(id))return 'mosfet';
 if(['flange','法兰','五孔法兰','五孔法兰板'].includes(id))return 'flange';
 throw Error('未识别的模板');
}
function parseText(text,model){
 const s=normalized(text,200).replace(/^(?:请帮我|帮我|请)?(?:将|把|设置)?/,'');
 verify(model.template!=='recipe','自由建模请修改结构化参数');
 const candidates=Object.keys(model.parameters).flatMap(k=>[...(aliases[k]??[]),catalog[model.template].parameters[k].label.toLowerCase(),k.toLowerCase()].map(word=>[word,k]))
  .sort((a,b)=>b[0].length-a[0].length);
 const changes={};
 for(const clause of s.split(/[,、;和]/)){
  const value=clause.replace(/^(?:将|把|设置)/,'');
  const [word,k]=candidates.find(([name])=>value.startsWith(name))??[];
  verify(word&&!own(changes,k),'尺寸名称无法识别或重复，请使用示例格式');
  const match=value.slice(word.length).match(/^(设置为|修改为|改为|改成|设为|调到|增大到|伸长到|加长到|延长到|缩短到|缩小到|调整为|增加|减少|加长|延长|缩短|减小|增大|:|=)?(\d{1,3}(?:\.\d{1,3})?)(mm|毫米|%)?$/);
  verify(match,'请明确输入以 mm 为单位的尺寸');
  const [,verb,raw,unit]=match;
  const sign=['增加','加长','延长','增大'].includes(verb)?1:['减少','缩短','减小'].includes(verb)?-1:0;
  verify(sign||unit!=='%','仅增减量可使用百分比');
  const amount=Number(raw)*(unit==='%'?model.parameters[k]/100:1);
  changes[k]=sign?Number((model.parameters[k]+sign*amount).toFixed(3)):amount;
 }
 return changes;
}
function readDeclarations(raw,active){
 verify(typeof raw==='string'&&raw.length<=8192,'仅支持 8 KiB 以内的模板源码');
 const lines=raw.replace(/\r\n/g,'\n').trimEnd().split('\n'),expected=active.source.trimEnd().split('\n');
 const names=Object.keys(active.model.parameters);
 verify(lines.length===expected.length&&lines[0]===expected[0]&&
  lines.slice(1+names.length).every((s,i)=>s===expected[1+names.length+i]),
  '仅可修改源码开头的数值参数，单位、几何和材质语句必须保留');
 const changes={};
 names.forEach((name,i)=>{
  const match=lines[i+1].match(/^([A-Za-z]+)\s*=\s*(\d{1,3}(?:\.\d{1,3})?)\s*$/);
  verify(match&&match[1]===name,'请保留参数名、排列顺序和十进制数值');
  if(Number(match[2])!==active.model.parameters[name])changes[name]=Number(match[2]);
 });
 return changes;
}

// Human-readable changes without accepting external paths or arbitrary text.
function recipeChanges(previous,current){
 const rows=[],labels={shape:'形状',op:'运算',size:'尺寸',center:'中心',axis:'轴向',height:'高度',diameter:'直径',sketch:'草图'};
 const show=v=>typeof v==='object'&&v!==null?JSON.stringify(v):v;
 const row=(path,label,before,after)=>rows.push({path,label,before:show(before),after:show(after)});
 for(const old of previous)if(!current.some(s=>s.id===old.id))row(old.id,old.id+' · 移除',old.features.length+' 步','移除实体');
 for(const s of current){
  const old=previous.find(p=>p.id===s.id);
  if(old?.color!==s.color)row(s.id+'.color',s.id+(old?' · 颜色':' · 新增'),old?.color??null,s.color);
  const prior=old?.features??[];
  for(let i=0;i<Math.max(prior.length,s.features.length);i++){
   const a=prior[i],b=s.features[i],path=s.id+'.features['+i+']',label=s.id+' · 第'+(i+1)+'步';
   if(!a||!b||a.shape!==b.shape)row(path,label,a??null,b??'删除');
   else for(const key of Object.keys(b)){
    if(JSON.stringify(a[key])!==JSON.stringify(b[key]))row(path+'.'+key,label+' · '+labels[key],a[key],b[key]);
   }
  }
 }
 return rows;
}

const id=()=>crypto.randomUUID();
const clone=value=>structuredClone(value);
const limit=32;
// The CAD model is a draft, not a scene mutation. The editor inserts only
// separately validated geometry via its existing project undo transaction.
export function createScultaStudio(initial={template:'mosfet',parameters:{}}){
 let active=compileScultaRequest(initial),revision=id(),pending=null;
 const past=[],future=[];
 const read=()=>clone({...active,revision,canUndo:past.length>0,canRedo:future.length>0});
 function scope(targetId){
  verify(active.model.template!=='recipe','自由建模请使用结构化模型提议');
  const {model}=active,fields=catalog[model.template].parameters;
  verify(targetId===model.id||model.parts.some(p=>p.id===targetId),'当前模型没有该目标');
  const allowed=Object.keys(fields).filter(k=>targetId===model.id||fields[k].targets.includes(targetId));
  verify(allowed.length,'该零件没有可独立编辑的尺寸，请选择整体或其他零件');
  return allowed;
 }
 function brief(targetId=active.model.id){
  if(active.model.template==='recipe')return recipeBrief(targetId);
  const {model}=active,allowed=scope(targetId),fields=catalog[model.template].parameters;
  const key=allowed[0],f=fields[key],current=model.parameters[key];
  const value=Number((current+f.step>f.max?current-f.step:current+f.step).toFixed(3));
  return clone({version:1,revision,targetId,template:model.template,name:model.name,unit:model.unit,allowed,
   parameters:Object.fromEntries(allowed.map(k=>[k,model.parameters[k]])),
   limits:Object.fromEntries(allowed.map(k=>[k,fields[k]])),
   example:{revision,targetId,changes:{[key]:value}},
   instruction:'只输出与 example 同结构的 JSON，不要代码或额外字段。保持 revision、targetId 不变。changes 只能包含 allowed 中的尺寸键，值为 mm 数字，最多三位小数。linkedParts 表示随动零件。'});
 }
 function validate(packet,targetId){
  record(packet,['revision','targetId','changes']);
  verify(packet.revision===revision,'版本已变化，请重新复制任务');
  verify(packet.targetId===targetId,'不能修改其他目标，请重新选择零件');
  const allowed=scope(targetId);
  record(packet.changes,allowed,[]);
  verify(Object.keys(packet.changes).length,'没有尺寸变化');
  return {template:active.model.template,parameters:{...active.model.parameters,...packet.changes}};
 }
 function suggest(text,targetId=active.model.id){
  const changes=parseText(text,active.model),packet={revision,targetId,changes};
  const next=validate(packet,targetId);parametersFor(next.template,next.parameters);
  return packet;
 }
 // The target is selected by the UI, never taken from the pasted packet.
 function recipeBrief(targetId=active.model.id){
  const {model}=active;
  const whole=targetId===model.id;
  const params=model.template==='recipe'?model.parameters:exampleRecipe();
  const solids=whole?params.solids:params.solids.filter(s=>s.id===targetId);
  verify(whole||model.template==='recipe'&&solids.length===1,'请选择当前自由模型中的实体');
  return clone({
   version:1,revision,targetId,scope:whole?'model':'solid',unit:'mm',template:'recipe',
   instruction:'只返回 example 同结构的 JSON。保持 revision、targetId、version、unit。'+
    (whole?'提交完整模型；未列出的旧实体会被移除。':'仅返回当前一个实体，保留其 ID，不得附带其他零件。')+
    ' 坐标采用毫米、Y 向上。不要代码、链接、文件、额外属性或重复键。第一步须 add，后续布尔体需与当前实体相交。独立实体分别命名。'+
    (model.template==='recipe'?' example 是当前状态，请根据修改要求调整。':' example 是结构示例，可自行创作其他几何。'),
   limits:{solids:whole?12:1,featuresPerSolid:6,featuresPerModel:24,decimals:3,dimension:[.25,200],center:[-300,300],
    id:'^[a-z][a-z0-9_]{0,23}$，不能用 recipe 或保留字',color:'#RRGGBB',points:[3,16]},
   features:{required:['op','shape','center'],op:['add','cut','intersect'],center:'[x,y,z]',
    box:'size:[宽x,高y,深z]',cylinder:'axis:x|y|z，diameter、height',
    extrude:'height，sketch:{plane:"xz",points:[[x,z],...]}，不重复首点的简单多边形，沿 Y 对称拉伸',
    revolve:'sketch:{plane:"ry",points:[[半径,y],...]}，半径0.125–100，y逐点增加≥0.05，绕Y旋转并封口；打孔另用 cut'},
   example:{revision,targetId,parameters:{version:1,unit:'mm',solids}}
  });
 }
 function proposeRecipe(packet,targetId=active.model.id){
  record(packet,['revision','targetId','parameters']);
  verify(packet.revision===revision,'版本已变化，请重新复制任务');
  verify(packet.targetId===targetId,'不能修改其他目标，请重新选择实体');
  const {model}=active;
  if(targetId===model.id)return plan({template:'recipe',parameters:packet.parameters},targetId);
  verify(model.template==='recipe'&&model.parts.some(p=>p.id===targetId),'该实体已不存在');
  const {solids}=compileRecipe(packet.parameters).model.parameters;
  verify(solids.length===1&&solids[0].id===targetId,'只允许修改所选实体，不能重命名或提交其他实体');
  const parameters={...model.parameters,solids:model.parameters.solids.map(s=>s.id===targetId?solids[0]:s)};
  return plan({template:'recipe',parameters},targetId);
 }
 function plan(input,targetId){
  const next=compileScultaRequest(input),before=active.model,after=next.model;
  const switched=before.template!==after.template,diff=[];
  if(switched)diff.push({path:'template',label:'模型模板',before:before.name,after:after.name});
  if(after.template==='recipe')diff.push(...recipeChanges(switched?[]:before.parameters.solids,after.parameters.solids));
  else for(const [key,value] of Object.entries(after.parameters)){
   if(!switched&&before.parameters[key]===value)continue;
   diff.push({path:key,label:catalog[after.template].parameters[key].label+' (mm)',before:switched?null:before.parameters[key],after:value});
  }
  verify(diff.length,'没有尺寸变化');
  const affectedParts=after.parts.filter(p=>switched||JSON.stringify(p)!==JSON.stringify(before.parts.find(b=>b.id===p.id))).map(p=>p.id);
  const removedParts=before.parts.filter(p=>!after.parts.some(q=>q.id===p.id)).map(p=>p.id);
  if(!switched)affectedParts.push(...removedParts);
  const review={id:id(),revision,targetId,diff,affectedParts,removedParts,before,after,source:next.source};
  pending={review,next};return clone(review);
 }
 function propose(packet,targetId=active.model.id){return plan(validate(packet,targetId),targetId)}
 function ensure(key){
  verify(pending&&pending.review.id===key&&pending.review.revision===revision,'建议已过期或已处理');
 }
 function use(next){
  active=next;pending=null;revision=id();return read();
 }
 function move(from,to){
  verify(from.length,'没有可用的历史记录');
  to.push(active);return use(from.pop());
 }
 return Object.freeze({
  read,brief,suggest,propose,revision:()=>revision,recipeBrief,proposeRecipe,
  recipe(parameters){return plan({template:'recipe',parameters},active.model.id)},
  template(name,parameters={}){return plan({template:templateId(name),parameters},active.model.id)},
  editSource(raw,expectedRevision=revision){
   verify(active.model.template!=='recipe','自由建模的生成源码只读，请修改 JSON 参数');
   return propose({revision:expectedRevision,targetId:active.model.id,changes:readDeclarations(raw,active)});
  },
  accept(key){
   ensure(key);past.push(active);if(past.length>limit)past.shift();
   future.length=0;return use(pending.next);
  },
  reject(key){ensure(key);pending=null;return read()},
  undo:()=>move(past,future),redo:()=>move(future,past)
 });
}
