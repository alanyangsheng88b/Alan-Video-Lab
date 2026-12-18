import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {analyzeIdentity} from './identity-profile.mjs';

const source=(name)=>readFile(new URL('../../tools/character-studio/fixtures/identity/synthetic-'+name+'.svg',import.meta.url))
 .then(b=>sharp(b).resize({width:480}).webp({quality:86}).toBuffer())
 .then(b=>sharp(b).ensureAlpha().raw().toBuffer({resolveWithObject:true})).then(({data,info})=>({...info,data}));

test('canonical hoodie/short cutouts retain distinct observed garments and seasonal sleeve shapes',async()=>{
 let obs;
 const hood=analyzeIdentity(await source('hood'),{style:'chibi',framing:'full',onObservation:x=>obs=x});
 const tee=analyzeIdentity(await source('short'),{style:'cartoon',framing:'full'});
 const h=hood.profile,t=tee.profile;
 assert.equal(h.clothing.top,'hoodie');
 assert.equal(h.clothingEvidence.top.status,'observed');
 assert.equal(h.clothingEvidence.top.category,'hoodie');
 assert.equal(h.clothingEvidence.bottom.category,'long-pants');
 assert.equal(h.clothingEvidence.bag.category,'crossbody');
 const c=h.clothing.garmentColors;
 assert.equal(new Set([c.torso,c.sleeveLeft,c.sleeveRight,c.hood]).size,4);
 assert.ok([c.torso,c.sleeveLeft,c.sleeveRight,c.hood].every(x=>/^#[0-9a-f]{6}$/.test(x)));
 assert.notEqual(c.torso,'#ffffff');
 assert.deepEqual(obs.sourceGarments,h.clothingEvidence);
 assert.equal(t.clothingEvidence.top.category,'shirt');
 assert.equal(t.clothingEvidence.bottom.category,'shorts');
 assert.ok(t.clothing.sleeveBySide.left<.56&&t.clothing.sleeveBySide.right<.56);
 assert.equal(t.clothingEvidence.bag.status,'uncertain');
 assert.ok(!/landmarks|RGBA|"mask":\[|base64/.test(JSON.stringify(hood)));
});

test('partial or profile-only image never claims garment classes or rear details',async()=>{
 const noFrontal=analyzeIdentity(await source('profile'),{framing:'full'});
 const portrait=analyzeIdentity(await source('hood'),{framing:'portrait'});
 for(const a of [portrait,noFrontal]){
  for(const key of ['top','bottom','bag'])
   assert.equal(a.profile.clothingEvidence[key].category,'unknown');
  assert.ok(!a.profile.clothing.sleeveBySide);
 }
});

// Holdout with different proportions and palette, unrelated to the shipped
// hoodie artwork. Long sleeves and an independently drawn deep U ring are
// stronger evidence than multiple colors alone.
function blockArt(hood=true){
 const w=250,h=385,data=new Uint8ClampedArray(w*h*4),cx=124;
 const skin=[235,190,151],hair=[35,29,29],iris=[31,32,43],
 body=[157,35,53],left=[194,140,55],right=[69,146,140],neck=[60,52,103],pants=[50,63,116];
 const row=(x,y,ww,hh,c)=>{
  for(let j=Math.max(0,y);j<Math.min(h,y+hh);j++)
   for(let i=Math.max(0,x);i<Math.min(w,x+ww);i++)data.set([...c,255],(i+j*w)*4);
 };
 const el=(x,y,a,b,c)=>{
  for(let k=-b;k<=b;k++){
   const r=Math.round(a*Math.sqrt(1-k*k/b**2));row(x-r,y+k,2*r+1,1,c);
  }
 };
 el(cx,71,59,59,skin);el(cx,36,53,24,hair);
 for(const x of [102,146])el(x,75,8,11,iris);
 el(cx,106,13,4,[132,62,50]);
 row(111,126,26,19,skin);
 row(77,144,94,95,body);row(80,235,89,30,pants);
 for(const [x,c] of [[63,right],[166,left]]){
  row(x,145,22,hood?102:39,c);row(x+3,hood?242:184,15,hood?23:66,skin);
 }
 if(hood){el(cx,154,45,22,neck);el(cx,137,16,19,skin);
  row(102,161,3,31,[210,194,156]);row(148,161,3,31,[210,194,156]);}
 for(const x of [82,132]){
  row(x,264,34,82,pants);row(x-3,346,42,18,[47,48,50]);
 }
 return {width:w,height:h,data};
}
test('holdout multicolor hoodie is not a tee; a multicolor tee without long cuffs remains a tee',()=>{
 let o;const h=analyzeIdentity(blockArt(true),{framing:'full',style:'chibi',onObservation:v=>o=v});
 const t=analyzeIdentity(blockArt(false),{framing:'full',style:'chibi'});
 assert.equal(h.profile.clothingEvidence.top.category,'hoodie',JSON.stringify(h.profile.clothingEvidence));
 assert.equal(t.profile.clothingEvidence.top.category,'shirt',JSON.stringify(t.profile.clothingEvidence));
 assert.ok(h.profile.clothing.sleeveLength>t.profile.clothing.sleeveLength+.22);
 assert.ok(o.features.shirt.width>25&&o.features.evidence.shirt==='segmented-torso-color-span');
 assert.equal(h.profile.clothing.torsoWidthProfile.length,5);
});
