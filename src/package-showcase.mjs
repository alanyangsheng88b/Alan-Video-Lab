import {validateScene} from './scene-ir.mjs';
import {MATERIALS} from './render-profiles.mjs';
export function packageShowcase(kind='generic'){
 if(!['generic','qfn','soic'].includes(kind))throw Error('unknown package family');
 const objects=[],tracks=[],duration=12;
 const add=(id,name,position,scale,color,material,shape='box',opacity=1)=>{objects.push({id,name,shape,position,scale,color,material,rotation:[0,0,0],opacity,detail:['glass','emissive'].includes(material)?0:.48,...MATERIALS[material]})};
 const key=(object,property,values)=>tracks.push({object,property,keys:values.map(([time,value])=>({time,value,ease:'smooth'}))});
 add('floor','展示平台',[0,-.65,0],[8,.2,6],'#26384c','plastic');
 add('board','PCB 阻焊板',[0,-.31,0],[5,.24,3.5],'#12654d','pcb');
 for(let i=0;i<6;i++){const z=-1.25+i*.5;add('padL'+i,'铜焊盘',[-1.48,-.164,z],[.35,.05,.2],'#d0a36a','copper');add('padR'+i,'铜焊盘',[1.48,-.164,z],[.35,.05,.2],'#d0a36a','copper');add('traceL'+i,'PCB 铜走线',[-2,-.17,z],[.75,.04,.075],'#d0a36a','copper');add('traceR'+i,'PCB 铜走线',[2,-.17,z],[.75,.04,.075],'#d0a36a','copper');add('pinL'+i,'封装引脚',[-1.2,.09,z],[.7,.12,.16],'#c2c8d0','metal');add('pinR'+i,'封装引脚',[1.2,.09,z],[.7,.12,.16],'#c2c8d0','metal')}
 add('substrate','封装基板',[0,.03,0],[2.3,.28,2.9],'#375c53','pcb');
 add('die','硅裸片',[0,.24,0],[1,.14,1.1],'#7da4ba','ceramic');
 add('attach','固晶层',[0,.16,0],[1.1,.035,1.2],'#b7b7b7','metal');
 for(let i=0;i<6;i++){for(const sign of [-1,1]){const id='wire'+(sign<0?'L':'R')+i,z=-.43+i*.17;add(id,'键合线',[0,0,0],[1,1,1],'#e8c16a','copper','tube');objects.at(-1).geometry={points:[[sign*.45,.32,z],[sign*.63,.53,z],[sign*1.02,.25,-1.25+i*.5]],radius:.025,segments:16}}}
 add('mold','环氧塑封外壳',[0,.48,0],[2.4,.62,3],'#20272e','package');
 add('glass','透明展示罩',[0,.84,0],[2.5,.12,3.12],'#a4d8ef','glass');
 if(kind==='qfn'){for(const o of objects.filter(o=>/^pin[LR]/.test(o.id))){o.name='QFN 底部端子';o.position[0]*=.94;o.position[1]=-.08;o.scale[0]=.28;o.scale[1]=.08}add('thermalPad','QFN 裸露散热焊盘',[0,-.135,0],[1.1,.045,1.35],'#d1a569','copper')}if(kind==='soic'){for(const o of objects.filter(o=>/^pin[LR]/.test(o.id))){const sign=Math.sign(o.position[0]);o.name='SOIC 鸥翼引脚（示意）';o.scale[0]=.54;add(o.id+'Foot','引脚焊接端',[sign*1.55,-.13,o.position[2]],[.32,.07,.16],'#c2c8d0','metal');add(o.id+'Bend','引脚弯折段',[sign*1.42,-.02,o.position[2]],[.12,.25,.16],'#c2c8d0','metal')}}
 key('mold','position',[[0,[0,.48,0]],[3,[0,.48,0]],[6,[0,1.75,0]],[12,[0,1.75,0]]]);key('mold','opacity',[[0,1],[3,1],[6,.26],[12,.26]]);
 key('glass','opacity',[[0,0],[7,0],[9,.65],[12,.65]]);
 key('@camera','position',[[0,[5,3.5,7]],[4,[3.8,3,5.6]],[8,[2.7,2.8,4.6]],[12,[4.7,3.8,5.8]]]);key('@camera','target',[[0,[0,.1,0]],[5,[0,.25,0]],[12,[0,.5,0]]]);
 return validateScene({version:2,title:({generic:'IC',qfn:'QFN',soic:'SOIC'})[kind]+' 封装内部与 PCB 走线 · 12秒',duration,background:'#0a1422',camera:{position:[5,3.5,7],target:[0,.1,0],fov:37,autoFocus:'die'},cinema:{studio:true,batch:true,section:{object:'mold',axis:'x',keys:[{time:0,value:0},{time:1,value:0},{time:3,value:.65},{time:6,value:0},{time:12,value:0}]},ssao:.45,lut:'film',environment:.8,shadow:true,exposure:1,focus:6,aperture:.08,vignette:.1,bloom:.12,fxaa:true,grade:.14},objects,tracks,captions:[{start:0,end:4,text:'从 PCB 铜走线与封装引脚开始观察'},{start:4,end:8,text:'移开塑封外壳，观察裸片、固晶层与键合线'},{start:8,end:12,text:'键合线连接裸片与封装引脚（定性结构）'}],labels:[{object:'die',text:'硅裸片'},{object:'substrate',text:'封装基板'},{object:'wireL2',text:'键合线'}],signals:[],review:['通用引线键合式封装的定性示意，非特定厂商器件、真实版图或工艺比例。','外壳移开与透明罩用于教学展示，并非真实封装制造步骤。']});
}
