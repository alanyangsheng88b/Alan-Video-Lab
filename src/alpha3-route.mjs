export const alpha3Routes=Object.freeze(['editing','character','motion','directory','writing','scene','electronics','three','voice','music','assets','render','project']);
const known=new Set(alpha3Routes);
export function alpha3Entry(search){
 const q=new URLSearchParams(search),studio=q.get('studio'),layout=q.get('layout');
 if(studio&&studio!=='home'&&studio!=='editor')return false;
 return layout==='alpha3'||(!layout&&!studio&&!q.has('workspace'));
}
export function alpha3View(search){
 const tool=new URLSearchParams(search).get('tool');
 return known.has(tool)?tool:'editing';
}
export function alpha3Href(href,tool){
 if(!known.has(tool))throw Error('未知工作台');
 const u=new URL(href);
 u.searchParams.set('layout','alpha3');
 if(tool==='editing')u.searchParams.delete('tool');else{
  u.searchParams.set('studio','editor');u.searchParams.set('tool',tool);
 }
 return u;
}
