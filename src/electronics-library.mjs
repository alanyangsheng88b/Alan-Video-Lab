import {validateScene} from './scene-ir.mjs';
import {ganScene} from './procedural.mjs';
const C={blue:'#244d82',cyan:'#75dafa',gold:'#f3c166',metal:'#c3d4e4',green:'#23836e',purple:'#d681bb',dark:'#253847'};
export const ELECTRONICS=[['gan','GaN HEMT'],['sic','SiC MOSFET'],['mosfet','硅 MOSFET'],['adc','SAR ADC'],['opamp','运算放大器'],['pcb','多层 PCB']];
export function classifyTopic(text){const s=String(text);if(/GaN|氮化镓|2DEG/i.test(s))return 'gan';if(/SiC|碳化硅/i.test(s))return 'sic';if(/ADC|模数|逐次逼近/i.test(s))return 'adc';if(/运放|运算放大|op.?amp/i.test(s))return 'opamp';if(/PCB|印制电路|电路板/i.test(s))return 'pcb';if(/MOSFET|场效应|MOS管/i.test(s))return 'mosfet';return null}
export function electronicsScene(kind,options={}){
 if(!ELECTRONICS.some(x=>x[0]===kind))throw Error('未知科学模型');
 const duration=Math.max(4,Math.min(60,Number(options.duration)||10)),spread=Math.max(0,Math.min(2,Number(options.explode)||0)),cut=Math.max(.15,Math.min(1,Number(options.section)||1));
 if(kind==='gan'){const s=ganScene();s.version=2;s.title='GaN HEMT · 参数化异质结';
  // Normalize first: the final sample must be exactly duration, even for 31 / 30.
  const sourceDuration=s.duration,retime=t=>(t/sourceDuration)*duration;
  for(const tr of s.tracks)for(const k of tr.keys)k.time=retime(k.time);
  for(const sig of s.signals)for(const k of sig.samples)k.time=retime(k.time);
  s.captions=s.captions.map(c=>({...c,start:retime(c.start),end:retime(c.end)}));
  s.duration=duration;for(const o of s.objects){if(o.shape==='box'){o.scale[2]*=cut;o.position[1]+=spread*(o.id==='gate'?1.5:o.id==='barrier'?.5:0)}else{o.position[2]*=cut}}for(const tr of s.tracks.filter(t=>t.object.startsWith('electron')&&t.property==='position'))for(const k of tr.keys)k.value[2]*=cut;s.review.push('剖面为缩减显示深度，爆炸图为部件分离，不是工艺尺度。');return validateScene(s)}
 const objects=[],tracks=[],labels=[],captions=[],review=['定性结构或功能框图，不是特定器件的版图、SPICE 或 TCAD 结果。'];
 const add=(id,name,pos,scale,color,shape='box',opacity=1)=>{objects.push({id,name,shape,position:pos,scale,color,opacity,rotation:[0,0,0],metalness:.2,roughness:.5});return id};
 const label=(id,text)=>labels.push({object:id,text});const tr=(object,property,keys)=>tracks.push({object,property,keys:keys.map(([time,value])=>({time,value,ease:'smooth'}))});
 const cap=text=>captions.push({start:0,end:duration,text});
 if(kind==='mosfet'){
 // Toshiba, "How do N-channel MOSFETs work?" lateral enhancement-mode example:
 // https://toshiba.semicon-storage.com/us/semiconductor/knowledge/faq/mosfet/how-do-n-channel-mosfets-work.html
 // Assembled silicon occupies a single continuous volume; the front cut exposes
 // the inlaid regions rather than showing floating doped slabs. Dimensions
 // and the thin surface highlight are exaggerated, not a process cross-section.
 const depth=3*cut, silicon='#5478a8', implant='#46b2bc';
 const slab=(id,name,x0,x1,y0,y1,z=depth,color=silicon)=>add(id,name,
   [(x0+x1)/2,(y0+y1)/2,0],[x1-x0,y1-y0,z],color);
 slab('substrate','p 型硅衬底',-2.9,2.9,-1.15,-.34);
 slab('body-left','p 型体区 · 左侧',-2.9,-2,-.34,0);
 slab('surface-body','p 型体区 · 栅下',-.8,.8,-.34,0);
 slab('body-right','p 型体区 · 右侧',2,2.9,-.34,0);
 slab('source','n+ 源区',-2,-.8,-.34,0,depth,implant);
 slab('drain','n+ 漏区',.8,2,-.34,0,depth,implant);
 slab('source-contact','源极 S',-1.72,-1.1,0,.25,depth*.73,C.metal);
 slab('drain-contact','漏极 D',1.1,1.72,0,.25,depth*.73,C.metal);
 slab('body-contact','体端 B',-2.82,-2.19,0,.25,depth*.73,C.metal);
 slab('oxide','栅氧化绝缘层',-1.02,1.02,spread*.21,.075+spread*.21,depth,'#c18bce');
 slab('gate','栅极 G',-.94,.94,.075+spread*.7,.37+spread*.7,depth*.9,C.gold);
 // Front-face teaching overlay: depict inversion on the silicon side,
 // not a separate physical layer between oxide and silicon.
 const channel=add('channel','反型沟道 · 条件示意',[0,-.018,depth/2+.01],[1.6,.024,.02],'#80e6ac');
 objects.find(o=>o.id===channel).opacity=0;
 const showCarriers=options.carriers===true;
 const [inversionReady,biasOn,biasOff,gateLowered,off]=[.34,.43,.70,.74,.84];
 const at=fraction=>duration*fraction;
 tr(channel,'opacity',[[0,0],[at(.2),0],[at(inversionReady),.86],[at(showCarriers?gateLowered:.68),.86],[at(off),0],[duration,0]]);
 for(const id of ['gate','source-contact','drain-contact','body-contact','oxide','channel']){
   label(id,objects.find(o=>o.id===id).name);
 }
 if(showCarriers){
  // Front-face direction markers in the silicon, not simulated carriers.
  // Inversion precedes drain bias; removing the bias precedes lowering the gate.
  for(let i=0;i<4;i++){
   const y=-.055,z=depth/2+.055,from=-1.5+i*.16,to=1.06+i*.16;
   const marker=add('carrier-marker-'+i,'电子漂移方向标记（定性）',[from,y,z],[.09,.09,.09],'#eef9ff','sphere',0);
   tracks.push({object:marker,property:'position',keys:[
    {time:at(biasOn),value:[from,y,z],ease:'linear'},
    {time:at(biasOff),value:[to,y,z],ease:'linear'},
   ]});
   tr(marker,'opacity',[[0,0],[at(biasOn),0],[at(biasOn+.03),.9],[at(biasOff-.03),.9],[at(biasOff),0],[duration,0]]);
  }
  const cue=(begin,end,text)=>captions.push({start:at(begin),end:at(end),text});
  cue(0,inversionReady,'栅压尚未形成连续反型沟道；栅氧保持绝缘。');
  cue(inversionReady,biasOn,'栅压足够高，先形成反型沟道；此时漏源等势，无净漂移。');
  cue(biasOn,biasOff,'漏极为正且漏源电压较低，电子从源区移向漏区；常规电流方向相反。');
  cue(biasOff,1,'撤去漏源偏压，净漂移停止；随后降低栅压，反型沟道消退。');
  review.push('前剖面标记仅表示低正漏源偏压时的电子漂移方向，不代表数量、浓度、路径尺度、速度或电流强度；不穿过栅氧。');
 }else cap('简化平面 NMOS：栅氧隔离，栅压形成反型沟道。');
 review.push('依据东芝《Understanding MOSFET Operation Principles and Mechanisms》中的横向增强型示例；教学非比例，不代表芯片制造尺寸或特定导通阈值。','以源极为参考，足够正栅压形成沟道，栅氧仍绝缘。绿色只标示反型沟道形成或消失，不显示电流、速度、损耗或仿真值；独立体端的动画不代表封装引脚数。');
 }else if(kind==='sic'){
 add('substrate','n+ SiC 衬底',[0,-1,0],[5,.65,3*cut],C.blue);
 add('drift','n− 漂移区',[0,-.45,0],[5,.55,3*cut],C.cyan);add('drain','背面漏极 D',[0,-1.44-spread*.3,0],[5,.16,3*cut],C.metal);for(const sign of [-1,1])add('body'+(sign+1),'p 型体区',[sign*1.6,-.04,0],[1.45,.28,3*cut],C.purple);
 add('source','源区 S',[-1.55,-.3,0],[1.3,.45,3*cut],C.cyan);add('oxide','栅氧化层',[0,.07+spread*.2,0],[1.6,.08,3*cut],C.purple);add('gate','栅极 G',[0,.29+spread,0],[1.6,.32,3*cut],C.gold);add('channel','反型沟道（示意）',[0,-.08,0],[1.9,.055,2.9*cut],C.green,'box',.12);
 tr('channel','opacity',[[0,.12],[duration*.3,.85],[duration*.7,.85],[duration,.12]]);for(const id of ['source','drain','gate','oxide','channel'])label(id,objects.find(o=>o.id===id).name);
 cap('垂直功率 SiC MOSFET：栅极控制沟道，漂移区承担阻断电压。');review.push('简化垂直结构，不代表所有沟槽/平面 SiC 工艺。')
 }else if(kind==='pcb'){
 for(let i=0;i<4;i++){const y=-.6+i*(.35+spread*.35);add('layer'+i,i%2?'介质层':'铜层',[0,y,0],[5,i%2?.28:.06,3*cut],i%2?C.green:C.gold,'box',i%2?.75:1);label('layer'+i,i%2?'介质':'铜层')}
 for(let i=0;i<3;i++){add('via'+i,'镀铜过孔',[i-1,.0+spread*.5,0],[.16,1.3+spread, .16],C.gold,'cylinder');add('trace'+i,'顶层走线',[0,.65+spread*1.1,(i-1)*.65*cut],[3,.05,.11],C.gold)}
 add('package','IC 封装',[0,1.04+spread*1.4,0],[1.6,.45,1.1*cut],C.dark);label('package','IC 封装');label('via1','导通孔');cap('多层 PCB：铜层负责互连，介质绝缘，过孔连接不同层。');review.push('层叠与过孔为教学示意，不代表阻抗或实际制造尺寸。')
 }else{
 const isADC=kind==='adc',names=isADC?[['input','模拟输入'],['sample','采样保持'],['dac','DAC'],['compare','比较器'],['sar','SAR 逻辑'],['output','数字码']]:[['plus','同相输入 +'],['minus','反相输入 −'],['diff','差分输入级'],['gain','高增益级'],['output','输出级']];
 names.forEach(([id,name],i)=>{const x=(i-(names.length-1)/2)*1.25,y=i%2?.25:-.2;add(id,name,[x,y,0],[1.1,.8,.8*cut],i===0?C.green:i===names.length-1?C.gold:C.blue);label(id,name);tr(id,'opacity',[[0,.4],[duration*(i+1)/(names.length+1),1],[duration,1]])});
 cap(isADC?'SAR ADC：采样后以 DAC 与比较器逐位决定数字码。':'运放简化功能级：差分输入、高增益和输出驱动。');review.push('功能框图不是晶体管级电路；未求解闭环增益、噪声或采样误差。');
 }
 tr('@camera','position',[[0,[7,4,9]],[duration*.5,[4.8,3.2,7]],[duration,[7,4,9]]]);return validateScene({version:2,title:ELECTRONICS.find(x=>x[0]===kind)[1]+' · 参数化科学模型',duration,background:'#081326',camera:{position:[7,4,9],target:[0,0,0],fov:40},objects,tracks,captions,signals:[],review,labels})
}
