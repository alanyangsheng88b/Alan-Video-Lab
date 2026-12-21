// Mount the existing native MG panel; its text/fade drafts and callbacks
// remain owned by the original single instance, not by the shared drawer.
export function mountOneMotionTools({add,showMotion,tools,motionTools,inspect}){
 add('motion-shelf','原生动效素材',showMotion);
 if(motionTools){tools.append(motionTools.panel);motionTools.refresh()}
 add('motion-edit','编辑当前动效',()=>{
  if(!inspect({hasMotion:true}))throw Error('请先加入一个可编辑动效。');
 });
 return {refresh(){if(motionTools?.panel.isConnected)motionTools.refresh()}};
}
