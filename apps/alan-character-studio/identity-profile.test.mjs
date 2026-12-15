import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeIdentity, analyzeIdentityFile} from './identity-profile.mjs';

// Synthetic, intentionally simple cutouts to isolate pixel measurements. No private images.
function cutout({head=60,eye=8,apart=21,smile=true,bag=0,cuff=false,shorts=false,fringe=0,side=false,nostip=17}={}) {
  const width=220,height=360,data=new Uint8ClampedArray(width*height*4);
  function box(x0,y0,w,h,color){
    for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)data.set([...color,255],(y*width+x)*4);
  }
  const skin=[237,191,145],ink=[31,24,30],shirt=[42,135,177],denim=[50,76,145],strap=[244,110,22];
  for(let y=-57;y<=57;y++){
    const r=Math.floor(head*Math.sqrt(1-(y/58)**2));
    const nose=side?Math.max(0, Math.round(nostip-Math.abs(y-18)*1.8)):0;
    box(110-r,y+68,2*r+1+nose,1,y< -27?ink:skin);
  }
  for(let x=0;x<fringe;x++)box(95+x,35,2,12+x%7,ink);
  for(const x of side?[135]:[110-apart,110+apart])box(x-eye,75-eye,2*eye,2*eye,ink);
  for(let i=-14;i<=14;i++)box(110+i,100-(smile?Math.round(i*i/33):0),1,3,[128,41,42]);
  box(101,123,18,12,skin);box(74,135,72,95,shirt);
  for(const x of [58,146]){
    box(x,135,16,92,skin);box(x,135,16,cuff?78:32,shirt);
  }
  box(77,230,66,39,denim);
  for(const x of [77,115]){
    box(x,266,28,62,shorts?skin:denim);box(x-3,328,34,22,[46,49,57]);
  }
  if(bag){
    for(let y=0;y<73;y++)box(108+bag*(Math.round(y*.87)-31),136+y,6,1,strap);
    box(90+bag*35,205,40,33,strap);
  }
  return {width,height,data};
}
test('mask-only geometry follows face width, eye size, spacing, smile and fringe, not a file ID',()=>{
  const fn=img=>analyzeIdentity(img,{framing:'full',style:'chibi'});
  const original=cutout(),baseline=original.data.slice();
  const a=fn(original),b=fn(cutout({head:50,eye:5,apart:14,smile:false,fringe:27}));
  assert.equal(a.profile.evidence.eyes,'contrast');
  assert.ok(a.profile.face.widthHeight>b.profile.face.widthHeight);
  assert.ok(a.profile.face.eyeWidth>b.profile.face.eyeWidth);
  assert.ok(a.profile.face.eyeSpacing>b.profile.face.eyeSpacing);
  assert.ok(a.profile.face.smile>b.profile.face.smile);
  assert.ok(a.profile.hair.fringe<b.profile.hair.fringe);
  assert.deepEqual(original.data,baseline);
  assert.ok(!JSON.stringify(a).match(/landmarks|data:|base64|pixelBuffer/));
  assert.ok(JSON.stringify(a).length<6200);
});
test('garment evidence tracks visible cuffs, bare shins and a contrasting diagonal strap ending in a pouch',()=>{
  const a=analyzeIdentity(cutout({shorts:true})).profile.clothing;
  const b=analyzeIdentity(cutout({cuff:true,bag:1})).profile.clothing;
  const c=analyzeIdentity(cutout({cuff:true,bag:-1})).profile.clothing;
  assert.equal(a.bottom,'shorts');assert.equal(b.bottom,'jeans');
  assert.ok(a.sleeveLength<b.sleeveLength);
  assert.equal(a.bag,false);assert.equal(b.bag,true);assert.equal(c.bag,true);
  assert.equal(b.bagSide,'left');assert.equal(c.bagSide,'right');
  assert.equal(b.bagColor,'#f46e16');
});
test('side silhouette constrains depth without changing frontal eye spacing; no profile means inferred depth',()=>{
  const img=cutout(),front=analyzeIdentity(img);
  const a=analyzeIdentity(img,{sideImage:cutout({head:47,side:true})});
  const b=analyzeIdentity(img,{sideImage:cutout({head:68,side:true})});
  assert.equal(front.profile.evidence.depth,'prior');
  assert.equal(a.profile.evidence.depth,'side-silhouette');
  assert.ok(a.profile.face.depth<b.profile.face.depth);
  assert.equal(a.profile.face.eyeSpacing,b.profile.face.eyeSpacing);
  assert.equal(analyzeIdentity(img,{sideImage:img}).profile.evidence.depth,'prior');
  assert.equal(analyzeIdentity(img,{sideImage:cutout()}).profile.evidence.depth,'prior');
  assert.equal(analyzeIdentity(img,{sideImage:cutout({head:47})}).profile.evidence.depth,'prior');
  assert.equal(a.profile.references.side.status,'applied');
  const t=analyzeIdentity(img,{sideImage:cutout({head:47,side:true,nostip:24})});
  assert.ok(t.profile.face.noseDepth>a.profile.face.noseDepth);
});
test('face landmark ratios are used only for an accepted frontal face, and never leak raw points',()=>{
  const img=cutout(),landmarks=Array(478);
  for(const [i,x,y] of [[234,50,72],[454,170,72],[10,110,40],[152,110,125],[1,110,87],
    [468,89,75],[473,131,75],[33,77,75],[133,99,75],[362,121,75],[263,143,75],
    [159,88,70],[145,88,80],[386,132,70],[374,132,80],[98,102,87],[327,118,87]])
    landmarks[i]={x:x/220,y:y/360};
  const a=analyzeIdentity(img,{vision:{face:{landmarks}},style:'real'});
  const art=analyzeIdentity(img,{vision:{face:{landmarks}},style:'chibi'});
  assert.equal(art.profile.evidence.eyes,'landmarks+contrast');
  assert.ok(art.profile.face.eyeOpen>a.profile.face.eyeOpen);
  assert.equal(a.profile.evidence.eyes,'landmarks');
  assert.ok(Math.abs(a.profile.face.eyeWidth-22/120)<.01);
  assert.equal(JSON.stringify(a).includes('"landmarks":['),false);
  landmarks[1].x=150/220;
  assert.notEqual(analyzeIdentity(img,{vision:{face:{landmarks}}}).profile.evidence.eyes,'landmarks');
});
test('reject unsupported input; cancellation before local analysis; never infer missing clothes from portrait pixels',async()=>{
  const c=new AbortController();c.abort();
  await assert.rejects(analyzeIdentityFile(new Blob(['png']),{signal:c.signal}),{name:'AbortError'});
  await assert.rejects(analyzeIdentityFile(new Blob(['jpg'])),/PNG/);
  const p=analyzeIdentity(cutout({bag:1}),{framing:'portrait'});
  assert.equal(p.profile.evidence.clothing,'prior');
  assert.equal(p.profile.clothing.bag,false);
});

test('frontal face-detail slots supply stronger eyes and proportions, not a new outfit or body',()=>{
 const front=cutout({head:61,eye:7,apart:23,cuff:true,bag:1});
 const source=analyzeIdentity(front,{style:'chibi'});
 const detail=cutout({head:62,eye:12,apart:20});
 const region=(img,x,y,w,h,scale=1)=>{
  const width=w*scale,height=h*scale,data=new Uint8ClampedArray(4*width*height);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const p=(x+Math.floor(i/scale)+(y+Math.floor(j/scale))*img.width)*4;
   data.set(img.data.subarray(p,p+4),4*(i+j*width));
  }
  return {width,height,data};
 };
 const faceDetailImage=region(detail,35,5,150,125,2);
 const a=analyzeIdentity(front,{style:'chibi',faceDetailImage});
 assert.equal(a.profile.references.faceDetail.status,'applied');
 assert.ok(a.profile.face.eyeOpen>source.profile.face.eyeOpen||a.profile.face.eyeWidth>source.profile.face.eyeWidth+.03);
 assert.deepEqual(a.profile.clothing,source.profile.clothing);
 assert.equal(a.proportions.legLength,source.proportions.legLength);
 assert.equal(a.proportions.headHeight,source.proportions.headHeight);
 assert.equal(a.profile.references.side.status,'missing');
 assert.equal(analyzeIdentity(front,{faceDetailImage:front}).profile.references.faceDetail.status,'unusable');
 assert.equal(analyzeIdentity(front,{faceDetailImage:cutout()}).profile.references.faceDetail.status,'unusable');
 const side=region(cutout({side:true}),35,5,150,125,2);
 assert.equal(analyzeIdentity(front,{faceDetailImage:side}).profile.references.faceDetail.status,'unusable');
});
