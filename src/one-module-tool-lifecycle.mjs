// One professional-tool ownership slot shared by the workspace's existing
// module region and its dedicated Editing panel. A delayed hidden-panel
// callback may only release its own view, not an incoming active tool.
export function createModuleToolLifecycle(){
 let active=null;
 function release(owner){
  if(!active||(owner!==undefined&&active.owner!==owner))return;
  const previous=active;active=null;previous.dispose?.();
 }
 function mount(registered,host,owner){
  release();
  if(typeof registered!=='function')return false;
  const result=registered(host);
  active={owner,dispose:typeof result==='function'?result:result?.dispose,refresh:result?.refresh};
  return true;
 }
 function refresh(owner){
  if(active&&(owner===undefined||active.owner===owner))active.refresh?.();
 }
 return {mount,release,refresh};
}
