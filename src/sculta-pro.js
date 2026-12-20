import {installCatalog} from './sculta-catalog-ui.js';
import {installRecipe} from './sculta-recipe-ui.js';
import './sculta-pro.css';

const icons={
 library:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 free:'M3 21l5-1L21 7l-4-4L4 16z M14 6l4 4 M5 3v6M2 6h6',
 edit:'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h9m4 0h5M12 4h4v4h-4zM6 10h4v4H6zM12 16h4v4h-4z',
 play:'M5 4l15 8-15 8z',
 back:'M4 10V4h6M20 14v6h-6M20 10a8 8 0 0 0-15-4M4 14a8 8 0 0 0 15 4',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14'
};
const svg=s=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[s]+'"/></svg>';
const button=(id,s,t)=>'<button type="button" id="sculta'+id+'">'+svg(s)+t+'</button>';
const camera=(id,s,t)=>'<button type="button" id="sculta'+id+'" aria-label="'+t+'" title="'+t+'">'+svg(s)+'</button>';
export const proControls=[
 '<div id="scultaPaths" role="group" aria-label="建模工作区">',
 button('Home','edit','编辑模型'),button('Browse','library','器件库'),button('RecipeOpen','free','自由建模'),'</div>',
 '<div id="scultaLibrary" hidden><div class="cad-row"><strong>选择器件</strong><small id="scultaLibraryCount" role="status"></small></div>',
 '<div class="pro-query"><input id="scultaLibrarySearch" type="search" autocomplete="off" aria-label="搜索器件库" placeholder="搜索名称、封装或分类"><button id="scultaLibraryClear">清空</button></div>',
 '<small>全部为教学示意，尺寸可改，不代替厂商图纸。</small><div id="scultaCards"></div></div>',
 '<div id="scultaRecipe" hidden></div>'
].join('');
export const proStage=[
 '<div id="scultaStageActions"><div id="scultaOrbit" role="group" aria-label="预览视角">',
 camera('Out','minus','拉远视角'),camera('In','plus','拉近视角'),camera('ResetView','back','还原视角'),'</div>',
 '<small id="scultaOrbitHint">拖动旋转 · 仅预览</small>',button('Tour','play','查看讲解'),'</div>',
 '<div id="scultaPrecision" hidden></div>',
 '<div id="scultaSelected" hidden><strong id="scultaSelectedName"></strong>',
 '<div class="cad-row"><button id="scultaLoadSelected">读取尺寸</button><button id="scultaUpdate">更新所选片段</button></div>',
 '<small>保留原片段时长与镜头。更新前还会核对目标和变化。</small></div>'
].join('');
export function installProWorkspace(ctx){
 const {by,click,pressed,dialog}=ctx;
 const body=by('Body'),editor=body.querySelector('.cad-editor'),stage=body.querySelector('.cad-stage');
 const compact=matchMedia('(max-width:810px)');
 const paths=by('Paths');
 function top(){body.scrollTop=editor.scrollTop=stage.scrollTop=0}
 function place(){
  if(compact.matches)body.before(paths);
  else by('Library').before(paths);
 }
 compact.addEventListener('change',place);place();
 let pane='Home',pro=false;
 const home=()=>choose('Home');
 function choose(id){
  pane=id;
  for(const key of ['Home','Browse','RecipeOpen'])pressed(by(key),key===id);
  sync(false);top();
  if(id==='Browse')nativeCatalog.discover();
  // Show the actual cards or construction controls immediately; on small
  // screens a dedicated tool row remains available above the scrolling pane.
  if(compact.matches&&id!=='Home')body.scrollTop=editor.getBoundingClientRect().top-body.getBoundingClientRect().top;
 }
 function sync(reviewing){
  by('Paths').hidden=reviewing;
  by('Library').hidden=reviewing||pane!=='Browse';
  by('Recipe').hidden=reviewing||pane!=='RecipeOpen';
  by('Picks').hidden=by('Tabs').hidden=by('Fields').hidden=reviewing||pane!=='Home';
 }
 const recipe=installRecipe(ctx);
 const nativeCatalog=installCatalog({...ctx,home});
 for(const id of ['Home','Browse','RecipeOpen'])click(id,()=>choose(id));
 const mode=()=>{
  dialog.classList.toggle('cad-expert',pro);pressed(by('Pro'),pro);
  by('Pro').textContent=pro?'切到新手':'切到专业';
  by('Pro').title=pro?'切换到新手模式':'切换到专业模式';
  by('Precision').hidden=!pro;
  by('RecipeRaw').hidden=!pro;
 };
 click('Pro',()=>{pro=!pro;mode()});
 mode();home();
 return {sync,choose,home,top,refresh(state,asset){
  const {model,revision}=state;
  by('Precision').textContent=[model.template,model.engine,model.parts.length+' 个部件','mm → GLB m','修订 '+revision.slice(0,8),asset?'SHA-256 '+asset.files.glb.sha256.slice(0,12):'待建模'].join(' · ');
  recipe.refresh(state);
 }};
}
