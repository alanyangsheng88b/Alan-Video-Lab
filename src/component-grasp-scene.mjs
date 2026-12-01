import {presenterScene} from './presenter-scene.mjs';
import {validateScene} from './scene-ir.mjs';
import {meshGraspCandidates} from './component-grasp.mjs';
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

// Non-destructive single-part presentation shot. Keep imported CAD source unchanged.
export function cadGraspScene(raw,object,{side='Left',axis=null}={}){
 const source=validateScene(raw),o=source.objects.find(v=>v.id===object);if(!source.cad||o?.shape!=='mesh'||o.parent)throw Error('请选择独立 CAD 网格');if(!['Left','Right'].includes(side))throw Error('无效抓握手');
 const positions=o.geometry.positions,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<positions.length;i++){const k=i%3,v=positions[i];lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v)}const sizes=hi.map((v,k)=>v-lo[k]),span=Math.max(...sizes);if(!(span>1e-8))throw Error('无有效器件尺寸');const factor=.22/span,geometry={...structuredClone(o.geometry),positions:positions.map(v=>v*factor)};
 const candidates=meshGraspCandidates(geometry),candidate=axis==null?candidates[0]:candidates.find(v=>v.axis===axis);if(!candidate)throw Error('该轴没有有效表面抓握候选');
 const s=componentGraspScene(),part={...structuredClone(o),id:'cadHeldPart',name:o.name,position:[-.95,1.18,.48],rotation:[0,0,0],scale:[1,1,1],geometry};s.title=('大A器件展示 · '+o.name).slice(0,100);s.duration=10;s.objects=s.objects.filter(v=>['floor','pointTarget'].includes(v.id));s.objects.push(part);s.presenter.position=[-1.35,0,0];s.presenter.take=[{time:0,position:[-1.35,0,0],yaw:0,phase:0,mode:'idle',actionTime:0},{time:1,position:[-1.35,0,0],yaw:0,phase:0,mode:'pinch',actionTime:0},{time:8,position:[-1.35,0,0],yaw:0,phase:0,mode:'idle',actionTime:0},{time:10,position:[-1.35,0,0],yaw:0,phase:0,mode:'idle',actionTime:0}];s.presenter.grasps=[{object:part.id,side,type:'chip',start:1.2,end:7.8,place:[-.95,1.18,.8],vertices:candidate.vertices}];
 s.camera={position:[2.8,2.2,5.6],target:[-.95,1.35,.3],fov:38,autoFocus:part.id,follow:'off',shot:'wide'};s.tracks=[{object:'@camera',property:'position',keys:[{time:0,value:[2.8,2.2,5.6],ease:'smooth'},{time:3,value:[.35,1.95,3.2],ease:'smooth'},{time:6,value:[-.05,1.85,3],ease:'smooth'},{time:10,value:[2.8,2.2,5.6],ease:'smooth'}]},{object:'@camera',property:'target',keys:[{time:0,value:[-.95,1.35,.3],ease:'smooth'},{time:3,value:[-1,1.6,.35],ease:'smooth'},{time:6,value:[-1,1.6,.35],ease:'smooth'},{time:10,value:[-.95,1.35,.3],ease:'smooth'}]}];
 s.captions=[{start:0,end:2,text:'大A：实际导入器件外形'},{start:2,end:7.8,text:'表面候选抓握与展示（骨骼接触近似）'},{start:7.8,end:10,text:'释放至预设位置'}];s.cad={format:source.cad.format,filename:source.cad.filename,mmPerUnit:source.cad.mmPerUnit/factor,dimensionsMm:sizes.map(v=>v*source.cad.mmPerUnit),classification:source.cad.classification,...Object.fromEntries(['partNumber','source','license'].filter(k=>source.cad[k]).map(k=>[k,source.cad[k]]))};s.review=['选定原始导入网格的独立展示副本；模型相对角色为教学缩放，不代表真实手持尺寸，毫米换算保持源网格尺寸。','接触候选来自网格顶点；指尖使用骨骼末端或代理，不保证力闭合、无穿模或真实摩擦。','抓取、持有及释放为确定性运动学动画，不是刚体接触仿真。'];return validateScene(s);
}
