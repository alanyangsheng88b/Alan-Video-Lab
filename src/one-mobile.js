import './one-mobile.css';

// Use the same buttons, handlers, panels and history in each orientation.
// The cinematic shell finishes placing its controls at the end of editor setup.
export function installOneMobile({app}){
 if(app.dataset.oneWorkspace!=='true')return;
 if(app.classList.contains('cine-shell'))mount(app);
 else queueMicrotask(()=>mount(app));
}

function mount(app){
 const by=id=>document.getElementById(id);
 const compact=matchMedia('(max-width:1024px), (max-height:500px)');
 const quick=by('oneQuick'),menu=by('studioProjectMenu'),assistant=by('cineAssistant');
 const advanced=by('studioAdvanced'),nav=app.querySelector('.workspace-nav');
 const properties=by('studioAssistant'),library=by('studioLibrary');
 if(!quick||!assistant||!properties||!library||quick.dataset.touchReady)return;
 quick.dataset.touchReady='true';

 // Keep stable anchors even when the legacy header switches to display:contents.
 const moves=[
  [by('undo'),()=>assistant.before(by('undo'))],
  [by('redo'),()=>assistant.before(by('redo'))],
  [by('oneExport'),()=>assistant.after(by('oneExport'))],
  [by('export'),()=>menu.append(by('export'))],
  [advanced,()=>quick.append(advanced)],
  [nav,()=>quick.after(nav)]
 ].map(([button,dock])=>{
  const slot=document.createComment(button.id||'workspace navigation');
  button.before(slot);
  return ()=>compact.matches?dock():slot.after(button);
 });
 const layout=()=>moves.forEach(place=>place());
 layout();
 compact.addEventListener('change',layout);

 // The primary drawer controls remain visible when the advanced tools are folded.
 // Do not open a sheet when selecting a clip: that would intercept an edge trim.
 const modules=by('oneModulesPanel'),moduleButton=by('oneModules'),editing=by('oneProEditing');
 // At phone widths that cannot fit another 44px header target, keep the
 // same launcher in the existing project menu. Do not squeeze touch targets.
 const narrow=matchMedia('(max-width:365px)'),moduleSlot=document.createComment('module launcher');
 moduleButton.before(moduleSlot);
 const dockModules=()=>narrow.matches?menu.append(moduleButton):moduleSlot.after(moduleButton);
 dockModules();narrow.addEventListener('change',dockModules);
 const actions=[
  [moduleButton,library,modules],
  [by('oneStart'),library,by('oneStartForm')],[by('oneExport'),library,by('oneExportPanel')],
  [by('oneMaterials'),library],[by('oneProperties'),properties]
 ];
 let opener;
 const drawerMode=()=>compact.matches||app.classList.contains('simple-workspace');
 for(const [button,panel,section] of actions){
  button.setAttribute('aria-controls',section?.id??panel.id);
  button.addEventListener('click',()=>{
   if(panel.classList.contains('drawer-open')&&(panel===library||drawerMode()))opener=button;
  });
 }
 by('oneExample').addEventListener('click',()=>{
  if(!by('oneStartForm').hidden)opener=by('oneExample');
 });
 // Do not anchor a resized sheet on controls belonging to a different section.
 // Preserve a scrolled or focused field if it is already visible.
 const orientation=matchMedia('(orientation:landscape)');
 orientation.addEventListener('change',()=>requestAnimationFrame(()=>{
  if(!compact.matches||!opener||!properties.classList.contains('drawer-open'))return;
  const field=properties.contains(document.activeElement)?document.activeElement:by('contextPath')||by('properties');
  const r=field?.getBoundingClientRect(),panel=properties.getBoundingClientRect();
  const sticky=properties.querySelector('.studio-inspector-nav')?.getBoundingClientRect();
  if(r&&sticky&&(r.top>=panel.bottom||r.bottom<=sticky.bottom))properties.scrollTop+=r.top-sticky.bottom-10;
 }));
 const sync=()=>{
  for(const [button,panel,section] of actions){
   if(panel===properties&&!drawerMode()){button.removeAttribute('aria-expanded');continue}
   button.setAttribute('aria-expanded',String(panel.classList.contains('drawer-open')&&
    (section?!section.hidden:panel!==library||by('oneStartForm').hidden&&by('oneExportPanel').hidden&&modules.hidden&&editing?.hidden!==false)));
  }
  if(opener&&!library.classList.contains('drawer-open')&&!properties.classList.contains('drawer-open')){
   if(!document.querySelector('dialog[open]')&&
     (document.activeElement===document.body||properties.contains(document.activeElement)||library.contains(document.activeElement)))
    opener.focus({preventScroll:true});
   opener=null;
  }
 };
 const watch=new MutationObserver(sync);
 for(const node of [library,properties,by('oneStartForm'),by('oneExportPanel'),modules,editing].filter(Boolean))
  watch.observe(node,{attributes:true,attributeFilter:['class','hidden']});
 by('workspaceMode').addEventListener('click',sync);
 compact.addEventListener('change',sync);
 sync();
}
