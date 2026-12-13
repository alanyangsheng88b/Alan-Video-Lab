// Static scene factors. A rig belongs to the generated base shot, not the
// overlaid character's source scene. Diagnostic passes replace PBR materials.
export const canGradeSurface=c=>c?.kind==='scene'&&c.track===1&&c.scene==='generated'&&!!c.ir&&
 (!c.style||c.style==='beauty');
export const canGradeLights=c=>canGradeSurface(c)&&c.ir.version===2&&!!c.ir.cinema;

// Explicit numeric vocabulary: [localized label, minimum, maximum, default].
// The same bounds drive the review brief, manual gain controls and validation.
export const lightGains={keyGain:['主光',0,2,1],fillGain:['补光',0,2,1],rimGain:['轮廓光',0,2,1]};
export const lighting={
 ...lightGains,exposure:['曝光',.5,2,1],environment:['环境反射',0,1,0],
 bloom:['高亮光晕',0,1,0],grade:['电影色彩',0,1,0],ssao:['环境遮蔽',0,1,0]
};
export const surface={roughness:['粗糙度',0,1],metalness:['金属度',0,1]};
export const gradeOps=Object.fromEntries([['material',surface],['lighting',lighting]].flatMap(
 ([scope,fields])=>Object.entries(fields).map(([key,[label,min,max]])=>[
  scope+'.'+key,[label,'整片段 '+min+' 到 '+max,min,max]
 ])
));
export const gradeByName=Object.fromEntries(Object.entries(gradeOps).map(([op,[label]])=>[label,op]));
