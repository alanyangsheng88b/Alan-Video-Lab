import {packageShowcase} from './package-showcase.mjs';
import {componentGraspScene} from './component-grasp-scene.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {validateScene} from './scene-ir.mjs';
import {assemblyTracks} from './assembly-pro.mjs';
export function chipFilmProject(){
 const start=componentGraspScene();start.title='大A与芯片 · 抓握示意';start.duration=10;start.objects=start.objects.filter(o=>['floor','pointTarget','tray','chip'].includes(o.id));start.presenter.take=start.presenter.take.filter(k=>k.time<4);start.presenter.take.push({...start.presenter.take[0],time:10,mode:'idle'});start.presenter.grasps=[{...start.presenter.grasps[0],start:5.3,end:9.6}];start.captions=[];start.review.push('抓握为程序化附着近似，不是力学仿真。');
 let pkg=packageShowcase('qfn');pkg.duration=15;pkg.title='QFN 封装剖面与装配 · 教学示意';pkg.captions=[];pkg.tracks=pkg.tracks.filter(t=>t.object!=='mold'&&t.object!=='glass'&&t.object!=='@camera');pkg.objects.find(o=>o.id==='glass').opacity=0;
 pkg.cinema.section={object:'mold',axis:'x',cap:true,capColor:'#d69b59',keys:[{time:0,value:0},{time:4,value:.6},{time:8,value:.75},{time:10,value:0},{time:15,value:0}]};
 const track=(object,property,keys)=>({object,property,keys:keys.map(([time,value])=>({time,value,ease:'smooth'}))});
 pkg.tracks.push(track('mold','opacity',[[0,1],[8,1],[10,.2],[13,.2],[15,1]]),track('@camera','position',[[0,[5,3.5,7]],[5,[2.4,1.7,4]],[10,[4,3.5,6]],[15,[5,3.5,7]]]),track('@camera','target',[[0,[0,.1,0]],[5,[0,.25,0]],[15,[0,.45,0]]]));
 pkg=assemblyTracks(pkg,['mold','die','attach','substrate'],{start:10,end:15,distance:2});
 const final=presenterScene('wave');final.title='大A总结';final.duration=5;final.objects=final.objects.filter(o=>['floor','pointTarget'].includes(o.id));final.objects.find(o=>o.id==='pointTarget').opacity=0;final.tracks=[];final.labels=[];final.captions=[];final.presenter.face={blink:true,gaze:.65};final.review=['封装内部为定性教学模型，并非原厂剖面。'];
 const clips=[['intro',0,10,start,7],['section',10,15,pkg,1],['outro',25,5,final,7]].map(([id,start,duration,ir,track])=>({id,start,duration,track,offset:0,kind:'scene',scene:'generated',name:ir.title,ir:validateScene(ir)}));
 const captions=['大家好，我是大A，今天看看芯片。','这是芯片的外部封装。','内部包含硅裸片和连接结构。','引线键合式封装用键合线连接端子。','分开观察封装层，再重新装配。','记住，这是教学示意，不代表所有芯片。'];
 captions.forEach((text,i)=>clips.push({id:'caption-'+i,track:4,kind:'text',name:'科普字幕',text,start:i*5,duration:5,offset:0}));
 return {title:'一颗芯片内部到底有什么？',ratio:'4:3',fps:60,duration:30,clips};
}
