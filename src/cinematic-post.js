import * as T from 'three';
import {qualitySettings,supportedSamples,postSamples} from './cinematic-quality.mjs';

// Passes stay linear (RGBA16F when renderable). ACES and sRGB conversion
// are applied once, in the last pass, not to each highlight sample.
const vertexShader=`
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

// Two small, reusable targets instead of sampling 24 isolated bright texels
// for every output pixel. Prefilter before the blur; use 5 bilinear taps per
// axis to approximate a normalized 9-tap Gaussian. No history/temporal drift.
function makeBloom(type,geometry){
 const make=()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
 const a=make(),b=make(),scene=new T.Scene(),camera=new T.Camera();
 const material=new T.ShaderMaterial({
  toneMapped:false,depthTest:false,depthWrite:false,vertexShader,
  uniforms:{source:{value:null},stepUV:{value:new T.Vector2()},prefilter:{value:true},threshold:{value:type===T.HalfFloatType?1:.78}},
  fragmentShader:`
   varying vec2 vUv;uniform sampler2D source;uniform vec2 stepUV;
   uniform bool prefilter;uniform float threshold;
   vec3 fetchAt(vec2 offset){return texture2D(source,vUv+offset).rgb;}
   vec3 highlight(vec2 offset){
    vec3 c=fetchAt(offset);
    float p=max(c.r,max(c.g,c.b));
    // Soft knee with a common RGB weight: preserve colored highlights.
    float v=max(p-threshold,0.);
    float edge=clamp(p-threshold+.32,0.,.64);
    return c*max(v,edge*edge/1.28)/max(p,.0001);
   }
   void main(){
    vec3 result;
    if(prefilter){
     vec2 s=stepUV*vec2(-1.,1.);
     result=.25*(highlight(stepUV)+highlight(-stepUV)+highlight(s)+highlight(-s));
    }else{
     vec2 inner=stepUV*1.384615,outer=stepUV*3.230769;
     result=.227027*fetchAt(vec2(0.))+.316216*(fetchAt(inner)+fetchAt(-inner))+
      .070270*(fetchAt(outer)+fetchAt(-outer));
    }
    gl_FragColor=vec4(result,1.);
   }`
 });
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
 const u=material.uniforms;
 return {
  render(renderer,target){
   const w=Math.ceil(target.width/4),h=Math.ceil(target.height/4);
   a.setSize(w,h);b.setSize(w,h);
   function draw(input,output,sx,sy,prefilter){
    u.source.value=input.texture;u.stepUV.value.set(sx,sy);u.prefilter.value=prefilter;
    renderer.setRenderTarget(output);renderer.render(scene,camera);
   }
   draw(target,a,.25/w,.25/h,true);
   draw(a,b,1/w,0,false);draw(b,a,0,1/h,false);
   return a.texture;
  },
  dispose(){material.dispose();a.dispose();b.dispose()}
 };
}

// A deterministic equal-area disk avoids the repeated ring outlines of a
// single sample radius. Generate offsets once, not trig in each fragment.
const disks=new Map();
function disk(size){
 if(!disks.has(size)){
  const data=new Float32Array(32);
  for(let i=0;i<size;i++){
   const angle=2.399963229728653*i,r=Math.sqrt((i+.5)/size);
   data[2*i]=Math.cos(angle)*r;data[2*i+1]=Math.sin(angle)*r;
  }
  disks.set(size,data);
 }
 return disks.get(size);
}
function makeGradeLUT(){const n=16,data=new Uint8Array(n*n*n*4);for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){const i=((g*n*n+b*n+r)*4),x=r/(n-1),y=g/(n-1),z=b/(n-1);const curve=v=>Math.max(0,Math.min(1,(v-.5)*1.08+.5));data.set([Math.round(curve(x)*255),Math.round(curve(y)*255),Math.round(curve(z)*255),255],i)}const t=new T.DataTexture(data,n*n,n);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;return t}
export function makeCinemaPass(renderer,mobile=false){
 const lutTexture=makeGradeLUT(),lutModes={neutral:0,warm:1,cool:2,film:3};
 const effects=['aperture','vignette','bloom','grade','ssao'];
 const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
 const type=hdr?T.HalfFloatType:T.UnsignedByteType;
 const support=supportedSamples(renderer.getContext(),hdr);
 const target=new T.WebGLRenderTarget(1,1,{depthBuffer:true,type});
 target.depthTexture=new T.DepthTexture(1,1);
 const scene=new T.Scene(),camera=new T.Camera();
 const material=new T.ShaderMaterial({
  depthTest:false,depthWrite:false,toneMapped:true,vertexShader,
  uniforms:{
   colorTex:{value:target.texture},depthTex:{value:target.depthTexture},bloomTex:{value:null},
   pixel:{value:new T.Vector2()},nearFar:{value:new T.Vector2()},pixelScale:{value:1},
   taps:{value:8},offsets:{value:disk(8)},focus:{value:8},aperture:{value:0},vignette:{value:0},
   bloom:{value:0},grade:{value:0},fxaa:{value:0},ssao:{value:0},lutTex:{value:lutTexture},lutMode:{value:0}
  },
  fragmentShader:`
 varying vec2 vUv;
 uniform sampler2D colorTex,depthTex,bloomTex,lutTex;
 uniform vec2 pixel,nearFar,offsets[16];
 uniform int taps;
 uniform float focus,aperture,vignette,bloom,grade,fxaa,ssao,lutMode,pixelScale;
 float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
 vec3 readColor(vec2 p){return texture2D(colorTex,clamp(p,vec2(0.),vec2(1.))).rgb;}
 vec3 aa(vec2 p){vec3 c=readColor(p);if(fxaa<.5)return c;vec3 a=readColor(p+vec2(-1.,-1.)*pixel),b=readColor(p+vec2(1.,-1.)*pixel),d=readColor(p+vec2(-1.,1.)*pixel),e=readColor(p+pixel);float lo=min(lum(c),min(min(lum(a),lum(b)),min(lum(d),lum(e)))),hi=max(lum(c),max(max(lum(a),lum(b)),max(lum(d),lum(e))));if(hi-lo<max(.0312,hi*.125))return c;vec2 dir=vec2(-((lum(a)+lum(b))-(lum(d)+lum(e))),((lum(a)+lum(d))-(lum(b)+lum(e))));dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+max((lum(a)+lum(b)+lum(d)+lum(e))*.03125,.0078)),vec2(-8.),vec2(8.))*pixel;vec3 x=.5*(readColor(p-dir/6.)+readColor(p+dir/6.)),y=x*.5+.25*(readColor(p-dir*.5)+readColor(p+dir*.5));return lum(y)<lo||lum(y)>hi?x:y;}
 float z(vec2 p){float d=texture2D(depthTex,p).r;return nearFar.x*nearFar.y/(nearFar.y-d*(nearFar.y-nearFar.x));}
 vec3 gradeLut(vec3 c){vec3 v=clamp(c,0.,1.)*15.;float b=floor(v.b);vec2 a=vec2((b*16.+v.r+.5)/256.,(v.g+.5)/16.);vec2 d=vec2((min(15.,b+1.)*16.+v.r+.5)/256.,a.y);return mix(texture2D(lutTex,a).rgb,texture2D(lutTex,d).rgb,fract(v.b));}
 void main(){
  float depth=z(vUv);
  float radius=clamp(abs(depth-focus)/max(depth,.1)*aperture*14.*pixelScale,0.,14.);
  vec3 c=aa(vUv);
  // Reject nearer foreground when blurring background. Bypass blur below
  // half a pixel, otherwise even the in-focus image loses its antialiasing.
  if(radius>.5){
   float total=1.;
   for(int i=0;i<16;i++){
    if(i>=taps)break;
    vec2 p=clamp(vUv+offsets[i]*pixel*radius,vec2(0.),vec2(1.));
    float w=smoothstep(depth*.91,depth*.98,z(p));
    c+=texture2D(colorTex,p).rgb*w;
    total+=w;
   }
   c/=total;
  }
  // Estimate occlusion on a view-space disk. Compensate for smoothly
  // sloping faces; clamp derivatives where a neighbouring object begins.
  vec2 slope=clamp(vec2(dFdx(depth),dFdy(depth)),vec2(-.012),vec2(.012));
  if(ssao>0.&&depth<nearFar.y*.98){
   float oc=0.;
   for(int i=0;i<16;i++){
    if(i>=taps)break;
    vec2 d=offsets[i]*(8.*pixelScale);
    float delta=(depth+dot(slope,d)-z(vUv+d*pixel))/max(depth,.1);
    oc+=smoothstep(.0015,.018,delta)*(1.-smoothstep(.04,.12,delta));
   }
   c*=1.-ssao*.62*oc/float(taps);
  }
  if(bloom>0.)c+=texture2D(bloomTex,vUv).rgb*bloom;
  if(lutMode>0.){
   vec3 base=gradeLut(c);
   if(lutMode<1.5)base*=vec3(1.07,1.,.91);
   else if(lutMode<2.5)base*=vec3(.92,1.,1.07);
   c=mix(c,base+max(c-1.,vec3(0.)),.65);
  }
  float l=lum(c);
  c=mix(c,vec3(l)+(c-vec3(l))*1.12,grade);
  c*=mix(vec3(1.),vec3(1.04,1.,.96),grade);
  float falloff=smoothstep(.25,.72,length(vUv-.5));
  gl_FragColor=vec4(c*(1.-vignette*.7*falloff),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`
 });
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
 quad.frustumCulled=false;scene.add(quad);
 let glow=null;
 const u=material.uniforms;
 return {
  format:hdr?'rgba16f':'rgba8',calls:0,triangles:0,postSamples:0,bloomPasses:0,
  render(world,view,f,focus,quality){
   const {width,height}=renderer.domElement;
   const samples=postSamples({quality,mobile,hdr,width,height,support});
   if(target.samples!==samples){
    // setSize disposes attachments only when dimensions change. Do this
    // explicitly when changing a tier at constant monitor dimensions.
    target.dispose();target.samples=samples;
   }
   target.setSize(width,height);
   this.postSamples=samples;
   this.bloomPasses=0;
   try{
    renderer.setRenderTarget(target);
    renderer.render(world,view);
    this.calls=renderer.info.render.calls;this.triangles=renderer.info.render.triangles;
    if(f.bloom>0){
     glow??=makeBloom(type,quad.geometry);
     u.bloomTex.value=glow.render(renderer,target);
     this.bloomPasses=3;this.calls+=3;
    }
   }finally{renderer.setRenderTarget(null)}
   u.focus.value=focus;
   u.taps.value=qualitySettings(quality).depthSamples;
   u.offsets.value=disk(u.taps.value);
   u.pixel.value.set(1/width,1/height);u.nearFar.value.set(view.near,view.far);
   u.pixelScale.value=T.MathUtils.clamp(Math.min(width,height)/720,.5,2);
   for(const k of effects)u[k].value=f[k]??0;
   u.fxaa.value=f.fxaa?1:0;u.lutMode.value=lutModes[f.lut]??0;
   renderer.render(scene,camera);
  },
  dispose(){glow?.dispose();target.dispose();lutTexture.dispose();quad.geometry.dispose();material.dispose()}
 };
}
