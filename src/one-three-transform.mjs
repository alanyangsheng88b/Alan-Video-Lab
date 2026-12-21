const scaleDeg=180/Math.PI;
const rule=(label,min,max,factor=1)=>Object.freeze({label,min,max,factor});
export const THREE_TRANSFORMS=Object.freeze({
 position:rule('位置',-30,30),
 rotation:rule('旋转（°）',-100*scaleDeg,100*scaleDeg,scaleDeg),
 scale:rule('缩放',.02,20)
});
export function transformRule(key){
 if(!Object.hasOwn(THREE_TRANSFORMS,key))throw Error('此变换属性不可编辑。');
 return THREE_TRANSFORMS[key];
}
export function uiTransformVector(key,vector){
 const {factor}=transformRule(key);
 return vector.map(v=>v*factor);
}
export function sceneTransformVector(key,vector){
 const {label,min,max,factor}=transformRule(key);
 if(!Array.isArray(vector)||vector.length!==3||Array.from(vector).some(v=>!Number.isFinite(v)||v<min||v>max))
  throw Error(label+'须为三个有效数值，并在控件标示范围内。');
 return vector.map(v=>v/factor);
}
