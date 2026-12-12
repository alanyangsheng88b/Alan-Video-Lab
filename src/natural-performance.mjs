import {visemeTimeline} from './facial-rig.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {naturalPerformanceTake} from './motion-controller.mjs';
import {validateScene} from './scene-ir.mjs';
export function naturalPerformanceScene(){
 const raw=presenterScene('walk');raw.title='大A自然表演 · 30秒';raw.duration=30;raw.tracks=[];raw.labels=[];raw.presenter.take=naturalPerformanceTake();raw.presenter.blendDuration=.35;raw.presenter.collisionStrength=.7;raw.presenter.face={blink:true,gaze:.65};raw.camera.follow='compose';
 const target=raw.objects.find(o=>o.id==='pointTarget');target.position=[.85,1.18,0];target.opacity=0;
 raw.captions=['我是大A，欢迎来到电子实验室。','先走近我们的演示平台。','加快脚步，观察身体的运动。','大家好，今天来认识氮化镓。','第一点，它是一种半导体材料。','第三代半导体适合高频应用。','看这里，这是氮化镓器件的示意。','用拇指和食指模拟捏取小器件。','双手托举，展示较大的电路板。','这就是今天的电子科普演示。'].map((text,i)=>({start:i*3,end:(i+1)*3,text}));
 // Caption-based rehearsal, not audio alignment. Leave a little breath
 // between sentences; imported word timings or narration can replace it.
 raw.presenter.face.visemes=visemeTimeline('',raw.duration,raw.captions.map(({start,end,text})=>({text,start:start+.1,end:end-.12})));
 return validateScene(raw);
}
export function naturalPerformanceProject(){const ir=naturalPerformanceScene();return {ratio:'4:3',fps:60,clips:[{id:'natural-performance',track:7,kind:'scene',scene:'generated',name:ir.title,start:0,duration:30,offset:0,ir}]}}
