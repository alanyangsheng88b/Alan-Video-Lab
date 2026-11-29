import {presenterScene} from './presenter-scene.mjs';
import {ganScene} from './procedural.mjs';
import {dynamicsScene} from './dynamics.mjs';
import {validateScene} from './scene-ir.mjs';
export function ganCinemaProject(){
 const base=ganScene(42);base.duration=60;base.title='走进 GaN 芯片 · 高频开关定性示意';
 const timeMap=t=>t*35/30;
 for(const tr of base.tracks)for(const k of tr.keys)k.time=timeMap(k.time);
 for(const s of base.signals)for(const k of s.samples)k.time=timeMap(k.time);
 const track=(id,property,keys)=>({object:id,property,keys:keys.map(([time,value])=>({time,value}))});
 base.tracks=base.tracks.filter(t=>t.object!=='@camera'&&!(t.object==='channel'&&t.property==='opacity'));
 base.tracks.push(track('@camera','position',[[0,[12,8,14]],[5,[8,5,10]],[12,[4,3,7]],[20,[3,2.5,7]],[28,[5,4,8]],[35,[8,5,10]],[60,[10,7,12]]]));
 base.tracks.push(track('channel','opacity',[[0,.15],[20,.15],[22,.85],[28,.85],[29,.15],[30,.85],[31,.15],[32,.85],[33,.15],[34,.85],[35,.15],[60,.15]]));
 base.objects.push({...base.objects.find(o=>o.id==='gate'),id:'pgan',name:'p-GaN 栅层（简化）',position:[0,.02,0],scale:[.8,.12,3.5],color:'#d681bb'});
 base.captions=[{start:0,end:5,text:'走进 GaN 芯片：为何适合高频功率开关？'},{start:5,end:12,text:'剖面仅作示意：源极、漏极、栅极及异质结。'},{start:12,end:20,text:'AlGaN/GaN 界面极化可形成高密度二维电子气；粒子是符号。'},{start:20,end:28,text:'以 p-GaN 增强型为例，零栅压时栅下耗尽，正向偏置开启通道。'},{start:28,end:35,text:'较低栅电荷、无体二极管反向恢复有利于高频；波形仅为归一化示意。'},{start:35,end:47,text:'动画技术拆解 · 真实数值采样'},{start:47,end:53,text:'实际法线 / 线性深度 / 对象 ID 渲染通道'},{start:53,end:57,text:'程序化上墨：法线、深度、对象边界与光照'},{start:57,end:60,text:'高频设计还受到寄生参数、驱动、EMI 和热限制。'}];
 base.signals=[{name:'栅控状态（归一化）',color:'#f3c166',samples:[0,20,22,28,29,30,31,32,33,34,35,60].map((time,i)=>({time,value:[0,0,1,1,0,1,0,1,0,1,0,0][i]}))}];
 base.review.push('参考 Infineon GaN HEMT Structure、What is a GaN FET；模型仅示意 p-GaN E-mode 架构，非全部器件。');
 const gan=validateScene(base);
 const raw=dynamicsScene('two-bone');raw.title='IK 骨架求解拆解 · 独立调试模型';
 const add=(id,shape,position,scale,color)=>raw.objects.push({id,name:id,shape,position,scale,color,rotation:[0,0,0],opacity:1,metalness:.1,roughness:.7});
 add('proxyHead','sphere',[-2,1.75,0],[.65,.65,.65],'#d8ac86');add('proxyTorso','box',[-2,.55,0],[.65,1,.4],'#325c82');add('proxyLegA','box',[-2.23,-.25,0],[.26,.7,.26],'#39516b');add('proxyLegB','box',[-1.77,-.25,0],[.26,.7,.26],'#39516b');add('proxyChip','box',[.3,.9,0],[.65,.65,.65],'#39a9ce');
 raw.captions=[{start:0,end:10,text:'独立求解调试模型；红点为实时 IK 目标。'}];
 raw.review.push('无原创角色资产、蒙皮或口型，本场景仅验证 IK 指向。');
 const proxy=validateScene(raw),cloth=validateScene(dynamicsScene('xpbd'));
 const clips=[],addClip=(id,start,duration,ir,offset=0,style='beauty',inspect=false)=>clips.push({id,track:1,kind:'scene',scene:'generated',name:id,start,duration,offset,style,inspect,fadeIn:0,fadeOut:0,ir});
 addClip('01 芯片开场',0,5,gan,0);addClip('02 大A步态实验',5,7,presenterScene('walk'),0);addClip('03 异质结',12,8,gan,12);addClip('04 栅下通道',20,8,gan,20);addClip('05 高频示意',28,7,gan,28);
 addClip('06 大A挥手',35,5,presenterScene('wave'));addClip('07 真实角色 IK 实时数值',40,2,presenterScene(),0,'beauty',true);addClip('07b 独立 IK 求解器拆解',42,2,proxy,5,'beauty',true);addClip('08 XPBD 实时数值',44,3,cloth,0,'beauty',true);addClip('09 角色法线',47,2,presenterScene(),0,'normal');addClip('10 角色深度',49,2,presenterScene(),0,'depth');addClip('11 角色对象 ID',51,2,presenterScene(),0,'id');addClip('12 上墨（非完整 FX）',53,4,gan,53,'ink');addClip('13 总结',57,3,gan,57);
 return {ratio:'16:9',clips};
}
