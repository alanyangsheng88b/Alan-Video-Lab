export const alpha3Routes=Object.freeze(['editing','character','motion','directory','writing','scene','electronics','three','voice','music','assets','render','project','motion-library','templates','tasks']);
const known=new Set(alpha3Routes);
export function alpha3Entry(search){
 const q=new URLSearchParams(search),studio=q.get('studio'),layout=q.get('layout');
 if(studio&&studio!=='home'&&studio!=='editor')return false;
 return layout==='alpha3'||(!layout&&!studio&&!q.has('workspace'));
}
export function alpha3View(search){
 const q=new URLSearchParams(search),tool=q.get('tool');
 if(q.get('studio')==='home')return 'home';
 return known.has(tool)?tool:'editing';
}
export function alpha3Href(href,tool,privateActor=false){
 if(tool!=='home'&&!known.has(tool))throw Error('未知工作台');
 const u=new URL(href);
 // A packaged Home defaults to the owner's current actor. Persist that
 // choice when leaving Home so a deep-link reload cannot switch to Example.
 if(privateActor&&tool!=='home'&&!u.searchParams.has('workspace')&&
   (!u.searchParams.has('studio')||u.searchParams.get('studio')==='home'))u.searchParams.set('workspace','actor');
 u.searchParams.set('layout','alpha3');
 u.searchParams.set('studio',tool==='home'?'home':'editor');
 if(tool==='home')u.searchParams.delete('flow');
 if(tool==='editing'||tool==='home')u.searchParams.delete('tool');
 else u.searchParams.set('tool',tool);
 return u;
}
