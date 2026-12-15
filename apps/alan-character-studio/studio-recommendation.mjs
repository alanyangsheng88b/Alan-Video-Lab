const purposes=Object.freeze({
 quick:{name:'快速预览',mode:'quick',quality:'low',low:'low',tex:0,smallTex:0,budget:30000},
 motion:{name:'动画视频',mode:'animation',quality:'medium',low:'low',tex:0,smallTex:0,budget:60000},
 fidelity:{name:'高度还原',mode:'detail',quality:'high',low:'medium',tex:1024,smallTex:512,budget:0},
 quality:{name:'高清制作',mode:'detail',quality:'ultra',low:'medium',tex:2048,smallTex:1024,budget:0},
});
export function recommendAvatar(input='motion',{coarse=false,cores,ram,width,height}={}){
 const pick=purposes[input]??purposes.motion;
 const constrained=coarse||Number.isFinite(cores)&&cores<=4||Number.isFinite(ram)&&ram<=4;
 const hasImage=Number.isFinite(width)&&width>0&&Number.isFinite(height)&&height>0;
 const smallPhoto=hasImage&&Math.min(width,height)<480;
 const capable=Number.isFinite(cores)&&cores>=8&&(!Number.isFinite(ram)||ram>=8);
 let quality=constrained?pick.low:pick.quality, textureSize=constrained?pick.smallTex:pick.tex;
 if(quality==='ultra'&&(!capable||smallPhoto))quality='high';
 if(smallPhoto)textureSize=Math.min(textureSize,512);
 const maxTriangles=pick.budget===30000?30000:constrained?60000:pick.budget;
 const qualityWarnings=smallPhoto?['图片短边小于 480px。更高网格不会补回缺失的五官细节。']:[];
 return Object.freeze({label:pick.name,mode:pick.mode,quality,textureSize,maxTriangles,render:'mesh',constrained,qualityWarnings});
}
