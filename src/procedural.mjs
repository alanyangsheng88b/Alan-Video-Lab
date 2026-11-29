import {validateScene, sample, IR_SPEC} from './scene-ir.mjs';
// Deterministic, qualitative GaN illustration. No device-level solver.
export function ganScene(seed=42){
 let state=seed>>>0;const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const objects=[],tracks=[],labels=[];const duration=30;
 function add(id,name,shape,position,scale,color,opacity=1){objects.push({id,name,shape,position,scale,color,opacity,rotation:[0,0,0],metalness:.15,roughness:.45});return id}
 function track(object,property,keys){tracks.push({object,property,keys:keys.map(([time,value])=>({time,value}))})}
 add('buffer','GaN 缓冲层','box',[0,-.9,0],[8,1.1,4],'#244d82',.65);
 add('barrier','AlGaN 势垒','box',[0,-.12,0],[8,.25,4],'#75dafa',.48);
 add('source','源极','box',[-3,.35,0],[1.7,.65,3.5],'#c3d4e4');
 add('drain','漏极','box',[3,.35,0],[1.7,.65,3.5],'#c3d4e4');
 add('gate','栅极','box',[0,.32,0],[.8,.55,3.5],'#f3c166');
 add('channel','异质结界面 · 2DEG 示意','box',[0,-.29,0],[7.5,.045,3.4],'#1ed9ff',.55);
 track('channel','opacity',[[0,.15],[5,.15],[9,.65],[19,.65],[24,.15],[30,.15]]);
 for(let i=0;i<36;i++){const x=-3.3+6.6*random(),z=-1.5+3*random(),id='electron'+i;add(id,'电子示意 '+i,'sphere',[x,-.28,z],[.15,.15,.15],'#80faff',.18);
 const keys=[];for(let j=0;j<=12;j++){const t=j*2.5;const travel=Math.max(0,Math.min(t-7,15));keys.push([t,[x+Math.sin(travel*.25+i*.04)*.3,-.28,z]])}track(id,'position',keys);track(id,'opacity',[[0,.15],[5,.15],[9,.95],[19,.95],[24,.15],[30,.15]])}
 track('@camera','position',[[0,[10,7,12]],[8,[7,4.2,9]],[18,[4,3,9]],[30,[10,7,12]]]);
 for(const [object,text] of [['source','源极 S'],['drain','漏极 D'],['gate','栅极 G'],['barrier','AlGaN 势垒'],['channel','2DEG 界面'],['buffer','GaN 缓冲层']])labels.push({object,text});
 const times=[0,5,9,19,24,30];const signal=(name,color,values)=>({name,color,samples:times.map((time,i)=>({time,value:values[i]}))});
 return validateScene({version:1,title:'GaN HEMT · 30 秒异质结科学动画',duration,background:'#07111e',camera:{position:[10,7,12],target:[0,-.2,0],fov:40},objects,tracks,labels,captions:[{start:0,end:5,text:'AlGaN/GaN 异质结可形成二维电子气。'},{start:5,end:9,text:'增强型器件：栅极偏压控制栅下导电通道。'},{start:9,end:19,text:'开启状态：界面载流子参与导电（粒子为符号）。'},{start:19,end:24,text:'栅极偏压降低，栅下通道趋于关闭。'},{start:24,end:30,text:'本动画为定性示意，不代表具体器件参数。'}],signals:[signal('栅极控制（归一化）','#f3c166',[0,0,1,1,0,0]),signal('导通状态（归一化）','#80faff',[0,0,1,1,0,0])],review:['定性增强型 GaN HEMT 示意；非特定器件结构或 TCAD。','电子位置与大小为艺术化标记，波形为归一化控制状态，非实测电压或电流。','未建模极化电荷、栅极工艺、阈值、漏极偏压及电子真实运动。']});
}
export function taskText(prompt,current=null){return '请生成全新的可编辑科学动画，返回完整 Scene IR JSON，不要执行代码或使用外部资源。\n'+IR_SPEC+'\n中文创作任务：'+String(prompt).slice(0,4000)+'\n当前场景（可选）：'+JSON.stringify(current?validateScene(current):null)}
export function inspectFrame(ir,t){t=Math.max(0,Math.min(ir.duration,t));const channels=ir.tracks.map(tr=>({object:tr.object,property:tr.property,value:sample(tr.keys,t),keys:tr.keys.length}));return {t,objects:ir.objects.length,channels,events:[...new Set(ir.tracks.flatMap(tr=>tr.keys.map(k=>k.time)))].sort((a,b)=>a-b),signals:ir.signals.map(s=>({name:s.name,value:sample(s.samples,t)}))}}
