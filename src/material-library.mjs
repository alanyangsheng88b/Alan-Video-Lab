import {validateScene} from './scene-ir.mjs';
import {MATERIALS} from './render-profiles.mjs';
export const MATERIAL_FIELDS=['color','opacity','metalness','roughness','material','detail','physical','maps','uvTransform','mapStrength'];
export function extractMaterial(object){return Object.fromEntries(MATERIAL_FIELDS.filter(k=>object[k]!==undefined).map(k=>[k,structuredClone(object[k])]))}
export function validateMaterial(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!MATERIAL_FIELDS.includes(k)))throw Error('无效材质字段');
 const fixture={version:2,title:'Material validation',duration:1,background:'#101c2b',camera:{position:[3,2,4],target:[0,0,0],fov:38},objects:[{id:'sphere',name:'Material',shape:'sphere',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],...raw}],tracks:[],captions:[],signals:[],labels:[],review:['内部材质参数校验用场景；不代表实测材料光学常数。']};
 return extractMaterial(validateScene(fixture).objects[0]);
}
export function applyMaterial(raw,id,material){
 const s=validateScene(raw),o=s.objects.find(o=>o.id===id),m=validateMaterial(material);if(s.version!==2||!o)throw Error('请选择 Scene IR 2.0 对象');
 if(o.shape==='mesh'&&!o.geometry.uvs&&Object.keys(m.maps??{}).length)throw Error('目标网格无 UV，不能应用贴图材质');
 for(const k of MATERIAL_FIELDS)delete o[k];Object.assign(o,m);return validateScene(s);
}
export function materialAsset(name,material){name=String(name).trim();if(!name||name.length>80)throw Error('材质名称须为 1–80 字符');return {name,material:validateMaterial(material)}}
export function materialScene(material,angle=0){
 const m=validateMaterial(material);return validateScene({version:2,title:'Material preview',duration:1,background:'#142335',camera:{position:[2.7,1.8,3.4],target:[0,0,0],fov:33},objects:[{id:'sphere',name:'材质球',shape:'sphere',position:[0,0,0],rotation:[0,angle,0],scale:[1.7,1.7,1.7],...m}],tracks:[],captions:[],signals:[],labels:[],cinema:{studio:true,environment:1,shadow:false,exposure:1},review:['程序化材质预览；不代表实测材料光学常数。']});
}
export const MATERIAL_SWATCHES=Object.entries({metal:['金属','#aeb8c4'],plastic:['塑料','#65758b'],glass:['玻璃','#c8ecff'],pcb:['PCB 阻焊','#12654d'],package:['环氧塑封','#252b33'],copper:['铜','#c48853'],ceramic:['陶瓷','#dfd8c8'],emissive:['自发光','#43bceb'],solder:['焊锡','#c4c9cf'],silicon:['硅晶圆（示意）','#7187ae'],gold:['镀金','#d5a847']}).map(([id,[name,color]])=>({id,name,material:{color,opacity:1,...MATERIALS[id],material:id,detail:.3}}));
