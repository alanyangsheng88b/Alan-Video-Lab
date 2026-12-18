import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSourceAppearance, applyGaussianAppearance} from './gaussian-appearance.mjs';
import {analyzeIdentity} from './identity-profile.mjs';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import * as THREE from 'three';
import {buildIdentityAvatar} from './identity-rig.mjs';
import {createGaussianBinding,decodeGaussianBinding} from './gaussian-binding.mjs';

function input(warp=0) {
 const width=120,height=200,mask=new Uint8Array(width*height), data=new Uint8ClampedArray(4*width*height);
 const floor=(x,y)=>Math.round(x+y*width);
 const skin=[222,172,143],liner=[45,95,130];
 function rect(x0,y0,x1,y1,c,a=255,m=1){for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const i=floor(x,y);data.set([...c,a],4*i);mask[i]=m;
 }}
 rect(0,0,width,height,[32,235,30],255,0);
 rect(36,20,84,74,skin);
 rect(35,21,85,32,[37,32,29]);
 rect(50,52,68,57,[20,24,19]); // Mouth high contrast must not stain a moving surface.
 rect(58,36,74,46,[231,159,143]);
 rect(31,85,89,163,liner);
 rect(36,91,84,151,liner);
 rect(40,122,50,134,warp?[131,193,73]:[220,53,85]); // contrasting garment detail.
 rect(57,89,68,150,[208,121,62]); // near known bag/shoulder-strap.
 rect(54,142,68,160,[213,112,29]);
 return {input:{image:{width,height,data},mask,box:{x:31,y:20,width:58,height:143},
   palette:{skin:'#deac8f',hair:'#25201d',shirt:'#2d5f82',pants:'#1d2c61'}},
   fit:{face:{eyeY:.53,eyeSpacing:.4,eyeWidth:.15,eyeOpen:.42,
       lowerLip:.238,lipWidth:.288},evidence:{face:'landmarks',eyes:'landmarks',clothing:'colour-bands',bag:'diagonal-and-patch'},
     bounds:{top:20,cx:60,width:48,height:55},
     garment:{top:85,height:78,cx:60,width:58,
       bag:{side:1,color:'#d5793e',e:.1,y:.87,start:-.08,offset:.07}}}};
}
function binding(){
 // anchors set the neutral per-part AABB; body/hair/skinned source geometry is never overwritten.
 const meshNames=['Identity_Skin','Identity_hoodie','Identity_LeftSleeve','Identity_CrossbodyBag'];
 const rows=[
 [0, .44,.60,.05, 1],[0,-.44,1,.018, 1],[0,.10,.835,.18,1],[0,.10,.835,-.18,-1],[0,0,.739,.18,1],
 [1,.24,.24,.15,1],[1,-.24,.66,.17,1],[1,-.126,.424,.18,1],[1,0,.42,.14,1],[1,-.12,.43,-.19,-1],
 [2,-.126,.424,.18,1],[3,0,.42,.14,1]
 ];
 const position=Float32Array.from(rows.flatMap((r)=>r.slice(1,4)));
 return {count:rows.length,meshNames,meshIndices:Uint16Array.from(rows.map(r=>r[0])),
   restPositions:position,restNormals:Float32Array.from(rows.flatMap(r=>[0,0,r[4]])),
   positions:Float32Array.from(position,v=>v+.14),colors:new Float32Array(rows.length*3).fill(.35)};
}
function swatch(b,i){return [...b.colors.slice(i*3,i*3+3)]}

test('masked, coarse front garment/face residuals avoid source background, lip, bag, limbs and back',()=>{
 const src=input(),a=buildSourceAppearance(src.input,src.fit),b=binding();
 const sample=swatch(b,0),before=b.positions.slice();
 assert.deepEqual(Object.keys(a),['kind']);
 assert.equal(a.kind,'local-appearance-v1');
 const r=applyGaussianAppearance(b,a);
 assert.ok(r.face>0&&r.garment>0,JSON.stringify(r));
 // Local pigment, not the uniform default swatch, changes just the appropriate points.
 assert.ok(swatch(b,7)[0]>sample[0]);assert.ok(swatch(b,7)[1]<sample[1]);
 assert.deepEqual(swatch(b,3),sample);assert.deepEqual(swatch(b,9),sample);
 assert.deepEqual(swatch(b,4),sample);assert.deepEqual(swatch(b,8),sample);
 assert.deepEqual(swatch(b,10),sample);assert.deepEqual(swatch(b,11),sample);
 assert.deepEqual(b.positions,before);
 const c=binding(), alt=input(1), shifted=buildSourceAppearance(alt.input,alt.fit);
 applyGaussianAppearance(c,shifted);
 assert.ok(swatch(c,7)[0]<swatch(b,7)[0]);
 assert.ok(swatch(c,7)[1]>swatch(b,7)[1]);
 const paint=b.colors.slice();
 assert.equal(applyGaussianAppearance(b,a).reason,'already-applied');
 assert.deepEqual(b.colors,paint);
 const override=binding(),x=applyGaussianAppearance(override,a,{garment:false});
 assert.equal(x.garment,0);assert.ok(x.face>0);
 assert.deepEqual(swatch(override,7),sample);
});
test('source and rest arrays are required; time-varying positions cannot unexpectedly paint the avatar',()=>{
 const src=input(),one=buildSourceAppearance(src.input,src.fit),b=binding();
 assert.equal(applyGaussianAppearance(b,{}).sampled,0);
 delete b.restPositions;
 assert.equal(applyGaussianAppearance(b,one).sampled,0);
 const unattributed=buildSourceAppearance({...src.input,method:'crop'},src.fit);
 assert.equal(unattributed,null);
 const side=buildSourceAppearance(src.input,{...src.fit,evidence:{...src.fit.evidence,eyes:'prior'}});
 assert.equal(side,null);
});
test('identity analyzer hands off an opaque token only by opt-in and does not change its report',()=>{
 const src=input(),img=src.input.image;
 const {image:{data},mask}=src.input;
 for(let i=0;i<mask.length;i++)data[4*i+3]=mask[i]?255:0;
 let token;
 const a=analyzeIdentity(img,{onAppearance:t=>token=t,framing:'full'});
 const b=analyzeIdentity(img,{framing:'full'});
 assert.deepEqual(a,b);
 assert.ok(token===null||token?.kind==='local-appearance-v1');
 assert.equal(JSON.stringify(a).includes('local-appearance-v1'),false);
});

// Repo-authored demo artwork. Exercise the same quantization and picking path
// as the editor rather than substituting a fabricated screenshot.
test('real hoodie artwork updates bundled Gaussian clothing colors without changing binding geometry',async()=>{
 const file=await readFile(new URL('../../tools/character-studio/fixtures/identity/synthetic-hood.svg',import.meta.url));
 const webp=await sharp(file).resize({width:480}).webp({quality:88}).toBuffer();
 const {info,data}=await sharp(webp).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let token;
 const a=analyzeIdentity({...info,data},{style:'chibi',framing:'full',onAppearance:v=>token=v});
 assert.equal(a.profile.clothing.top,'hoodie');
 const model=buildIdentityAvatar(THREE,a,{quality:'low'});
 const b=createGaussianBinding(model.root,{quality:'low'});
 const initial=b.encode(),positions=b.restPositions.slice(),colors=b.colors.slice();
 const r=applyGaussianAppearance(b,token);
 assert.ok(r.garment>20);
 assert.notDeepEqual(colors,b.colors);
 assert.deepEqual(positions,b.restPositions);
 const encoded=b.encode();
 assert.notDeepEqual(encoded,initial);
 const replay=decodeGaussianBinding(model.root,encoded);
 assert.deepEqual(replay.encode(),encoded);
 replay.dispose();b.dispose();
});
