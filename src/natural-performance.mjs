import {presenterScene} from './presenter-scene.mjs';
import {naturalPerformanceTake} from './motion-controller.mjs';
import {validateScene} from './scene-ir.mjs';
export function naturalPerformanceScene(){
 const raw=presenterScene('walk');raw.title='大A自然表演 · 30秒';raw.duration=30;raw.tracks=[];raw.labels=[];raw.presenter.take=naturalPerformanceTake();raw.presenter.blendDuration=.35;raw.presenter.collisionStrength=.7;raw.presenter.face={blink:true,gaze:.65};raw.camera.follow='compose';
 const target=raw.objects.find(o=>o.id==='pointTarget');target.position=[.85,1.18,0];target.opacity=0;
 raw.captions=['自然待机','行走','跑步','挥手','数字一','数字三','指向 GaN 芯片','捏取手势','双手托举','自然讲解'].map((text,i)=>({start:i*3,end:(i+1)*3,text}));
 return validateScene(raw);
}
export function naturalPerformanceProject(){const ir=naturalPerformanceScene();return {ratio:'4:3',fps:60,clips:[{id:'natural-performance',track:7,kind:'scene',scene:'generated',name:ir.title,start:0,duration:30,offset:0,ir}]}}
