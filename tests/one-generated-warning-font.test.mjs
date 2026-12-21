import assert from 'node:assert/strict';
import test from 'node:test';
import {generatedOverlay} from '../src/generated-runtime.js';

test('the non-cinematic scientific warning uses explicit CJK fallback without changing adjacent text',()=>{
 const stack=[], draws=[];
 const g={
  save(){stack.push(this.font)},restore(){this.font=stack.pop()},
  fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},
  fillText(text){draws.push({text,font:this.font})}
 };
 generatedOverlay(g,{title:'CAD',duration:2,objects:[],captions:[{start:0,end:2,text:'caption'}],signals:[]},0,1280,720,[{text:'label',x:.5,y:.5}]);
 assert.deepEqual(draws,[
  {text:'CAD',font:'bold 36px sans-serif'},
  {text:'科学示意 · 未经专家审核',font:'23px "PingFang SC","Noto Sans CJK SC",sans-serif'},
  {text:'label',font:'23px sans-serif'},{text:'caption',font:'23px sans-serif'}
 ]);
});
