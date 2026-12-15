/**
 * V2.3 local generator contract. A tier is a sampling density, not evidence
 * that more of a subject was observed. The source report is never mutated.
 * No URL, identity token, bitmap or arbitrary input object is copied into
 * the settings or serialized by this module.
 */
export const MESH_QUALITIES=Object.freeze(['low','medium','high','ultra']);
export const GENERATION_MODES=Object.freeze(['quick','animation','detail','custom']);
export const CHARACTER_STYLES=Object.freeze(['auto','real','chibi','cartoon','anime','realistic']);
export const WEAVE_RESOLUTIONS=Object.freeze([0,512,1024,2048]);
export const MESH_REGIONS=Object.freeze(['face','hair','apparel','body']);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function choice(value,values,name) {
 if(!values.includes(value))throw RangeError(name+'不受支持：'+String(value));
 return value;
}
function number(value,lo,hi,name,integer=false) {
 const n=typeof value==='string'&&value.trim()!==''?Number(value):value;
 if(!Number.isFinite(n)||n<lo||n>hi||integer&&!Number.isInteger(n))throw RangeError(name+'超出支持范围。');
 return n;
}

export function normalizeGenerationSettings(settings={},quality='medium') {
 if(!settings||typeof settings!=='object'||Array.isArray(settings))throw TypeError('人物生成设置无效。');
 const q=choice(quality,MESH_QUALITIES,'人物精度'), i=MESH_QUALITIES.indexOf(q);
 // With settings omitted, preserve the V2.1/2.2 uniform sampling grid.
 const mode=choice(settings.mode??'custom',GENERATION_MODES,'生成模式');
 const style=choice(settings.style??'auto',CHARACTER_STYLES,'人物风格');
 const shifts={
  // Avoid expensive strands, tailoring and covered skin during test fitting.
  quick:[0,-1,-1,-3],
  // Spend the frame budget on skinned joints and face, not invisible hair layers.
  animation:[0,-1,0,1],
  // Emphasize silhouette, face and fine fabric details in close-ups.
  detail:[1,1,0,0],
  custom:[0,0,0,0]
 }[mode];
 const lod={}, overrides={};
 MESH_REGIONS.forEach((region,j)=>{
  const key=region+'Quality', request=choice(settings[key]??'auto',['auto',...MESH_QUALITIES],region+' 精度');
  overrides[key]=request;
  lod[region]=request==='auto'?MESH_QUALITIES[clamp(i+shifts[j],0,3)]:request;
 });
 const textureSize=choice(number(settings.textureSize??0,0,2048,'衣料贴图',true),WEAVE_RESOLUTIONS,'衣料贴图');
 const seed=number(settings.seed??0,0,65535,'发束种子',true);
 const roughness=number(settings.roughness??1,.5,1.5,'衣料粗糙度');
 const maxTriangles=number(settings.maxTriangles??0,0,300000,'三角面预算',true);
 if(maxTriangles&&maxTriangles<10000)throw RangeError('三角面预算过低，最低可选 10,000。');
 return Object.freeze({quality:q,mode,style,...overrides,seed,roughness,textureSize,maxTriangles,lod:Object.freeze(lod)});
}

// Softly regularize a measured face instead of replacing it with a named
// template. Increasing the head changes the skeleton and shortens the legs,
// rather than scaling the face transform after the rest pose is bound.
const stylePriors={
 // head height, leg length, aperture, eye width, jaw, depth, strength
 chibi:    [.397,.291,.90,.246,.848,.946,.60],
 cartoon:  [.293,.369,.71,.212,.788,.980,.47],
 anime:    [.241,.442,.76,.229,.598,.917,.54],
 real:     [.175,.469,.43,.177,.692,1.09,.32],
 realistic:[.153,.496,.36,.165,.673,1.13,.59]
};
export function applyGenerationStyle(analysis,settings) {
 const style=settings.style;
 if(style==='auto')return analysis;
 const [head,leg,open,wide,jaw,depth,t]=stylePriors[style];
 const towards=(v,p,k=t)=>Number.isFinite(v)?v+(p-v)*k:p;
 const src=analysis.profile, proportions={...analysis.proportions},face={...src.face};
 const measured=proportions.headWidth/proportions.headHeight;
 if(!Number.isFinite(face.widthHeight)&&Number.isFinite(measured))face.widthHeight=measured;
 proportions.headHeight=towards(proportions.headHeight,head);
 proportions.legLength=towards(proportions.legLength,leg);
 face.eyeOpen=towards(face.eyeOpen,open);
 face.eyeWidth=towards(face.eyeWidth,wide);
 face.jawWidth=towards(face.jawWidth,jaw);
 // A side reference wins over the style prior.
 if(!Number.isFinite(face.depth)||src.evidence?.depth!=='side-silhouette')
  face.depth=towards(face.depth,depth,t*.5);
 const base=style==='realistic'?'real':style==='anime'?'cartoon':style;
 return {...analysis,style:base,proportions,profile:{...src,face}};
}

/** Deterministic per-lock variation: changing seed never changes the rig,
 * face measurements, clothing or motion. Seed zero keeps previous framing. */
export function lockPhase(seed) {
 if(!seed)return 0;
 let h=Math.imul(seed^0x384f31,0x45d9f3b);
 h=Math.imul(h^(h>>>16),0x45d9f3b);
 return ((h^(h>>>16))>>>0)/4294967296*Math.PI*2;
}
