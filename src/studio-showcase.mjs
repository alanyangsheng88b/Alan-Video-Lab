import {presenterScene} from './presenter-scene.mjs';
import {validateScene} from './scene-ir.mjs';
export function studioShowcase(){
 const raw=presenterScene('point');raw.title='大A电影级电子实验室';raw.background='#0b1525';raw.camera={position:[3.35,2.7,6.7],target:[-.18,1.36,0],fov:36,follow:'off'};raw.cinema={studio:true,environment:.7,exposure:1,shadow:true,focus:7.5,aperture:.08,vignette:.14,bloom:.15,fxaa:true,grade:.12};
 const floor=raw.objects.find(o=>o.id==='floor');floor.position=[0,-.09,0];floor.scale=[9,.16,7];floor.color='#293b50';floor.roughness=.74;
 for(const o of raw.objects.filter(o=>o.id.endsWith('Target')))o.opacity=0;for(const o of raw.objects.filter(o=>['source','drain','gate'].includes(o.id))){o.material='metal';o.metalness=.85;o.roughness=.3}
 const box=(id,name,position,scale,color)=>({id,name,shape:'box',position,scale,color,rotation:[0,0,0],opacity:1,metalness:.15,roughness:.65});
 raw.objects.push(box('studioBack','实验室背景墙',[0,1.8,-2.8],[9,3.7,.18],'#182b40'),box('studioPanel','实验室展示板',[.9,1.9,-2.66],[2.8,1.75,.05],'#223b55'),box('studioRail','背景灯带',[.9,2.82,-2.59],[2.85,.045,.05],'#65c8fc'),box('studioRail2','背景灯带下沿',[.9,.99,-2.59],[2.85,.035,.05],'#549bc6'),box('studioDesk','器件展示台',[.85,.31,0],[1.9,.48,1.55],'#32475d'));
 for(let i=0;i<3;i++)raw.objects.push(box('studioPanelLine'+i,'装饰面板线',[-2.8,1.05+i*.56,-2.62],[1.15,.045,.035],'#4b718f'));
 for(const o of raw.objects.filter(o=>o.id.startsWith('studioRail')))o.material='emissive';raw.tracks.push({object:'@camera',property:'position',keys:[{time:0,value:[3.35,2.7,6.7],ease:'smooth'},{time:5,value:[2.6,2.5,6.2],ease:'smooth'},{time:10,value:[3.35,2.7,6.7]}]});raw.presenter.speechAccent=.55;raw.labels=[];raw.captions=[{start:0,end:5,text:'大A说电子 · 今天来认识氮化镓'},{start:5,end:10,text:'AlGaN/GaN 异质结与栅极控制（定性示意）'}];raw.review.push('可编辑程序化实验室几何；移动端阴影为解析近似，不是完整光线追踪。');return validateScene(raw)
}
