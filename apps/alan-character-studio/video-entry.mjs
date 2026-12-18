// Vite defines this boolean only when embedding in the unified video release.
export const inVideo=import.meta.env?.VITE_ALAN_VIDEO_BUNDLE===true;
export const linkToEditor=()=>{
 const a=document.createElement('a');
 a.href='/?studio=editor';
 a.textContent='← 视频剪辑';
 a.className='video-return';
 return a;
};
export function characterReturn(){
 const brand=document.querySelector('header .brand');
 if(!brand)return;
 const link=linkToEditor();
 brand.replaceChildren(link);
}
export function characterFallback(node){
 if(!node||node.querySelector('.video-return'))return;
 node.append(linkToEditor());
 for(const [href,title] of [['/avatar/','本机图片生成'],['/portable/','打开本机角色包']]){
  const a=document.createElement('a');a.href=href;a.textContent=title;node.append(a);
 }
}
