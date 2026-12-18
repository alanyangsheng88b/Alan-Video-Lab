import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {buildIdentityObservation} from './identity-observation.mjs';
import {analyzeIdentity} from './identity-profile.mjs';

function art({t=false,profile=false,stroke=false}={}){
 const width=180,height=236,data=new Uint8ClampedArray(width*height*4);
 const alpha=new Uint8Array(width*height);
 const fill=(x,y,w,h,c=[159,112,86])=>{
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){const p=i+j*width;alpha[p]=1;data.set([...c,255],p*4);}
 };
 for(let y=0;y<60;y++){
  const radius=Math.max(2,Math.round(31*Math.sqrt(1-((y-29)/31)**2)));
  fill(90-radius,13+y,radius*2+(profile?Math.max(0,15-Math.abs(y-37)*3):0),1,y<16?[32,25,20]:[232,176,137]);
 }
 if(stroke)fill(2,5,9,9);
 fill(79,67,22,14);
 fill(66,80,48,58,[50,147,148]);
 if(t){fill(24,80,52,15);fill(104,80,52,15)}
 else {fill(58,80,12,57);fill(110,80,12,57)}
 fill(67,137,46,17,[47,85,142]);fill(67,153,18,55,[47,85,142]);fill(95,153,18,55,[47,85,142]);
 fill(64,207,22,10,[29,31,34]);fill(94,207,22,10,[29,31,34]);
 if(profile)fill(103,46,9,10,[35,28,25]);
 else for(const x of [76,95])fill(x,46,9,10,[35,28,25]);
 fill(86,62,10,3,[121,55,32]);
 return {width,height,data,alpha};
}

const capture=(img,extras={})=>{
 let sample;
 const a=analyzeIdentity(img,{style:'chibi',framing:'full',...extras,onObservation:v=>sample=v});
 return [a,sample];
};

test('opt-in caches only a normalized aspect-ratio-preserving foreground and frontend landmarks',()=>{
 const original=art({stroke:true}),[a,b]=capture(original);
 assert.ok(b.trusted,JSON.stringify(b.reasons));
 assert.equal(b.width,128);assert.equal(b.height,192);
 assert.equal(b.mask.length,b.width*b.height);
 assert.equal(b.mask[0],0);
 assert.ok(b.features.head.height>30);
 assert.ok(b.features.eyes.length===2&&b.features.eyes[0].x<b.features.eyes[1].x);
 assert.equal(b.pose.category,'lowered-arms');
 assert.ok(b.features.pants.width>15);
 assert.equal(a.observation,undefined);
 assert.deepEqual(a,analyzeIdentity(original,{style:'chibi',framing:'full'}));
 assert.ok(!Object.keys(b).some(k=>['data','image','rgba','landmarks'].includes(k)));
 assert.ok(Math.abs(b.bounds.width/b.bounds.height-a.subject.width*180/(a.subject.height*236))<.02);
 assert.ok(!a.observations.silhouette);
});
test('T-arm and side silhouette uncertainty are distinguished without inference from a file name',()=>{
 const [a,tee]=capture(art({t:true}));
 assert.equal(tee.pose.category,'t-pose');
 assert.equal(tee.alignment,'frontal');
 const [,side]=capture(art({profile:true}));
 assert.equal(side.alignment,'ambiguous');
 assert.equal(side.trusted,false);
 assert.ok(!side.features.eyes);
 assert.ok(side.reasons.includes('front-not-confirmed'));
 assert.equal(a.framing,'full');
});
test('missing or ambiguous references never overwrite a valid original; invalid observation input is gated',()=>{
 const base=capture(art())[1];
 assert.deepEqual(capture(art(),{sideImage:art({profile:true})})[1].mask,base.mask);
 assert.equal(buildIdentityObservation(null,{}),null);
});
test('repository-authored Q hoodie provides a usable lowered-arms silhouette; authored side does not pass as frontal',async()=>{
 const render=name=>readFile(new URL('../../tools/character-studio/fixtures/identity/synthetic-'+name+'.svg',import.meta.url))
  .then(file=>sharp(file).resize({width:480}).webp({quality:88}).toBuffer())
  .then(file=>sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true}))
  .then(({data,info})=>({...info,data}));
 const [analysis,hood]=capture(await render('hood'));
 assert.equal(hood.trusted,true,JSON.stringify(hood.reasons));
 assert.equal(hood.pose.category,'lowered-arms',JSON.stringify(hood.pose));
 assert.ok(hood.features.eyes&&hood.features.mouth);
 assert.equal(analysis.profile.hair.foreheadProfile.length,7);
 assert.ok(analysis.profile.hair.foreheadProfile.filter(Number.isFinite).length>=4);
 assert.ok(analysis.profile.hair.foreheadProfile.some((v,i)=>v!=null&&i>0&&v!==analysis.profile.hair.foreheadProfile[i-1]));
 const [sideResult,side]=capture(await render('profile'));
 assert.equal(sideResult.profile.hair.foreheadProfile,undefined);
 assert.equal(side.trusted,false);
});
