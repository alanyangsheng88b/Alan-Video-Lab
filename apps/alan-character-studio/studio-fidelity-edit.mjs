// Deterministic local command vocabulary: these are geometry operations,
// not an LLM, remote provider or arbitrary prose interpretation.
export function parseFidelityEdit(input, profile={}){
 const s=String(input??'').trim().replace(/[。！!]+$/u,'').replace(/\s+/gu,'');
 const bounded=(v,fallback,min,max)=>Math.min(max,Math.max(min,Number.isFinite(v)?v:fallback));
 if(/^(让)?眼睛(再)?(大一点|大一些|加大)$/u.test(s)){
  const oldW=profile.face?.eyeWidth??.22,oldH=profile.face?.eyeOpen??.64;
  const w=bounded(oldW*1.075,.236,.10,.293),h=bounded(oldH*1.06,.68,.22,1.23);
  const face={...(w>oldW?{eyeWidth:w}:{}),...(h>oldH?{eyeOpen:h}:{})};
  if(!Object.keys(face).length)throw Error('当前眼部尺寸已到本工具的安全上限。');
  return {scope:'face',patch:{face},label:'微调眼部几何'};
 }
 if(/^(让)?(刘海(不要|别)遮住眼睛|把刘海抬高一点|刘海抬高)$/u.test(s)){
  const v=bounded((profile.hair?.fringe??.63)-.15,.48,.08,.94);
  return {scope:'hair',patch:{hair:{fringe:v}},label:'抬高刘海'};
 }
 if(/^(让)?裤子(再)?(宽松一点|宽松些|加宽)$/u.test(s)){
  const old=profile.clothing?.pantWidthScale??1;
  const v=bounded(old*1.08,1.08,.82,1.27);
  if(v<=old)throw Error('当前裤腿宽度已到可调上限。');
  return {scope:'clothing',patch:{clothing:{pantWidthScale:v}},label:'微调当前裤腿宽度'};
 }
 if(/^(脸部|脸|面部)(更接近原图|更像原图)$/u.test(s))return {scope:'fit',label:'检查原图可见轮廓'};
 if(/^(恢复|还原)(原图)(上衣|衣服)(的)?颜色$/u.test(s))return {scope:'restore-shirt',label:'恢复本机原图上衣颜色'};
 return null;
}
