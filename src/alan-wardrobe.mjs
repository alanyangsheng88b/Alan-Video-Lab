import * as T from 'three';
// V11: classify disconnected, UV-seamed shells in the 1 m Alan bind pose.
// This never cuts through a triangle, infers clothing from skin color or
// modifies the shared GLB. Oral lining, lashes, skin and bones are untouched.
export const WARDROBE_PARTS = Object.freeze(['cap','shirt','shorts','leftShoe','rightShoe']);
export function normalizeAlanWardrobe(value) {
  const result = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const key of WARDROBE_PARTS) {
    if (Object.hasOwn(value,key) && (value[key] === 'off' || value[key] === 'studio')) result[key] = value[key];
  }
  return result;
}

// Signatures of entire welded islands, in mm [xmin, xmax, ymin, ymax,
// zmin, zmax]. Require a matching envelope for every island of a piece.
// +X is the subject's left. The top button, cargo pockets and heel details
// are separate islands in the authoring mesh, not part of the main shell.
const envelopes = {
  cap: [[-150,150,776,988,-219,219],[-18,18,971,1000,-105,-69]],
  shirt: [[-203,203,354,619,-148,64]],
  shorts: [[-130,130,212,387,-125,33],[76,128,322,388,-94,5],[-128,-76,322,388,-94,5]],
  leftShoe: [[27,149,0,122,-123,66],[31,76,72,112,-130,-99]],
  rightShoe: [[-149,-27,0,122,-123,66],[-76,-31,72,112,-130,-99]],
  hair: [[-143,144,652,934,-195,90]],
};

const partitions = new WeakMap();
export function partitionAlanWardrobe(geometry) {
  if (partitions.has(geometry)) return partitions.get(geometry);
  const p = geometry.attributes.position, index = geometry.index;
  if (!p || !index || index.count % 3 !== 0 || p.count < 3000) return null;
  // Weld only for connected-component lookup, never for rendering or UVs.
  const root = new Uint32Array(p.count), seam = new Map();
  function find(i) {
    while (root[i] !== i) {
      root[i] = root[root[i]];
      i = root[i];
    }
    return i;
  }
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    if (!(x>=-.51 && x<=.51 && y>=-.01 && y<=1.05 && z>=-.35 && z<=.35)) return null;
    // 10 um in normalized rest space. Exact integer key below 2^53.
    const key=(Math.round(x*1e5)*120000 + Math.round(y*1e5))*80000 + Math.round(z*1e5);
    const prior = seam.get(key);
    if (prior === undefined) seam.set(key,i);
    root[i] = prior ?? i;
  }
  for (let i=0; i<index.count; i+=3) {
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    if (a>=p.count || b>=p.count || c>=p.count) return null;
    const anchor = find(a);
    root[find(b)] = anchor;
    root[find(c)] = anchor;
  }
  const islands = new Map();
  for (let i=0; i<index.count; i+=3) {
    const id = find(index.getX(i));
    let shell = islands.get(id);
    if (!shell) {
      shell = {bounds:[Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity],indices:[]};
      islands.set(id,shell);
    }
    const b=shell.bounds;
    for (let j=i; j<i+3; j++) {
      const v=index.getX(j), x=p.getX(v)*1000, y=p.getY(v)*1000, z=p.getZ(v)*1000;
      b[0]=Math.min(b[0],x); b[1]=Math.max(b[1],x);
      b[2]=Math.min(b[2],y); b[3]=Math.max(b[3],y);
      b[4]=Math.min(b[4],z); b[5]=Math.max(b[5],z);
      shell.indices.push(v);
    }
  }
  const slots = {}, selected = new Set(), loose=[...islands.values()];
  for (const [name, signatures] of Object.entries(envelopes)) {
    const matches = signatures.map(box => loose.filter(shell =>
      shell.indices.length>=72 && shell.bounds.every((n,k)=> Math.abs(n-box[k]) < 3.8)
    ));
    if (matches.some(m=>m.length !== 1)) continue;
    slots[name] = matches.map(([s])=>s.indices);
    if (name !== 'hair') for (const [s] of matches) selected.add(s);
  }
  // Fail closed on unrelated or partially compatible imports, rather than
  // removing unrecognized regions or presenting a fictional outfit.
  const result = WARDROBE_PARTS.every(name=>slots[name]) && slots.hair ? {
    slots,
    body: loose.filter(s=>!selected.has(s)).map(s=>s.indices),
    islandCount:islands.size
  } : null;
  partitions.set(geometry,result);
  return result;
}

// One coarse table per authoring chart. Project lock guides only against
// candidate triangles, not every triangle at every longitudinal sample.
// Side guides rotate about Y, so a one-dimensional Y band remains exact.
function supportTable(p, triangles, xz) {
  const bins=new Map(), cell=v=>Math.floor(v*72);
  for (let i=0; i<triangles.length; i+=3) {
    const a=triangles[i], b=triangles[i+1], c=triangles[i+2];
    const ax=xz?p.getX(a):0, bx=xz?p.getX(b):0, cx=xz?p.getX(c):0;
    const u=xz?'getZ':'getY';
    const az=p[u](a), bz=p[u](b), cz=p[u](c);
    const x0=cell(Math.min(ax,bx,cx)), x1=cell(Math.max(ax,bx,cx));
    const z0=cell(Math.min(az,bz,cz)), z1=cell(Math.max(az,bz,cz));
    for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) {
      const key=x*128+z;
      if(!bins.has(key)) bins.set(key,[]);
      bins.get(key).push(a,b,c);
    }
  }
  return (x,z)=>bins.get(cell(x)*128+cell(z))??[];
}

// Project crown guides onto the actual hair island; unlike an ellipsoid,
// this preserves the authored hairline, temples and asymmetric silhouette.
function hairHeight(p, hair, x, z) {
  let y = -Infinity;
  for (let i=0; i<hair.length; i+=3) {
    const a=hair[i], b=hair[i+1], c=hair[i+2];
    const ax=p.getX(a), az=p.getZ(a), bx=p.getX(b)-ax, bz=p.getZ(b)-az;
    const cx=p.getX(c)-ax, cz=p.getZ(c)-az;
    const det=bx*cz-bz*cx;
    if (Math.abs(det)<1e-12) continue;
    const u=((x-ax)*cz-(z-az)*cx)/det, v=((z-az)*bx-(x-ax)*bz)/det;
    if (u>=0 && v>=0 && u+v<=1) y=Math.max(y, (1-u-v)*p.getY(a)+u*p.getY(b)+v*p.getY(c));
  }
  return y;
}

// These are custom, closed ring lofts. The locks have a tapered crest,
// not repeated spheres, planes or texture alpha. Only built when uncovered.
function sculptCrown(geometry, slots, headBone, density) {
  const positions=[], colors=[], indices=[], skin=[], weights=[];
  const guide = geometry.attributes.position, hair = slots.hair[0];
  const crown=supportTable(guide,hair,true), side=supportTable(guide,hair,false);
  function frontHairline(x) {
    let front=-Infinity;
    for(let i=0;i<hair.length;i+=3) for(let j=0;j<3;j++){
      const a=hair[i+j],b=hair[i+(j+1)%3], xa=guide.getX(a), xb=guide.getX(b);
      if(xa===xb || x<Math.min(xa,xb) || x>Math.max(xa,xb))continue;
      const t=(x-xa)/(xb-xa);
      front=Math.max(front,guide.getZ(a)*(1-t)+guide.getZ(b)*t);
    }
    return front;
  }
  const sections = density===0 ? 6 : density===1 ? 10 : 14;
  const ring = density===0 ? 6 : density===1 ? 10 : 14;
  for (let layer=0; layer<4; layer++) {
    for (let j=-4; j<=4; j++) {
      const q = j/4;
      const x0 = q*[.1,.114,.123,.098][layer] + .004*Math.sin(17*j+layer) + .004*Math.cos(j*3);
      const z0 = layer===0 ? frontHairline(x0)-.0034-.0036*Math.abs(Math.sin(2.8*j)) : [.084,.042,-.046,-.113][layer] - q*q*[.058,.041,.013,-.022][layer];
      const length = [.102,.113,.115,.079][layer]*(1-.23*q*q);
      const drift = layer===0 ? .048*Math.sign(j+.3)*(1-.45*q*q)+.010*Math.sin(2.2*j) : .016*Math.sin(2.3*layer + 1.7*j) + .022*q - .010;
      const rise = [.044,.046,.036,.029][layer]*(1-.15*q*q)*(1+.15*Math.sin(j*1.7+layer));
      const w = .0235 + .0035*Math.cos(4*j+layer);
      const rows = [];
      for (let k=0; k<=sections; k++) {
        const t=k/sections, curve=Math.sin(Math.PI*t);
        const x=x0+drift*t+(layer%2? .006:-.004)*curve, z=z0-length*t;
        const roof = hairHeight(guide,crown(x,z),x,z);
        if (roof < .795) break;
        rows.push([x,roof,z]);
      }
      if (rows.length<4) continue;
      const start=positions.length/3;
      for (let k=0;k<rows.length;k++) {
        const t=k/(rows.length-1), peak=Math.pow(Math.sin(Math.PI*t),.72);
        const [x,roof,z]=rows[k];
        const y=roof-.010*(1-t) + rise*peak*(.58+.19*t) + .010*t;
        const radius=Math.max(.018,Math.pow(peak,.86)*(1.38-.55*t));
        for (let m=0; m<ring; m++) {
          const a=m*2*Math.PI/ring, lateral=Math.cos(a)*w*radius;
          const height=Math.sin(a)*rise*.38*radius;
          positions.push(x+lateral,y+height-.25*q*lateral,z+lateral*drift/length*(layer===0 ? .38 : 1));
          const v=(.84+.15*Math.sin(j*3.7+layer)+.13*t)*(.94+.06*Math.cos(3*a));
          colors.push(.027*v,.017*v,.015*v);
          skin.push(headBone,0,0,0); weights.push(1,0,0,0);
          if (!k) continue;
          const b=start+k*ring, a0=b+m, a1=b+(m+1)%ring;
          indices.push(a0-ring,a0,a1,a0-ring,a1,a1-ring);
        }
      }
      const end=start + (rows.length-1)*ring;
      for (let j=1; j<ring-1; j++) indices.push(start,start+j,start+j+1,end,end+j+1,end+j);
    }
  }
  // Three staggered rows down the occiput and temples. Sweep from the
  // ear towards the rear, then down, with a smaller radius at the nape.
  // Radial samples hit the *existing* outer hair, not a spherical proxy.
  const ringCount = density===0 ? 5 : density===1 ? 8 : 10;
  const levels = density===0 ? 5 : density===1 ? 8 : 10;
  for (let band=0; band<3; band++) {
    const locks=[15,13,9][band], range=[2.10,1.93,1.22][band];
    for (let lane=0; lane<locks; lane++) {
      const q=2*lane/(locks-1)-1, sign=q<0?-1:1;
      const theta0=Math.PI+q*range+.034*Math.cos(2*band+lane*2.65);
      const sweep=(-sign*.43 + .07*Math.sin(lane*5))*(.23+Math.abs(q));
      const top=[.901,.844,.785][band] - .018*Math.abs(q) + (band===0 ? .021*(1-Math.abs(q)) : .004*Math.sin(lane*2.3));
      const length=[.090,.106,.105][band] - Math.abs(q)*[.012,.044,.012][band] + (band===0 ? .024*(1-Math.abs(q)) : 0);
      const rows=[];
      for (let k=0; k<=levels; k++) {
        const t=k/levels, a=theta0+sweep*t, c=Math.cos(a), s=Math.sin(a);
        const y=top-length*t;
        const chart={
          getX:i=>guide.getX(i)*c-(guide.getZ(i)+.042)*s,
          getY:i=>guide.getX(i)*s+(guide.getZ(i)+.042)*c,
          getZ:i=>guide.getY(i)
        };
        const r=hairHeight(chart,side(0,y),0,y);
        if (r<.064) break;
        rows.push([s,c,r,y]);
      }
      if (rows.length<4) continue;
      const start=positions.length/3;
      for (let k=0; k<rows.length; k++) {
        const t=k/(rows.length-1), peak=Math.pow(Math.sin(Math.PI*t),.76);
        const [s,c,r,y]=rows[k], taper=Math.max(.016,peak*(1.08-.3*t));
        for (let m=0;m<ringCount;m++) {
          const a=m*2*Math.PI/ringCount;
          const w=.028*Math.cos(a)*taper;
          const d=r-.009+.011*t+(.018-.0025*band)*peak+.011*Math.sin(a)*taper;
          positions.push(d*s+w*c,y-w*sweep,-.042+d*c-w*s);
          const v=.86+.13*Math.cos(lane*7+band*2)+.10*t;
          colors.push(.023*v,.015*v,.014*v);
          skin.push(headBone,0,0,0); weights.push(1,0,0,0);
          if (!k) continue;
          const b=start+k*ringCount,a0=b+m,a1=b+(m+1)%ringCount;
          indices.push(a0-ringCount,a1,a0,a0-ringCount,a1-ringCount,a1);
        }
      }
      const end=start+(rows.length-1)*ringCount;
      for (let j=1;j<ringCount-1;j++) indices.push(start,start+j+1,start+j,end,end+j,end+j+1);
    }
  }
  return {positions,colors,indices,skin,weights};
}

// Preserve each island's joints, atlas seams and distinct left/right
// orientation. The uncovered body is a modest fitted base outfit, NOT bare
// skin inferred from the source. The alternate cut is a separate skinned mesh.
function recut(part,mode,x,y,z) {
  const lining = mode==='off', side = x < 0 ? -1 : 1;
  if (part==='cap') {
    // Sport visor: trim the overhang, without distorting the crown.
    const over=Math.max(0,z-.105);
    return [x,y+.068*over,z-.25*over];
  }
  if (part==='shirt') {
    const sleeve = Math.min(1,Math.max(0,(Math.abs(x)-.114)/.070));
    const waist = Math.min(1,Math.max(0,(.52-y)/.132));
    return [x*(1-(lining? .092:.040)*waist)-side*sleeve*(lining? .030:.015),
      y+waist*(lining? .008:.004), (z+.046)*(1-(lining? .083:.033)*waist)-.046];
  }
  if (part==='shorts') {
    const leg = Math.min(1,Math.max(0,(.352-y)/.086));
    return [x-(x-side*.068)*leg*(lining? .21:.083),
      y+leg*(lining? .029:-.018),z-(z+.046)*leg*(lining? .21:.083)];
  }
  const foot = x-side*.079;
  if (!lining) return [x+foot*.032,y*.928,z+Math.max(0,z+.016)*.054];
  const e = Math.max(0,Math.min(1,(y-.014)/.060));
  return [x-foot*(.17+e*.04),y*(.82+.15*e),z-(z+.060)*(.088+.08*e)];
}

// Recomputed normals break the crown into dark rectangular UV patches.
// The sport visor's trim has a simple local Jacobian. Its inverse transpose
// transports the authored normal while leaving the crown shading intact.
function fitSportNormals(original, triangles, garment){
  const {position,normal}=original.attributes;
  if(!normal)return;
  const ids=new Set(triangles.flat()),n=new T.Vector3();
  const result=garment.geometry.attributes.normal;
  if(ids.size!==result.count)return;
  let i=0;
  for(const id of ids){
    n.fromBufferAttribute(normal,id);
    if(position.getZ(id)>.105)n.z=(n.z-.068*n.y)/.75;
    n.normalize();
    result.setXYZ(i++,n.x,n.y,n.z);
  }
}

function recutShell(source, shells, part, mode) {
  const a=source.geometry.attributes, ids=new Map();
  const positions=[], indices=[], uvs=[], skin=[], weights=[];
  const visible = mode==='off' ? [shells[0]] : shells;
  for (const triangles of visible) for (const id of triangles) {
    if (!ids.has(id)) {
      ids.set(id,ids.size);
      positions.push(...recut(part,mode,a.position.getX(id),a.position.getY(id),a.position.getZ(id)));
      uvs.push(a.uv.getX(id),a.uv.getY(id));
      for (const get of ['getX','getY','getZ','getW']) {
        skin.push(a.skinIndex[get](id));
        weights.push(a.skinWeight[get](id));
      }
    }
    indices.push(ids.get(id));
  }
  return {positions,indices,uvs,skin,weights};
}

// The sport cap is assembled around the measured crown. Samples are on the
// outermost triangle, not the underside of the visor or an idealized sphere.
function capTrim(p, cap, headBone, metal) {
  const positions=[], indices=[], skin=[], weights=[];
  const back={getX:i=>p.getX(i), getY:i=>-p.getZ(i), getZ:i=>p.getY(i)};
  const chart = metal ? back : p;
  const support = supportTable(chart,cap,true);
  function strip(samples, reverse=false) {
    let previous;
    for (const sample of samples) {
      const [x,y,dx,dy]=sample, first=positions.length/3;
      const row=[];
      for (const edge of [-1,0,1]) {
        const u=x+dx*edge, v=y+dy*edge;
        const r=hairHeight(chart,support(u,v),u,v);
        if (!Number.isFinite(r) || r < (reverse ? .165 : .815)) break;
        const h=r + (metal ? .0028 : .00054)*(edge===0?1.75:1);
        row.push(...(reverse ? [u,v,-h] : recut('cap','studio',u,h,v)));
      }
      if (row.length!==9) {previous=undefined;continue}
      positions.push(...row);
      for (let n=0;n<3;n++) {
        skin.push(headBone,0,0,0); weights.push(1,0,0,0);
      }
      if (previous!==undefined) for (let n=0;n<2;n++) {
        const a=previous+n,b=first+n;
        indices.push(a,b,b+1,a,b+1,a+1);
      }
      previous=first;
    }
  }
  if (metal) {
    // Rounded rectangular adjuster and central bar; project onto back panel.
    const loop=[];
    for (let i=0;i<=40;i++) {
      const a=i*Math.PI/20, c=Math.cos(a), s=Math.sin(a);
      const bow=t=>Math.sign(t)*Math.pow(Math.abs(t),.36);
      loop.push([.038+.017*bow(c),.799+.010*bow(s),.0019*c,.0019*s]);
    }
    strip(loop,true);
    strip(Array.from({length:12},(_,j)=>[.038,.789+j*.00185,.0016,0]),true);
  } else {
    for (let i=0;i<6;i++) {
      const a=(i+.5)*Math.PI/3, c=Math.cos(a), s=Math.sin(a);
      strip(Array.from({length:33},(_,j)=>{
        const t=.09+j*.026;
        return [.148*c*t,-.066+.155*s*t,-s*.00115,c*.00115];
      }));
    }
    for (const trim of [.209,.199]) strip(Array.from({length:51},(_,i)=>{
      const x=(i-25)*.0044;
      return [x,trim-5.2*x*x,0,.001];
    }));
  }
  return {positions,indices,skin,weights};
}

function toGeometry(data) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(data.skin,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(data.weights,4));
  if (data.uvs) g.setAttribute('uv',new T.Float32BufferAttribute(data.uvs,2));
  if (data.colors) g.setAttribute('color',new T.Float32BufferAttribute(data.colors,3));
  g.setIndex(data.indices);
  g.computeVertexNormals();
  return g;
}

const linings = {shirt:0x324058,shorts:0x20283c,leftShoe:0x748297,rightShoe:0x748297};
const sport = {shirt:0x3888be,shorts:0x365978,cap:0x224d69,leftShoe:0x922f27,rightShoe:0x922f27};

function garmentMaterial(source, part, mode) {
  if (mode==='off') return new T.MeshStandardMaterial({color:linings[part],side:T.DoubleSide,roughness:.89});
  const mat = new T.MeshStandardMaterial({map:source.material.map,color:0xffffff,roughness:.73,side:T.DoubleSide});
  // Retain highlights, seams, laces, pockets and the light/red logo from
  // the authored diffuse atlas instead of covering it with a flat color.
  mat.onBeforeCompile = shader => {
    shader.uniforms.alanClothHue={value:new T.Color(sport[part])};
    shader.fragmentShader='uniform vec3 alanClothHue;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
        float al = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        float preserve = max(smoothstep(.23,.71,al),smoothstep(.22,.50,diffuseColor.r-diffuseColor.g));
        vec3 dyed = alanClothHue * (.25 + 1.65*sqrt(max(0.0,al)));
        diffuseColor.rgb = mix(dyed,diffuseColor.rgb,preserve);
      `
    );
  };
  mat.customProgramCacheKey=()=>'alan-v11-studio-weave';
  return mat;
}

function bindChild(source, part, name, data, mat) {
  const mesh=new T.SkinnedMesh(toGeometry(data),mat);
  mesh.name='Alan_V11_'+name;
  mesh.bindMode=source.bindMode;
  mesh.bind(source.skeleton,source.bindMatrix);
  mesh.frustumCulled=false;
  mesh.castShadow=source.castShadow;
  mesh.receiveShadow=source.receiveShadow;
  mesh.userData.alanWardrobePart=part;
  source.add(mesh);
  return mesh;
}

// Optional actorSkins keeps world-space picking and diagnostic renders in
// sync. Never modify a shared GLTF source or dispose the original skeleton.
export function createAlanWardrobe(model, actorSkins) {
  let source, partition, headBone;
  model.traverse(mesh=>{
    if (source || !mesh.isSkinnedMesh || mesh.material?.name!=='tripo_mat_af9a3f0f') return;
    const a=mesh.geometry?.attributes, bones=mesh.skeleton?.bones;
    if (!a?.position || !a.uv || !a.skinIndex || !a.skinWeight || bones?.length!==65) return;
    headBone=bones.findIndex(b=>b.name.replace(/^mixamorig[:_]?/,'')==='Head');
    if (headBone<0) return;
    partition=partitionAlanWardrobe(mesh.geometry);
    if (partition) source=mesh;
  });
  if (!source) return {parts:[],apply(){},dispose(){}};
  const original=source.geometry, pieces=new Map(), tailored=[];
  model.traverse(o=>{
    if(o.isSkinnedMesh&&o.userData.alanCapDetail===113&&/^Alan_Cap(Brass|Stitch)$/.test(o.material?.name))
      tailored.push({mesh:o,visible:o.visible});
  });
  // The V11.3 groom belongs to the imported GLB. Its cap-compression key
  // keeps the default pose clear in other viewers too. Only a matching
  // skinned accessory may replace the V11.2 on-demand wardrobe lofts.
  const candidate=model.getObjectByName('Alan_V113_SweptLocks');
  const hasGroom=(source.userData.alanSculptRevision===113||source.parent?.userData?.alanSculptRevision===113)&&
    candidate?.isSkinnedMesh&&candidate.userData.alanSculptRevision===113&&
    candidate.userData.alanWardrobePart==='hair'&&candidate.material?.name==='Alan_V113_CocoaGroom'&&
    candidate.skeleton?.bones?.[headBone]===source.skeleton.bones[headBone]&&
    candidate.morphTargetDictionary?.wardrobeCapCompression===0&&candidate.morphTargetInfluences?.length===1;
  const groom=hasGroom?candidate:null;
  const initialGroom=groom&&[groom.visible,groom.morphTargetInfluences[0]];
  if(groom){groom.visible=false;groom.morphTargetInfluences[0]=1}
  let subset, previous='', released=false, stable=false;
  function mask(state) {
    const full = !Object.keys(state).length;
    if (full && !stable) {
      source.geometry=original;
      return;
    }
    if (!subset) {
      // A private index view, not a clone of all the actor's morph buffers.
      subset=new T.BufferGeometry();
      // For a dedicated viewer, one geometry identity prevents duplicating
      // the entire morph texture on first garment change. Each BufferAttribute
      // wrapper owns its GPU lifetime, but reuses the original CPU arrays.
      const own=a=>{
        const b=new T.BufferAttribute(a.array,a.itemSize,a.normalized);
        b.name=a.name;b.gpuType=a.gpuType;
        return b;
      };
      for (const [name,attr] of Object.entries(original.attributes)) subset.setAttribute(name,stable?own(attr):attr);
      subset.morphAttributes=stable?Object.fromEntries(Object.entries(original.morphAttributes)
        .map(([key,list])=>[key,list.map(own)])):original.morphAttributes;
      subset.morphTargetsRelative=original.morphTargetsRelative;
      subset.setIndex(new T.BufferAttribute(new original.index.array.constructor(original.index.count),1)
        .setUsage(T.DynamicDrawUsage));
    }
    if(full){
      subset.index.array.set(original.index.array);subset.index.needsUpdate=true;
      subset.setDrawRange(0,Infinity);source.geometry=subset;return;
    }
    let cursor=0;
    function append(shells) {
      for (const triangles of shells) {
        subset.index.array.set(triangles,cursor);
        cursor+=triangles.length;
      }
    }
    append(partition.body);
    for (const slot of WARDROBE_PARTS) if (!state[slot]) append(partition.slots[slot]);
    subset.index.needsUpdate=true;
    subset.setDrawRange(0,cursor);
    source.geometry=subset;
  }
  function instantiate(slot, mode) {
    const meshes=[];
    const add=(part,name,data,m)=>meshes.push(bindChild(source,part,name,data,m));
    if (slot==='cap' && mode==='off') {
      if(groom)return meshes;
      const tier=source.userData.alanLod ?? source.parent?.userData?.alanLod;
      const density=tier==='low' ? 0 : tier==='high' ? 1 : tier==='ultra' ? 2 :
        original.attributes.position.count<11000 ? 0 : 1;
      const hair=sculptCrown(original,partition.slots,headBone,density);
      if (hair.indices.length) add('hair','SweptLocks',hair,new T.MeshStandardMaterial({
        vertexColors:true,roughness:.56,side:T.DoubleSide
      }));
    } else {
      const data=recutShell(source,partition.slots[slot],slot,mode);
      add(slot,slot+'_'+mode,data,garmentMaterial(source,slot,mode));
      if (slot==='cap') {
        if(tailored.length)fitSportNormals(original,partition.slots.cap,meshes[0]);
        for (const metal of [false,true]) {
          const trim=capTrim(original.attributes.position,partition.slots.cap[0],headBone,metal);
          if (trim.indices.length) add('cap',metal?'Buckle':'Seams',trim,
            new T.MeshStandardMaterial({side:T.DoubleSide,color:metal?0xd6a769:0x243747,
              roughness:metal? .32:.8,metalness:metal? .68:0}));
        }
      }
    }
    if (actorSkins) actorSkins.push(...meshes);
    return meshes;
  }
  function apply(value) {
    if (released || (!value && !previous)) return;
    const state=normalizeAlanWardrobe(value);
    const key=Object.keys(state).length ? JSON.stringify(state) : '';
    if (key===previous) return;
    mask(state);
    // Fitted to the original crown only. Sport has its own recut trim.
    for(const {mesh,visible} of tailored)mesh.visible=visible&&!state.cap;
    if(groom){
      groom.visible=state.cap==='off';
      groom.morphTargetInfluences[0]=groom.visible?0:1;
    }
    if (state.cap==='off') source.userData.alanCapHidden=true;
    else delete source.userData.alanCapHidden;
    for (const group of pieces.values()) for (const mesh of group) mesh.visible=false;
    for (const [name,mode] of Object.entries(state)) {
      const variant=name+':'+mode;
      if (!pieces.has(variant)) pieces.set(variant,instantiate(name,mode));
      for (const mesh of pieces.get(variant)) mesh.visible=true;
    }
    previous=key;
  }
  function dispose() {
    if (released) return;
    released=true;
    for(const {mesh,visible} of tailored)mesh.visible=visible;
    if(groom)[groom.visible,groom.morphTargetInfluences[0]]=initialGroom;
    source.geometry=original;
    delete source.userData.alanCapHidden;
    for (const group of pieces.values()) for (const mesh of group) {
      const i=actorSkins?.indexOf(mesh);
      if (i>=0) actorSkins.splice(i,1);
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    pieces.clear();
    if (subset) {
      // Shared attributes belong to the GLB cache, not this actor.
      if(!stable){subset.attributes={};subset.morphAttributes={}}
      subset.dispose();
    }
  }
  function useStableMask(){
    if(released||subset||previous)return;
    const streams=[...Object.values(original.attributes),...Object.values(original.morphAttributes).flat()];
    if(streams.some(a=>a.isInterleavedBufferAttribute||a.isFloat16BufferAttribute))return;
    stable=true;mask({});
  }
  return {parts:WARDROBE_PARTS,apply,dispose,useStableMask};
}
