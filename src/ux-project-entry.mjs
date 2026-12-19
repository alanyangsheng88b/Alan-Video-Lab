// URL-state router for the first UX V2 slice. Query routes work on both
// single-page static hosting and private preview subpaths without rewrite rules.
export const hasOverviewRoute = search => new URLSearchParams(search).get('studio')==='overview';
const valid=id=>typeof id==='string'&&/^(current|example|[a-f0-9]{32})$/.test(id);

// Approved stable module IDs map onto usable editors. M11 remains in global Help;
// M09 routes to the shared template catalog.
export const studioTools=Object.freeze({M01:'writing',M02:'editing',M03:'character',M04:'voice',M05:'motion-library',M06:'motion',M07:'scene',M08:'electronics',M09:'templates',M10:'assets',M12:'project'});

export function projectEntry(href,{id,view='overview',privateActor=false,guide=false,moduleId}={}){
 if(!valid(id)||!['overview','editor','home'].includes(view))throw Error('工程入口无效');
 const u=new URL(href),q=u.searchParams;
 for(const k of ['studio','project','workspace','tool','flow'])q.delete(k);
 q.set('studio',view);
 q.set('layout','alpha3');
 if(view!=='home'){
  if(id==='example')q.set('workspace','example');
  else if(privateActor)q.set('workspace','actor');
  if(id!=='current'&&id!=='example')q.set('project',id);
  if(guide&&id!=='current'&&id!=='example')q.set('flow','guide');
  if(view==='editor'&&moduleId!==undefined){
   if(!Object.hasOwn(studioTools,moduleId))throw Error('工作台入口未知');
   if(studioTools[moduleId]!=='editing')q.set('tool',studioTools[moduleId]);
  }
 }
 return u;
}

export function overviewAccess(search,{project,exists,clipCount,readError=false}){
 const q=new URLSearchParams(search);
 if(readError) return 'error';
 if(q.has('project')&&(!valid(project)||q.get('project')!==project||!/^[a-f0-9]{32}$/.test(project)))return 'missing';
 if(q.get('workspace')==='example'&&project!=='example')return 'missing';
 if(project==='example')return 'sample';
 if(exists||clipCount>0)return 'saved';
 if(q.get('flow')==='guide'&&/^[a-f0-9]{32}$/.test(project))return 'draft';
 return 'missing';
}
