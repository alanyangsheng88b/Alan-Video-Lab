import {
  AlwaysStencilFunc, EqualStencilFunc, KeepStencilOp, ReplaceStencilOp,
  DynamicDrawUsage, Float32BufferAttribute, Frustum, InstancedBufferGeometry,
  InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh,
  ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4
} from 'three';

// A view of deformed, world-space 3D Gaussians, not a point sprite renderer.
// The three vectors are the columns of the square root of a 3D covariance.
// No image, pose, sampling or random generation work occurs in this layer.
const vertexShader = /* glsl */`
#include <common>
#include <lights_pars_begin>
attribute vec4 gCenter;     // xyz in world space, w is opacity
attribute vec3 gU;
attribute vec3 gV;
attribute vec3 gW;
attribute vec3 gColor;      // linear albedo, sampled at the surface anchor
attribute vec4 gNormal;     // world normal, w is region
uniform vec2 viewportPx;
uniform float support;
uniform float diffuseFill;
uniform bool hybrid;
uniform bool showBinding;
varying vec2 radial;
varying vec4 radiance;

// Differentiate the homogeneous divide. Also keep z: projecting just XY
// and using a constant quad depth makes a tilted splat half disappear.
vec3 jacobianAxis(vec3 axis, vec3 ndc, float invW) {
  vec4 d = projectionMatrix * vec4(mat3(viewMatrix) * axis, 0.0);
  vec3 q = (d.xyz - ndc * d.w) * invW;
  return vec3(q.xy * viewportPx * 0.5, q.z);
}

vec3 studioLight(vec3 albedo, vec3 N, vec3 V, float region) {
  // Match the studio's directional and hemisphere lights. The PMREM
  // environment uses a low-frequency diffuse approximation, not a trained SH.
  vec3 irradiance = ambientLightColor * RECIPROCAL_PI + vec3(diffuseFill);
  vec3 sheen = vec3(0.0);
  float skin = float(region == 1.0);
  float hair = float(region == 2.0);
  #if NUM_HEMI_LIGHTS > 0
    for (int i = 0; i < NUM_HEMI_LIGHTS; i++)
      irradiance += getHemisphereLightIrradiance(hemisphereLights[i], N) * RECIPROCAL_PI;
  #endif
  #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      vec3 L = directionalLights[i].direction;
      vec3 incident = directionalLights[i].color * RECIPROCAL_PI;
      float wrap = 0.12 * skin + 0.035;
      float diffuse = clamp((dot(N,L) + wrap) / (1.0 + wrap), 0.0, 1.0);
      irradiance += diffuse * incident;
      vec3 H = normalize(V + L + vec3(0.0,0.0,0.00001));
      float nh = max(0.0, dot(N,H));
      float highlight = pow(nh, 16.0 + hair * 23.0);
      sheen += highlight * incident * (0.022 + 0.013 * skin + 0.027 * hair);
    }
  #endif
  #if NUM_DIR_LIGHTS == 0 && NUM_HEMI_LIGHTS == 0
    if (length(irradiance) < 0.001) irradiance = vec3(1.0);
  #endif
  return max(albedo * irradiance + sheen, vec3(0.0));
}

void main() {
  vec4 eye = viewMatrix * vec4(gCenter.xyz, 1.0);
  vec4 clip = projectionMatrix * eye;
  float invW = 1.0 / max(clip.w, 1e-6);
  vec3 ndc = clip.xyz * invW;
  vec3 u = jacobianAxis(gU * support, ndc, invW);
  vec3 v = jacobianAxis(gV * support, ndc, invW);
  vec3 w = jacobianAxis(gW, ndc, invW);
  vec3 X = vec3(u.x, v.x, w.x);
  vec3 Y = vec3(u.y, v.y, w.y);
  vec3 Z = vec3(u.z, v.z, w.z);

  // Σscreen = J A Aᵀ Jᵀ + pixel filter. A Cholesky basis avoids unstable
  // eigenvectors when the footprint is almost circular. The determinant
  // ratio preserves energy when subpixel footprints get widened.
  float xx = dot(X,X), yy = dot(Y,Y), xy = dot(X,Y);
  const float blur = 0.18;
  float a = sqrt(xx + blur);
  float b = xy / a;
  float c = sqrt(max(blur, yy + blur - b*b));
  float energy = clamp(sqrt(max(0.0, xx*yy - xy*xy)) / (a*c), 0.0, 1.0);
  radial = position.xy * 2.85;
  vec2 offset = vec2(a*radial.x, b*radial.x+c*radial.y);
  float dz0 = dot(X,Z) / a;
  float dz1 = (dot(Y,Z) - b*dz0) / c;
  // Conditional depth at each screen location. Tiny surface offset in
  // Hybrid mode keeps a coplanar fragment from fighting its own triangle.
  float bias = hybrid ? 3e-7 + 0.35 * abs(w.z) : 0.0;
  gl_Position = clip + clip.w * vec4(2.0*offset/viewportPx, dot(radial,vec2(dz0,dz1))-bias, 0.0);
  vec3 V = isOrthographic ? vec3(0.0,0.0,1.0) : normalize(-eye.xyz);
  vec3 N = normalize(mat3(viewMatrix) * gNormal.xyz);
  if (dot(N,V) < 0.0) N = -N; // wardrobe and eyelids are double sided
  vec3 tint = studioLight(gColor, N, V, gNormal.w);
  float opacity = gCenter.w * energy;
  if (showBinding) {
    tint = gNormal.w < 0.5 ? vec3(0.06,0.58,0.98) :
           gNormal.w < 1.5 ? vec3(1.00,0.52,0.09) :
           gNormal.w < 2.5 ? vec3(0.65,0.22,0.98) : vec3(0.0,0.90,0.62);
    opacity = min(1.0, gCenter.w * 1.75);
  } else if (hybrid) {
    // The underlying PBR mesh supplies silhouettes and contact shadows.
    opacity *= gNormal.w == 1.0 ? 0.125 : (gNormal.w == 2.0 ? 0.235 : 0.18);
  }
  radiance = vec4(tint, opacity);
}
`;

const fragmentShader = /* glsl */`
uniform bool showBinding;
varying vec2 radial;
varying vec4 radiance;
void main() {
  float r2 = dot(radial, radial);
  if (r2 > 2.85*2.85) discard;
  float alpha = min(0.995, radiance.a * exp(-0.5*r2));
  if (alpha < 0.0025) discard;
  vec3 tint = radiance.rgb;
  if (showBinding) {
    // Mark the actual projected anchor and its one-sigma ellipse.
    float pin = 1.0 - smoothstep(0.04,0.22,r2);
    float ring = 1.0 - smoothstep(0.05,0.32,abs(r2-1.0));
    tint = mix(tint, vec3(1.5), pin*.95 + ring*.65);
    alpha *= 0.52 + 0.48 * max(pin,ring);
  }
  gl_FragColor = vec4(tint, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const STRIDE = 20;
const HIST_SIZE = 1 << 11;
const attributes = [
  ['gCenter',4,0],['gU',3,4],['gV',3,7],['gW',3,10],['gColor',3,13],['gNormal',4,16]
];
const fieldNames = ['positions','axisU','axisV','axisW','colors','normals','opacities','regions'];
function checkBinding(binding) {
  const count = binding?.count;
  if (!Number.isSafeInteger(count) || count < 1 || count > 1_000_000) throw new RangeError('Invalid Gaussian count');
  for (const name of fieldNames) {
    const length = count * (name === 'opacities' || name === 'regions' ? 1 : 3);
    if (!ArrayBuffer.isView(binding[name]) || binding[name].length < length)
      throw new RangeError('Invalid Gaussian attribute: '+name);
  }
}

// Stable descending radix sort, camera distance is a finite positive float.
// Keys are read in-place without heap allocations or a comparison callback.
function depthOrder(input, other, bits, histogram, n) {
  for (let shift=0; shift<32; shift+=11) {
    histogram.fill(0);
    for(let k=0;k<n;k++) histogram[(bits[input[k]]>>>shift)&2047]++;
    let cursor=0;
    for(let bucket=2047;bucket>=0;bucket--){
      const next = cursor + histogram[bucket];
      histogram[bucket] = cursor;
      cursor = next;
    }
    for(let k=0;k<n;k++) {
      const i = input[k];
      other[histogram[(bits[i]>>>shift)&2047]++] = i;
    }
    const swap=input;input=other;other=swap;
  }
  return input;
}

function lengthSq(a, i) {return a[i]*a[i]+a[i+1]*a[i+1]+a[i+2]*a[i+2];}
function gain(x) {return Number.isFinite(x) ? Math.max(0, Math.min(3, x)) : 1;}

// The sclera, iris and glint lie almost on top of each other. Sparse alpha
// splats leak through closed lids. Derive the optical aperture from the live
// lid seams (v=0) on this rig. No eye meshes are moved or expression curves
// synthesized. Unsupported charts retain the generic depth-sorted path.
function eyeApertures(root,binding) {
  const byMesh=[];
  const eyes=[], point=new Vector3();
  if(!root?.getObjectByName || !binding.meshIndices || !Array.isArray(binding.meshNames))return null;
  for(const side of ['Left','Right']) {
    const upper=root.getObjectByName('Identity_LidUpper'+side);
    const lower=root.getObjectByName('Identity_LidLower'+side);
    const n=upper?.userData?.uSegments;
    if(!upper?.isMesh||!lower?.isMesh||!Number.isInteger(n)||n<2||n>512||lower.userData?.uSegments!==n||
      upper.parent!==lower.parent||!upper.matrix.equals(lower.matrix)||
      !(upper.geometry?.attributes?.position?.count>n&&lower.geometry?.attributes?.position?.count>n))continue;
    const transform=new Matrix4(),a=new Float32Array(n+1),b=new Float32Array(n+1);
    let x0,scale;
    eyes.push(()=>{
      transform.copy(upper.matrixWorld).invert();
      upper.getVertexPosition(0,point);x0=point.x;
      upper.getVertexPosition(n,point);scale=n/(point.x-x0);
      for(let j=0;j<=n;j++) {
        a[j]=upper.getVertexPosition(j,point).y;
        b[j]=lower.getVertexPosition(j,point).y;
      }
    });
    const aperture=(j,support)=>{
      const {positions:p,axisU:u,axisV:v,axisW:w}=binding;
      const t=transform.elements;
      const x=p[j]*t[0]+p[j+1]*t[4]+p[j+2]*t[8]+t[12];
      const y=p[j]*t[1]+p[j+1]*t[5]+p[j+2]*t[9]+t[13];
      const f=(x-x0)*scale;
      if(!Number.isFinite(f))return 1;
      if(!(f>0&&f<n))return 0;
      const i=Math.floor(f),r=f-i;
      const hi=a[i]+r*(a[i+1]-a[i]),lo=b[i]+r*(b[i+1]-b[i]);
      if(!Number.isFinite(hi+lo))return 1;
      if(hi<=lo)return 0;
      const du=u[j]*t[1]+u[j+1]*t[5]+u[j+2]*t[9];
      const dv=v[j]*t[1]+v[j+1]*t[5]+v[j+2]*t[9];
      const dw=w[j]*t[1]+w[j+1]*t[5]+w[j+2]*t[9];
      const sigma=Math.max(.0001,Math.sqrt((du*du+dv*dv)*support*support+dw*dw));
      const s=Math.max(0,Math.min(1,.5+.76*Math.min(hi-y,y-lo)/sigma));
      return s*s*(3-2*s)*Math.min(1,(hi-lo)/sigma);
    };
    for(const part of ['Iris','Sclera','Light','Spark']){
      const i=binding.meshNames.indexOf('Identity_'+part+side);
      if(i!==-1)byMesh[i]=aperture;
    }
  }
  return eyes.length?{byMesh,update(){for(const fn of eyes)fn();}}:null;
}

/**
 * The caller updates the world-space binding *before* update, hides just the
 * original avatar via layers for Gaussian-only mode, then renders the scene.
 * Ownership: the binding, meshes and WebGL renderer always remain the caller's.
 */
export function createGaussianRenderer({scene, renderer, binding, root}) {
  if (!renderer?.capabilities?.isWebGL2) {
    const stats = {available:false,mode:'mesh',reason:'WebGL2 unavailable',count:0,bytes:0,submitted:0,culled:0,ms:0,budget:0};
    return {available:false,stats,update:()=>stats,dispose(){}};
  }
  checkBinding(binding);
  const count = binding.count;
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  const packed = new Float32Array(count * STRIDE);
  const instances = new InstancedInterleavedBuffer(packed,STRIDE).setUsage(DynamicDrawUsage);
  for (const [name,size,offset] of attributes)
    geometry.setAttribute(name,new InterleavedBufferAttribute(instances,size,offset));
  geometry.instanceCount=0;

  const uniforms = UniformsUtils.merge([UniformsLib.lights, {
    viewportPx:{value:new Vector2(1,1)},support:{value:1},hybrid:{value:true},
    showBinding:{value:false},diffuseFill:{value:0}
  }]);
  const material = new ShaderMaterial({
    name:'AlanGaussianEWA',vertexShader,fragmentShader,uniforms,
    lights:true,transparent:true,depthWrite:false,depthTest:true,toneMapped:true
  });
  const mesh = new Mesh(geometry,material);
  mesh.name='AlanGaussianSurface';
  mesh.renderOrder=2;
  mesh.visible=false;
  mesh.frustumCulled=false; // precise per-splat checks below
  const viewport = new Vector4();
  mesh.onBeforeRender=(gl)=>{
    gl.getCurrentViewport(viewport);
    uniforms.viewportPx.value.set(Math.max(1,viewport.z),Math.max(1,viewport.w));
  };
  // Reserve one stencil bit for the visible avatar silhouette. No duplicate
  // draw or render target: the opaque skinned draw writes it on depth pass.
  // Release state on mode changes/disposal; never repurpose an existing mask.
  const surfaces = new Set(), saved = new Map();
  if(root?.traverse && renderer.getContext?.().getContextAttributes()?.stencil) {
    root.traverse(node=>{
      if(node.isMesh && node.material)
        for(const m of (Array.isArray(node.material)?node.material:[node.material]))surfaces.add(m);
    });
    if([...surfaces].some(m=>m.stencilWrite))surfaces.clear();
  }
  const stencilState={stencilWrite:true,stencilRef:128,stencilWriteMask:128,stencilFuncMask:128,
    stencilFunc:AlwaysStencilFunc,stencilFail:KeepStencilOp,stencilZFail:KeepStencilOp,stencilZPass:ReplaceStencilOp};
  function clipSilhouette(enabled) {
    if(!surfaces.size || material.stencilWrite===enabled)return;
    if(enabled) {
      for(const m of surfaces) {
        saved.set(m,Object.fromEntries(Object.keys(stencilState).map(k=>[k,m[k]])));
        Object.assign(m,stencilState);
      }
      Object.assign(material,{stencilWrite:true,stencilRef:128,stencilWriteMask:0,stencilFuncMask:128,stencilFunc:EqualStencilFunc});
    }else{
      for(const [m,s] of saved)Object.assign(m,s);
      saved.clear(); material.stencilWrite=false;
    }
  }
  const aperture=eyeApertures(root,binding);
  // Small co-surface charts often overlap within one projected skin kernel.
  // Tie-break only their alpha order under frontal views, never their world
  // anchors, projection or depth against mesh occluders.
  const ties = (binding.meshNames??[]).map(name=>{
    if(/^Identity_Skin/.test(name))return 1.55;
    if(/^Identity_Sclera/.test(name))return .6;
    if(/^Identity_Iris/.test(name))return -.38;
    if(/^Identity_(Light|Spark)/.test(name))return -.95;
    if(/^Identity_Lid/.test(name))return -1.27;
    if(/^Identity_Rim/.test(name))return -1.39;
    return 0;
  });
  scene.add(mesh);
  const frustum = new Frustum();
  const clipFromWorld = new Matrix4();
  const depth = new Float32Array(count);
  const keys = new Uint32Array(depth.buffer);
  const input = new Uint32Array(count), scratch = new Uint32Array(count);
  const histogram = new Uint32Array(HIST_SIZE), gains = new Float32Array(4);
  const stats = {
    count, submitted:0, culled:count, budget:0, bytes:packed.byteLength,
    sortBytes:depth.byteLength+input.byteLength+scratch.byteLength+histogram.byteLength,
    ms:0, mode:'mesh', available:true
  };
  let disposed=false;
  function update(camera,{mode='hybrid',face=1,hair=1,clothing=1,debug=false,budget=count}={}) {
    if(disposed) return stats;
    const start=performance.now();
    const limit=Number.isFinite(budget)?Math.min(count,Math.max(0,Math.floor(budget))):count;
    stats.mode = mode==='gaussian' || mode==='hybrid' ? mode : 'mesh';
    clipSilhouette(stats.mode==='hybrid');
    stats.stencil=material.stencilWrite;
    stats.budget = stats.mode==='mesh' ? 0 : limit;
    if(!stats.budget) {
      mesh.visible=false; geometry.instanceCount=0;
      stats.ms=0;stats.submitted=0;stats.culled=count;
      return stats;
    }
    const {positions:p,axisU:u,axisV:v,axisW:w,colors:rgb,opacities:alpha,regions, normals}=binding;
    camera.updateWorldMatrix(true,false);
    const m=camera.matrixWorldInverse.elements;
    frustum.setFromProjectionMatrix(clipFromWorld.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const planes = frustum.planes;
    const hybrid=stats.mode==='hybrid';
    // Binding prefixes are progressive, interleaved across all submeshes.
    // Enlarge covariance area, not opacity, when fewer samples are requested.
    const support=Math.min(4,Math.sqrt(count/limit))*(hybrid ? .75 : 1.04);
    if(!hybrid)aperture?.update();
    const tieScale = !hybrid && ties.length && binding.meshIndices ? .006*Math.min(1.3,Math.sqrt(16384/limit))*(root?.matrixWorld.getMaxScaleOnAxis()??1) : 0;
    uniforms.support.value=support;
    uniforms.showBinding.value=!!debug;
    uniforms.hybrid.value=hybrid;
    uniforms.diffuseFill.value=scene.environment ? .56*(scene.environmentIntensity??1) : 0;
    gains[0]=1;gains[1]=gain(face);gains[2]=gain(hair);gains[3]=gain(clothing);
    let n=0;
    for(let i=0;i<limit;i++) {
      const j=i*3;
      if(!(alpha[i]>0) || !(gains[regions[i]]>0))continue;
      const x=p[j],y=p[j+1],z=p[j+2];
      const d=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
      if(!(d>0))continue;
      const radius=2.85*Math.sqrt((lengthSq(u,j)+lengthSq(v,j))*support*support+lengthSq(w,j));
      if(!(radius>0) || !Number.isFinite(radius+d+alpha[i]+rgb[j]+rgb[j+1]+rgb[j+2]+
        normals[j]+normals[j+1]+normals[j+2]))continue;
      let visible=true;
      for (let k=0;k<6;k++) {
        const plane=planes[k],normal=plane.normal;
        if(normal.x*x+normal.y*y+normal.z*z+plane.constant < -radius) {visible=false;break;}
      }
      if(visible){
        input[n++]=i;
        let key=d;
        if(tieScale && regions[i]===1) {
          const facing=Math.max(0,m[2]*normals[j]+m[6]*normals[j+1]+m[10]*normals[j+2]);
          key+=tieScale*facing*(ties[binding.meshIndices[i]]??0);
        }
        depth[i]=Math.max(0,key);
      }
    }
    const order=depthOrder(input,scratch,keys,histogram,n);
    for(let k=0;k<n;k++){
      const i=order[k],j=3*i,off=k*STRIDE;
      packed[off]=p[j];packed[off+1]=p[j+1];packed[off+2]=p[j+2];packed[off+3]=alpha[i]*gains[regions[i]];
      if(aperture&&!hybrid&&regions[i]===1) {
        const occlude=aperture.byMesh[binding.meshIndices[i]];
        if(occlude)packed[off+3]*=occlude(j,support);
      }
      packed[off+4]=u[j];packed[off+5]=u[j+1];packed[off+6]=u[j+2];
      packed[off+7]=v[j];packed[off+8]=v[j+1];packed[off+9]=v[j+2];
      packed[off+10]=w[j];packed[off+11]=w[j+1];packed[off+12]=w[j+2];
      packed[off+13]=rgb[j];packed[off+14]=rgb[j+1];packed[off+15]=rgb[j+2];
      packed[off+16]=normals[j];packed[off+17]=normals[j+1];packed[off+18]=normals[j+2];packed[off+19]=regions[i];
    }
    instances.clearUpdateRanges();
    if(n) {instances.addUpdateRange(0,n*STRIDE);instances.needsUpdate=true;}
    geometry.instanceCount=n;
    mesh.visible=n>0;
    stats.submitted=n;
    stats.culled=count-n;
    stats.ms=performance.now()-start;
    return stats;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    clipSilhouette(false);
    surfaces.clear();
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
    stats.available=false;
  }
  return {get available(){return !disposed;},stats,update,dispose};
}
