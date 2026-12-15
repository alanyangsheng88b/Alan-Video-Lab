import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeImage, analyzeImageFile } from './image-avatar-analysis.mjs';

function sample({alpha=false, head=34, person=true, top=[25,132,246], crop=false}={}) {
  const width=150, height=crop?115:280;
  const data=new Uint8ClampedArray(width*height*4);
  function rect(cx,cy,w,h,rgb) {
    for (let y=cy;y<cy+h&&y<height;y++) for(let x=cx;x<cx+w;x++) data.set([...rgb,255],4*(x+y*width));
  }
  if(!alpha) rect(0,0,width,height,[247,247,247]);
  if(person){
    const r=Math.round(head*.38);
    rect(75-r,10,r*2,head,[188,124,81]);
    rect(75-r,10,r*2,Math.floor(head*.22),[54,30,8]);
    rect(69,10+head,12,8,[188,124,81]);
    rect(45,18+head,60,80,top);
    rect(49,98+head,52,36,[51,66,76]);
    for(const x of [49,82]){
      rect(x,134+head,19,117-head,[51,66,76]);
      rect(x,251,19,18,[21,23,25]);
    }
  }
  return {data,width,height};
}

test('separates opaque foreground, measures different anatomy and garment colors, does not mutate or persist pixels',()=>{
  const small=sample(), before=small.data.slice();
  const a=analyzeImage(small), b=analyzeImage(sample({head:76,alpha:true,top:[250,57,37]}));
  assert.equal(a.framing,'full');
  assert.ok(b.proportions.headHeight>a.proportions.headHeight+.06);
  assert.equal(a.palette.shirt,'#1984f6');
  assert.equal(b.palette.shirt,'#fa3925');
  assert.equal(a.palette.skin,'#bc7c51');
  assert.equal(a.palette.shoes,'#151719');
  assert.deepEqual(small.data,before);
  assert.ok(JSON.stringify(a).length<6000);
  assert.equal(a.observations.posePoints,0);
  assert.equal(a.observations.facePoints,0);
  assert.ok(a.inferred.some(x=>x.includes('背')));
  assert.equal(b.observations.mask,'alpha');
});

test('portraits infer missing body, reject an empty image, mark crop and allow framing/style corrections',()=>{
  const p=analyzeImage(sample({head:76,crop:true}),{style:'real'});
  assert.notEqual(p.framing,'full');
  assert.ok(p.inferred.some(x=>x.includes('腿')));
  assert.equal(p.style,'real');
  const q=analyzeImage(sample(),{framing:'portrait',style:'chibi'});
  assert.equal(q.framing,'portrait');
  assert.equal(q.style,'chibi');
  assert.throws(()=>analyzeImage(sample({person:false})));
  assert.throws(()=>analyzeImage(sample({person:false,alpha:true})));
  assert.throws(()=>analyzeImage({data:[0],width:11,height:10}));
});

test('provided pose and foreground confidence map used for fitting, unreliable limbs excluded',()=>{
  const img=sample();
  const pose=Array.from({length:33},()=>({x:0,y:0,visibility:.1}));
  const p=(x,y)=>({x,y,visibility:.95});
  [pose[11],pose[12],pose[23],pose[24],pose[25],pose[26],pose[27],pose[28]]=[
    p(.34,.21),p(.66,.21),p(.39,.48),p(.61,.48),p(.4,.72),p(.6,.72),p(.4,.92),p(.6,.92)];
  const mask=Uint8Array.from({length:img.width*img.height},(_,i)=>img.data[4*i]===247?0:255);
  let captured;
  const a=analyzeImage(img,{vision:{pose:{landmarks:pose},segmentation:{...img,data:mask}},onMask:m=>{captured=m;}});
  assert.equal(a.observations.mask,'mediapipe');
  assert.equal(a.observations.posePoints,8);
  assert.equal(captured.data[0],0);assert.equal(captured.data[75+80*img.width],1);
  pose[27].visibility=.1;pose[28].visibility=.1;
  const b=analyzeImage(img,{vision:{pose:{landmarks:pose}}});
  assert.equal(b.observations.posePoints,6);
  assert.ok(b.inferred.some(x=>x.includes('腿')));
});

test('browser entry rejects unsupported contents before decoding and honours abort',async()=>{
  const fake=new Blob(['<svg/>'],{type:'image/png'});
  await assert.rejects(analyzeImageFile(fake),/PNG/);
  const c=new AbortController(); c.abort();
  await assert.rejects(analyzeImageFile(fake,{signal:c.signal}),{name:'AbortError'});
});

test('authored alpha defeats truncated detector mask and identifies a complete cartoon silhouette',()=>{
  const img=sample({alpha:true,head:76});
  const mask=Uint8Array.from({length:img.width*img.height},(_,i)=>i<90*img.width?img.data[i*4+3]:0);
  const face=Array(478);
  face[234]={x:.35,y:.22};face[454]={x:.65,y:.22};face[10]={x:.5,y:.07};face[152]={x:.5,y:.29};
  const a=analyzeImage(img,{vision:{face:{landmarks:face},segmentation:{...img,data:mask}}});
  assert.equal(a.observations.mask,'alpha');
  assert.ok(a.subject.height>.9);
  assert.equal(a.framing,'full');
});

test('identity fitting uses neutral landmarks only; a smile does not widen the avatar bind mouth',()=>{
  const face=Array(478);
  for(const [i,x,y] of [[234,.35,.22],[454,.65,.22],[10,.5,.07],[152,.5,.29],[1,.5,.22],
    [98,.47,.22],[327,.53,.22],[172,.382,.26],[397,.618,.26],[61,.447,.248],[291,.553,.248]])
    face[i]={x,y};
  const fit=smile=>analyzeImage(sample({alpha:true,head:76}),{vision:{face:{landmarks:face,blendshapes:{mouthSmileLeft:smile}}}});
  const neutral=fit(0),smiling=fit(.87);
  assert.equal(neutral.features.noseWidth,.2);
  assert.ok(neutral.features.jawWidth>.7);
  assert.ok(neutral.features.mouthWidth>.33);
  assert.equal(smiling.features.mouthWidth,undefined);
  assert.ok(smiling.inferred.some(x=>x.includes('嘴')));
});

test('a complete cutout rejects pose landmarks with confident ankles at hand height; raw detections remain distinct',()=>{
  const pose=Array.from({length:33},()=>({x:.5,y:.28,visibility:.96}));
  pose[27].y=pose[28].y=.43;
  const a=analyzeImage(sample({alpha:true}),{vision:{pose:{landmarks:pose}}});
  assert.equal(a.observations.rawPosePoints,33);
  assert.equal(a.observations.posePoints,0);
  assert.ok(a.warnings.some(x=>x.includes('舍弃')));
});
