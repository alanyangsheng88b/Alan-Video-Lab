// V5.1 organizes the existing live controls; it does not own a separate actor.
import './unified-v51.css';
const content={
 generate:['人物重建','上传正面照片，分析后核对识别结果，再生成。侧面和面部特写可作为参考。'],
 material:['高斯编辑','切换网格、高斯与混合。这里的高斯绑定现有网格，不是照片训练的 3DGS。'],
 rig:['骨骼绑定','显示骨骼与权重并播放动作检查；自动重绑与逐关节编辑需在原生角色编辑器中完成。'],
 face:['面部表演','选择表情并调整强度和下颌。面部特写可放大检查；动态皱纹尚未实现。'],
 model:['服装编辑','更改衣物、颜色及部件显示；这是外观编辑，不是布料物理模拟。'],
 motion:['数字演员','选择动作，播放、暂停或拖动时间轴。在原生工作室使用视频捕捉与 AI 导演。'],
 export:['资产导出','将当前角色导出为 GLB，或保留本阶段实验性的网格绑定高斯。']
};
export function mountUnifiedV51(root,{nativeGaussian=false}={}){
 root.dataset.unified='51';
 const $=s=>root.querySelector(s);
 const nav=$('.av-flow'),top=$('.av-top'),brand=top.querySelector('strong'),link=$('.av-footer a'),head=$('.av-stage-header h2');
 document.title='Alan 3D '+(nativeGaussian?'V5.3':'V5.1')+' · 数字人工作室';
 brand.querySelector('span').textContent='／ 数字人工作室';
 $('.av-badge').textContent=nativeGaussian?'V5.3 · 本机工作室':'V5.1 · 本机快速模式';
 nav.setAttribute('aria-label','六大工作室与导出');
 if(nativeGaussian){
  $('#avatar-optimize').textContent='仅优化轮廓';
  $('#avatar-fit-heading').textContent='可见轮廓匹配（不是整体还原度）';
  $('#avatar-fit-scope').textContent='分数只看正面几何轮廓，不检验衣型、褶皱、配饰、材质、人物身份或侧背面。';
  $('#avatar-purpose option[value="fidelity"]').textContent='轮廓优先（规则网格）';
  $('#avatar-purpose option[value="quality"]').textContent='细节档（规则网格）';
  $('label[for="avatar-photo"] strong').textContent='上传人物图 · 规则网格';
  $('#avatar-extras details summary').textContent='手动更换服装预设';
 }
 const makeLink=(href,text,id)=>{
  const a=document.createElement('a');a.href=href;a.textContent=text;a.id=id;return a;
 };
 for(const [id,[title]] of Object.entries(content)){
  const b=nav.querySelector('[data-workflow-step="'+id+'"]');b.lastElementChild.textContent=title;
 }
 link.href='https://alan-character-studio-v25.alanyangsheng88b.chatgpt.site/?studio=director';
 link.textContent='原生人物工作室（独立工程）';
 $('.av-footer a[href*="identity-evidence"]').href='https://alan-character-studio-v25.alanyangsheng88b.chatgpt.site/identity-evidence/';
 const flowNotes={
  rig:['打开原生骨骼编辑','rig'],face:['打开原生表情编辑','face'],
  model:['打开原生布料工作台','cloth'],motion:['打开参考视频捕捉','capture']
 };
 for(const [id,[name,route]] of Object.entries(flowNotes)){
  const node=$('#avatar-section-'+id);
  node.append(makeLink('https://alan-character-studio-v25.alanyangsheng88b.chatgpt.site/?studio='+route,name+'（独立资产）','v51-legacy-'+id));
 }
 let previous;
 $('#avatar-section-material').append(makeLink('/gaussian/','打开本地高斯 PLY（独立预览）','v51-open-ply'));
 const info=document.createElement('p');info.id='v51-lane';info.setAttribute('role','note');
 $('.av-input h2').after(info);
 const note=document.createElement('p');note.id='v51-context';note.setAttribute('role','status');nav.after(note);
 const neural=makeLink('/neural/','私有神经重建','v51-neural');
 neural.title='仅当同源、已授权的 V4.2 服务器可用时才接收上传';
 $('#v51-lane').after(neural);
 function refresh(){
  const id=root.dataset.stage??'generate',[title,copy]=content[id]??content.generate;
  if(previous==='rig'&&id!=='rig'&&$('#avatar-rig').checked){$('#avatar-rig').checked=false;$('#avatar-rig').dispatchEvent(new Event('change'));}
  previous=id;
  nav.querySelector('[data-workflow-step="model"]').lastElementChild.textContent='服装编辑';
  const last=head.lastChild;if(last?.nodeType===3)last.textContent=title+' · 三维预览';
  info.textContent='照片与分析均留在本机。生成的是可编辑网格，不是神经重建。';
  note.textContent=nativeGaussian&&id==='material'?'在原生视口打开静态 3DGS。角色面板保留原有网格绑定高斯，两者互不替代。':
   nativeGaussian&&id==='model'?'当前是规则网格的服装预设。可手动换夹克或裙装；不会自动还原百褶、领结、衣料和配饰。':copy;
 }
 const observer=new MutationObserver(refresh);observer.observe(root,{attributes:true,attributeFilter:['data-stage']});
 // A responsive legacy layout may rename the model tab; do not rebuild it.
 matchMedia('(max-width:960px), (max-height:500px)').addEventListener('change',refresh);
 refresh();
}
