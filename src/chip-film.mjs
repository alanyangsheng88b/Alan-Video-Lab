import {packageShowcase} from './package-showcase.mjs';
import {componentGraspScene} from './component-grasp-scene.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {validateScene} from './scene-ir.mjs';
import {assemblyTracks} from './assembly-pro.mjs';
import {meshGraspCandidates} from './component-grasp.mjs';
const track=(object,property,keys)=>({object,property,keys:keys.map(([time,value])=>({time,value,ease:'smooth'}))});
// Original closed teaching mesh, not a reverse-engineered manufacturer package.
const cube=()=>({positions:[-.5,-.5,-.5,.5,-.5,-.5,.5,.5,-.5,-.5,.5,-.5,-.5,-.5,.5,.5,-.5,.5,.5,.5,.5,-.5,.5,.5],indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]});
function teachingMesh(o){o.shape='mesh';o.geometry=cube();return o}
export function chipFilmProject(){
 const intro=componentGraspScene();intro.title='01 · 大A开场与芯片外形';intro.duration=10;intro.objects=intro.objects.filter(o=>['floor','pointTarget','tray','chip'].includes(o.id));intro.presenter.take=[{time:0,position:[-1.35,0,0],yaw:0,phase:0,mode:'explain',actionTime:0},{time:4.5,position:[-1.35,0,0],yaw:0,phase:0,mode:'pinch',actionTime:0},{time:10,position:[-1.35,0,0],yaw:0,phase:0,mode:'idle',actionTime:0}];
 const chip=teachingMesh(intro.objects.find(o=>o.id==='chip'));chip.scale=[.18,.05,.15];chip.material='package';chip.detail=.35;chip.color='#26323c';chip.metalness=0;chip.roughness=.7;
 const candidate=meshGraspCandidates(chip.geometry,chip.scale)[0];intro.presenter.grasps=[{...intro.presenter.grasps[0],start:4.6,end:9.8,vertices:candidate.vertices}];intro.presenter.face={blink:true,gaze:.7};intro.captions=[];intro.camera={position:[3.5,2.5,6.5],target:[-.9,1.3,.3],fov:36,autoFocus:'chip',follow:'off',shot:'wide'};intro.tracks=[track('@camera','position',[[0,[3.5,2.5,6.5]],[4,[2.4,2.15,5]],[8,[.65,1.85,3.05]],[10,[.65,1.85,3.05]]]),track('@camera','target',[[0,[-.9,1.3,.3]],[4,[-1,1.4,.3]],[10,[-1,1.5,.35]]])];intro.review=['原创建模的封装教学网格，非原厂 CAD；手部接触为骨骼代理及运动学附着，闭合网格检测仅衡量采样点内部深度，不代表皮肤无穿模。'];
 const pkg=packageShowcase('generic');pkg.title='02 · 芯片封装剖切与键合';pkg.duration=10;pkg.captions=[];pkg.tracks=[];pkg.objects.find(o=>o.id==='glass').opacity=0;
 // Replace the box primitive with actual indexed triangle geometry to exercise Section 4.0.
 teachingMesh(pkg.objects.find(o=>o.id==='mold'));const die=pkg.objects.find(o=>o.id==='die');die.material='silicon';die.metalness=.55;die.roughness=.24;die.color='#7187ae';
 for(const o of pkg.objects.filter(o=>o.id.startsWith('wire'))){o.material='gold';o.metalness=.97;o.roughness=.22;const end=o.geometry.points.at(-1);end[1]=.15;end[0]=Math.sign(end[0])*1.02}
 pkg.cinema={...pkg.cinema,batch:false,section:{object:'mold',axis:'x',cap:true,capColor:'#d69b59',keys:[{time:0,value:0},{time:1,value:.13},{time:4,value:.82},{time:5,value:.82},{time:7,value:0},{time:10,value:0}]}};
 pkg.tracks=[track('mold','position',[[0,[0,.48,0]],[5,[0,.48,0]],[7,[0,1.75,0]],[10,[0,1.75,0]]]),track('mold','opacity',[[0,1],[5,1],[7,.2],[10,.2]]),track('@camera','position',[[0,[5,3.5,7]],[4,[2.4,1.7,4]],[7,[3,2.8,4.5]],[10,[2.8,2.6,4.4]]]),track('@camera','target',[[0,[0,.1,0]],[4,[0,.25,0]],[10,[0,.25,0]]])];
 pkg.review=['通用引线键合式封装教学示意，非特定厂商 CAD 或真实版图。封装基板、裸片、固晶层及键合线是简化结构；并非全部芯片使用引线键合。','外壳为闭合三角网格；剖面由 Section 4.0 实时求交封口。'];
 let exploded=structuredClone(pkg);exploded.title='03 · 层级分解与复原';exploded.duration=5;exploded.tracks=[];delete exploded.cinema.section;exploded.objects.find(o=>o.id==='mold').opacity=.35;exploded.tracks=[track('@camera','position',[[0,[4.8,3.8,6.6]],[2.5,[4.4,3.7,5.8]],[5,[4.8,3.8,6.6]]]),track('@camera','target',[[0,[0,.4,0]],[5,[0,.4,0]]])];exploded=assemblyTracks(exploded,['mold','die','attach','substrate'],{start:0,end:5,distance:1.6});exploded.review.push('爆炸图将部件人为分离，键合线不是制造过程中的实际运动。');
 const final=presenterScene('wave');final.title='04 · 大A总结';final.duration=5;final.objects=final.objects.filter(o=>['floor','pointTarget'].includes(o.id));final.objects.find(o=>o.id==='pointTarget').opacity=0;final.tracks=[];final.labels=[];final.captions=[];final.presenter.face={blink:true,gaze:.65};final.review=['封装内部为定性教学模型，并非原厂剖面。'];
 const clips=[['intro',0,10,intro,7],['section',10,10,pkg,1],['exploded',20,5,exploded,1],['outro',25,5,final,7]].map(([id,start,duration,ir,track])=>({id,start,duration,track,offset:0,kind:'scene',scene:'generated',name:ir.title,ir:validateScene(ir)}));
 const captions=['我是大A，带你看看芯片里面有什么。','这层外壳保护内部结构。','切开外壳，可以看到硅裸片和固晶层。','部分芯片用键合线连接裸片和端子。','分开观察各层，再把它们复原。','封装形式很多，这是简化的教学示意。'];
 captions.forEach((text,i)=>clips.push({id:'caption-'+i,track:4,kind:'text',name:'科普字幕',text,start:i*5,duration:5,offset:0}));
 return {title:'一颗芯片内部到底有什么？',ratio:'4:3',fps:60,duration:30,clips};
}
