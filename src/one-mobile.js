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
 const actions=[
  [by('oneStart'),library,by('oneStartForm')],[by('oneExport'),library,by('oneExportPanel')],
  [by('oneMaterials'),library],[by('oneProperties'),properties]
 ];
 let opener;
 for(const [button,panel] of actions){
  button.setAttribute('aria-controls',panel.id);
  button.addEventListener('click',()=>{
   if(!compact.matches||!panel.classList.contains('drawer-open'))return;
   opener=button;
   const target=button.id==='oneProperties'?by('contextPath')||by('properties'):
    button.id==='oneMaterials'?by('import'):button.id==='oneStart'?by('oneTopic'):by('oneExportFormat');
   // Only the drawer should scroll. scrollIntoView can move the actual preview
   // above the screen in iOS split view, especially with the keyboard open.
   const sticky=panel.querySelector('.studio-inspector-nav')||panel.querySelector('.drawer-toggle');
   if(target&&sticky)panel.scrollTop+=target.getBoundingClientRect().top-sticky.getBoundingClientRect().bottom-12;
  });
 }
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
   if(!compact.matches){button.removeAttribute('aria-expanded');continue}
   button.setAttribute('aria-expanded',String(panel.classList.contains('drawer-open')&&
    (section?!section.hidden:panel!==library||by('oneStartForm').hidden&&by('oneExportPanel').hidden)));
  }
  if(opener&&!library.classList.contains('drawer-open')&&!properties.classList.contains('drawer-open')){
   if(compact.matches&&!document.querySelector('dialog[open]')&&
     (document.activeElement===document.body||properties.contains(document.activeElement)||library.contains(document.activeElement)))
    opener.focus({preventScroll:true});
   opener=null;
  }
 };
 const watch=new MutationObserver(sync);
 for(const node of [library,properties,by('oneStartForm'),by('oneExportPanel')])
  watch.observe(node,{attributes:true,attributeFilter:['class','hidden']});
 compact.addEventListener('change',sync);
 sync();
}
