import {presenterScene} from './presenter-scene.mjs';
import {validateScene} from './scene-ir.mjs';
export function componentGraspScene(){
 const raw=presenterScene('walk');raw.title='电子器件抓握实验 · 16秒';raw.duration=16;raw.tracks=[];raw.labels=[];raw.signals=[];
 raw.objects=raw.objects.filter(o=>['floor','pointTarget'].includes(o.id));raw.objects.find(o=>o.id==='pointTarget').opacity=0;
 const object=(id,name,shape,position,scale,color)=>({id,name,shape,position,scale,color,rotation:[0,0,0],opacity:1,metalness:.05,roughness:.6});
 raw.objects.push(object('tray','器件托盘','box',[-.62,.78,.48],[1.42,.12,.75],'#304a61'));
 const list=[['chip','芯片','box',[.14,.04,.12],'#152238'],['resistor','电阻','cylinder',[.065,.16,.065],'#c7aa74'],['capacitor','电容','cylinder',[.13,.18,.13],'#367eaa'],['pcb','PCB','box',[.34,.035,.23],'#1c9c64']];
 raw.presenter.position=[-1.35,0,0];raw.presenter.take=list.map(([id],i)=>({time:i*4,position:[-1.35,0,0],yaw:0,phase:0,mode:id==='pcb'?'lift':id==='capacitor'?'grip':'pinch',actionTime:0}));raw.presenter.take.push({...raw.presenter.take.at(-1),time:16});
 raw.presenter.face={blink:true,gaze:.65};raw.presenter.collisionStrength=.55;raw.presenter.footLock=.8;raw.presenter.blendDuration=.3;
 raw.presenter.grasps=list.map(([id,name,shape,scale,color],i)=>{const p=[-1.12+i*.28,.86+scale[1]/2,.42];raw.objects.push(object(id,name,shape,p,scale,color));return {object:id,side:'Left',type:id,start:i*4+.55,end:i*4+3.65,place:[p[0],p[1],.76]}});
 raw.camera={position:[3.5,2.5,6.5],target:[-.9,1.3,.3],fov:36,follow:'off'};
 raw.captions=list.map(([id,name],i)=>({start:i*4,end:i*4+4,text:name+'：接近、抓握、移动、释放'}));
 raw.review=['器件几何为定性示意；手部接触基于骨骼指尖代理与确定性附着，不是接触力或刚体仿真。','PCB 为单手掌面托举近似，释放为预设落点，不模拟重力跌落。'];
 return validateScene(raw);
}
