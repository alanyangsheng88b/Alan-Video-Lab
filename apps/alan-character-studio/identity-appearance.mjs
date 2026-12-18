/**
 * A local appearance patch, not a makeup/template replacement. Design state
 * is small enough to replay per image; do not accept opaque material/file
 * references, free-form input, source bitmaps, world units or joint changes.
 */
const numeric=(lo,hi)=>v=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
const option=(...values)=>v=>values.includes(v);
const color=v=>typeof v==='string'&&/^#[a-f\d]{6}$/i.test(v);
const colorArray=max=>v=>Array.isArray(v)&&v.length<=max&&v.every(color);
const bool=v=>typeof v==='boolean';
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const recordOf=(keys,check)=>value=>plain(value)&&Object.keys(value).length>0&&Object.keys(value).every(k=>keys.includes(k)&&check(value[k]));
const trace=v=>Array.isArray(v)&&v.length===5&&v.every(x=>x===null||numeric(.82,1.23)(x));
const sleeves=recordOf(['left','right'],numeric(.17,1));
const fabrics=recordOf(['torso','sleeveLeft','sleeveRight','hood','cuffLeft','cuffRight','waistband'],color);
const own=(o,k)=>Object.hasOwn(o,k);
const shape={
 face:{
  widthHeight:numeric(.62,1.23),depth:numeric(.70,1.34),eyeSpacing:numeric(.27,.51),
  eyeWidth:numeric(.10,.293),eyeOpen:numeric(.22,1.23),eyeY:numeric(.42,.68),eyeTilt:numeric(-.25,.25),
  browDistance:numeric(.024,.079),browArch:numeric(0,1),irisColor:color,lipColor:color,
  lowerLip:numeric(.116,.333),lipWidth:numeric(.116,.48),noseY:numeric(.51,.815),
  noseWidth:numeric(.075,.295),noseDepth:numeric(.014,.15),templeWidth:numeric(.78,1),jawWidth:numeric(.50,.94)
 },
 hair:{fringe:numeric(0,1),length:numeric(0,1),part:numeric(0,1),curl:numeric(0,1),volume:numeric(0,1)},
 clothing:{
  top:option('shirt','tee','hoodie','longSleeve','jacket'),bottom:option('jeans','shorts','skirt','trousers'),
  bag:bool,bagSide:option('left','right'),bagColor:color,sleeveLength:numeric(.22,1),hemWidth:numeric(0,1),
  pantWidthScale:numeric(.82,1.27),shirtWidthScale:numeric(.87,1.21),colorBlocks:colorArray(6),shoeColors:colorArray(3),
  sleeveBySide:sleeves,torsoWidthProfile:trace,garmentColors:fabrics,hoodHeightScale:numeric(.83,1.20),hoodDepthScale:numeric(.84,1.21)
 },
 palette:{skin:color,hair:color,eyes:color,shirt:color,pants:color,shoes:color}
};
const paletteScope={skin:'face',eyes:'face',hair:'hair',shirt:'clothing',pants:'clothing',shoes:'clothing'};

/** Validate first, before allocating meshes or perturbing the current rig.
 * An explicit null restores that field; replace:true restores omitted fields.
 * Locks win over either action. Existing validated state is not mutated. */
export function mergeAppearanceOverrides(current,patch,{replace=false,locked=[]}={}) {
 if(!plain(patch)||!Array.isArray(locked)||locked.some(k=>!['face','hair','clothing'].includes(k)))throw TypeError('局部比例设置无效。');
 const out={};
 for(const k of Object.keys(patch))if(!own(shape,k))throw RangeError('未知人物编辑范围：'+k);
 for(const [scope,allowed] of Object.entries(shape)){
  const changes=patch[scope];
  if(changes!==undefined&&changes!==null&&!plain(changes))throw TypeError('局部参数不是结构化数据：'+scope);
  for(const k of Object.keys(changes??{}))if(!own(allowed,k))throw RangeError('不支持调整：'+k);
  const before=current[scope]??{},next={};
  for(const [key,valid] of Object.entries(allowed)){
   const frozen=locked.includes(scope==='palette'?paletteScope[key]:scope);
   const specified=plain(changes)&&own(changes,key);
   if(specified&&changes[key]!==null&&!valid(changes[key]))throw RangeError('参数超出可用范围：'+key);
   const value=frozen?before[key]:specified?changes[key]:replace||changes===null?undefined:before[key];
   if(value!==undefined&&value!==null)next[key]=value&&typeof value==='object'?structuredClone(value):value;
  }
  if(Object.keys(next).length)out[scope]=next;
 }
 return out;
}
export const APPEARANCE_SCOPE=Object.freeze({
 shirt:Object.freeze(['top','sleeveLength','hemWidth','shirtWidthScale','sleeveBySide','torsoWidthProfile','garmentColors','hoodHeightScale','hoodDepthScale','colorBlocks']),
 pants:Object.freeze(['bottom','hemWidth','pantWidthScale']),
 leftShoe:Object.freeze(['shoeColors']),
 rightShoe:Object.freeze(['shoeColors']),
 bag:Object.freeze(['bag','bagSide','bagColor'])
});
