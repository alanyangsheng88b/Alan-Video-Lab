// Mount the existing native object transform controls. Scene inspection,
// material editing and import still go through the real workbench routes.
export function mountOneThreeTools({add,inspect,tools,threeTools,showLeft,focusInDrawer,by}){
 add('three-inspector','对象与材质',()=>{
  if(!inspect({kind:'scene',generated:true,useObject:true}))throw Error('请先在时间轴添加一个三维场景。');
 });
 if(threeTools){tools.append(threeTools.panel);threeTools.refresh()}
 add('three-library','导入素材',()=>{showLeft(null);focusInDrawer(by('import'))});
 return {refresh(){if(threeTools?.panel.isConnected)threeTools.refresh()}};
}
