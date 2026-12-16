// Only summaries, never SceneIR, files, credentials or cloud state. The editor
// remains the sole owner of project data, and updates this index after a save.
const indexKey='alan-video-lab:project-summaries:2';
const validId=/^(current|example|[a-f0-9]{32})$/;
export function projectId(query){
 const id=new URLSearchParams(query).get('project');
 return (id&&/^[a-f0-9]{32}$/.test(id))?id:null;
}
export function records(store){
 try{
  const value=JSON.parse(store.getItem(indexKey));
  return Array.isArray(value)?value.filter(r=>r&&validId.test(r.id)&&typeof r.title==='string'&&
   r.title.length<=120&&Number.isFinite(r.duration)&&r.duration>=0&&Number.isInteger(r.clips)&&
   r.clips>=0&&Number.isFinite(r.savedAt)).slice(0,8).map(({id,title,duration,clips,savedAt,thumbnail})=>({
    id,title,duration,clips,savedAt,thumbnail:typeof thumbnail==='string'&&thumbnail.length<32000&&
    /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(thumbnail)?thumbnail:undefined
   })):[];
 }catch{return []}
}
export function recordProject(store,row){
 if(!validId.test(row.id))return;
 try{store.setItem(indexKey,JSON.stringify([row,...records(store).filter(r=>r.id!==row.id)].slice(0,8)))}catch{}
}
export function projectTitle(clips){
 const opening=clips.find(c=>c.track===1&&c.kind==='scene');
 return String(opening?.ir?.title||opening?.name||clips[0]?.name||'未命名工程').slice(0,120);
}
