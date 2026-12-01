import {validateScene} from './scene-ir.mjs';
export function presenterScene(motion='point'){
 const o=(id,name,shape,position,scale,color)=>({id,name,shape,position,scale,color,rotation:[0,0,0],opacity:1,metalness:.15,roughness:.55});
 return validateScene({version:2,title:'大A三维讲解员 · 指向 GaN 芯片',duration:10,background:'#081326',camera:{position:[4.7,2.8,8],target:[0,1.35,0],fov:38},objects:[
 o('floor','演示平台','box',[0,-.08,0],[6,.12,3.2],'#20394f'),
 o('chipBase','GaN 缓冲层','box',[.85,.72,0],[1.7,.48,1.35],'#244d82'),
 o('barrier','AlGaN 势垒','box',[.85,1.02,0],[1.7,.1,1.35],'#75dafa'),
 o('source','源极','box',[.25,1.18,0],[.4,.24,1.1],'#c3d4e4'),
 o('drain','漏极','box',[1.45,1.18,0],[.4,.24,1.1],'#c3d4e4'),
 o('gate','栅极','box',[.85,1.18,0],[.23,.24,1.1],'#f3c166'),
 o('pointTarget','左手 IK 目标','sphere',[-.35,1.42,.1],[.08,.08,.08],'#ffcc66'),
 ...(motion==='point'?[o('rightTarget','右手 IK 目标','sphere',[-1.95,1.25,.2],[.07,.07,.07],'#7dd9ff')]:[])
 ],tracks:[{object:'pointTarget',property:'position',keys:[{time:0,value:[-1.3,.8,.3]},{time:1.5,value:[-.35,1.42,.1]},{time:4,value:[-.25,1.65,.2]},{time:7,value:[-.38,1.35,.1]},{time:10,value:[-1.3,.8,.3]}]}],presenter:{asset:'alan-original',position:[-1.35,0,0],height:2.8,yaw:0,target:'pointTarget',motion,...(motion==='point'?{targets:{RightHand:'rightTarget'}}:{})},captions:[{start:0,end:5,text:'大A：AlGaN/GaN 异质结及栅极控制（定性示意）'},{start:5,end:10,text:'真实原始模型：模型空间 FK 自然动作、指向 IK 与足部接触求解。'}],signals:[],labels:[{object:'gate',text:'栅极 G'},{object:'barrier',text:'AlGaN 势垒'}],review:['真实授权大A模型，原始65关节蒙皮；Alan 3D Lab 模型空间自然摆臂、手腕掌面与指关节约束；四肢支持解析 IK；行走为程序化步态，脚部接触为规划目标，误差在 Inspector 中显示。无口型或语音。','芯片结构定性示意，目标点为手腕位置，不代表精确指尖接触。']});
}
