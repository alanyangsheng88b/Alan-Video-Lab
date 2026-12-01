import * as T from 'three';
// Actual diagnostic passes, sampled together in a screen-space NPR composite.
// ID code is stable for the same object string; collisions are rejected per scene.
import {objectCode} from './object-code.mjs';
const skinPrelude='#include <common>\n#include <skinning_pars_vertex>\n';
const skinBody='#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n';
const vert=skinPrelude+'void main(){\n'+skinBody+'gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.0);}';
export function idMaterial(id){const n=objectCode(id);return new T.ShaderMaterial({uniforms:{code:{value:new T.Vector3((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)}},vertexShader:vert,fragmentShader:'uniform vec3 code;void main(){gl_FragColor=vec4(code,1.0);}',toneMapped:false})}
export function linearDepthMaterial(far){return new T.ShaderMaterial({uniforms:{farPlane:{value:far}},vertexShader:skinPrelude+'varying float z;void main(){\n'+skinBody+'vec4 p=modelViewMatrix*vec4(transformed,1.0);z=-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'varying float z;uniform float farPlane;void main(){gl_FragColor=vec4(vec3(clamp(z/farPlane,0.0,1.0)),1.0);}',toneMapped:false})}
export function makeInkPipeline(renderer){
 const targets=Object.fromEntries(['id','normal','depth','lighting'].map(k=>[k,new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true})]));
 const scene=new T.Scene(),camera=new T.Camera();
 const mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{idTex:{value:targets.id.texture},normalTex:{value:targets.normal.texture},depthTex:{value:targets.depth.texture},lightTex:{value:targets.lighting.texture},pixel:{value:new T.Vector2(1,1)}},vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
 varying vec2 uv0;uniform sampler2D idTex,normalTex,depthTex,lightTex;uniform vec2 pixel;
 float boundary(vec2 p,vec2 q){return step(.001,length(texture2D(idTex,p).rgb-texture2D(idTex,q).rgb));}
 void main(){vec2 p=uv0,dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
 vec3 id=texture2D(idTex,p).rgb;
 float occupied=step(.001,length(id));
 float l=dot(texture2D(lightTex,p).rgb,vec3(.2126,.7152,.0722));
 float width=1.+(1.-clamp(l,0.,1.))*1.4;
 float edge=max(max(boundary(p,p+dx*width),boundary(p,p-dx*width)),max(boundary(p,p+dy*width),boundary(p,p-dy*width)));
 vec3 nx=texture2D(normalTex,p+dx).rgb-texture2D(normalTex,p-dx).rgb;
 vec3 ny=texture2D(normalTex,p+dy).rgb-texture2D(normalTex,p-dy).rgb;
 float ne=smoothstep(.10,.36,length(nx)+length(ny));
 float dz=abs(texture2D(depthTex,p+dx).r-texture2D(depthTex,p-dx).r)+abs(texture2D(depthTex,p+dy).r-texture2D(depthTex,p-dy).r);
 float de=smoothstep(.005,.025,dz);
 vec3 normal=texture2D(normalTex,p).rgb*2.-1.;
 vec2 coord=p/pixel;float angle=atan(normal.y+.0001,normal.x+.0001);
 vec2 dir=vec2(cos(angle),sin(angle));float shade=1.-clamp(l,0.,1.);
 float hatch=step(.86,fract(dot(coord,dir)/7.))*smoothstep(.2,.75,shade);
 float crossHatch=step(.88,fract(dot(coord,vec2(-dir.y,dir.x))/9.))*smoothstep(.55,.9,shade);
 float paper=.965+.015*fract(sin(dot(floor(coord),vec2(12.9898,78.233)))*43758.5453);
 float ink=max(edge,max(occupied*max(ne,de)*.85,occupied*max(hatch,crossHatch)*.9));
 float base=mix(paper,mix(.58,paper,smoothstep(.08,.85,l)),occupied);
 gl_FragColor=vec4(vec3(mix(base,.045,clamp(ink,0.,1.))),1.);
 }`});
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);quad.frustumCulled=false;scene.add(quad);
 return {render(w,h,diagnostic){for(const [mode,target] of Object.entries(targets)){if(target.width!==w||target.height!==h)target.setSize(w,h);diagnostic(mode,target)}mat.uniforms.pixel.value.set(1/w,1/h);renderer.setRenderTarget(null);renderer.render(scene,camera)},dispose(){for(const t of Object.values(targets))t.dispose();quad.geometry.dispose();mat.dispose()}};
}
