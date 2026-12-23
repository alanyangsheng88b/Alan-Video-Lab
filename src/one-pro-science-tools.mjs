// Electronics owns its native professional controls, but never a new view,
// form state, timeline or rendering command. The shared shell supplies its
// existing action/error/dismiss/focus helpers and one mounted tools region.
export function mountOneScienceTools({add,pop,showLeft,focusInDrawer,by,tools,getScience}){
 const explode=add('electronics-esp32-explode','爆炸预览 ESP32',()=>{
  const native=getScience();
  if(!native?.previewEsp32Explosion)throw Error('原科学 CAD 正在加载，请稍后重试。');
  return native.previewEsp32Explosion();
 });
 explode.setAttribute('aria-haspopup','dialog');
 explode.setAttribute('aria-controls','scultaDialog');
 explode.title='用原科学 CAD 的三维视口拆解 ESP32-S3-DevKitC-1 v1.1；不会加入时间轴。';
 add('electronics-cad','科学 CAD',()=>pop('scultaLaunch'));
 add('electronics-shelf','电子科普示例',()=>{showLeft(null);focusInDrawer(by('search'))});

 // Move the single existing native form, without remounting a handler,
 // replacing inputs or transferring state to a second model. Restore its
 // exact prior position before another module takes ownership of the host.
 const restore=[];
 for(const [id,anchorText] of [['scienceModelControls','science-model-controls-return'],
  ['scultaExampleShelf','sculta-example-shelf-return'],['electronicsShelf','electronics-shelf-return']]){
  const panel=by(id);if(!panel?.parentNode)continue;
  const anchor=panel.ownerDocument.createComment(anchorText);
  panel.before(anchor);tools.append(panel);restore.push(()=>anchor.replaceWith(panel));
 }
 return ()=>{for(const back of restore.reverse())back()};
}
