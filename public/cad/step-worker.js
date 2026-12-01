// Classic Worker: keep the replaceable upstream OCCT distribution separate.
self.onmessage=async({data})=>{
 try{
  importScripts('../vendor/occt/occt-import-js.js');
  const occt=await self.occtimportjs({locateFile:path=>'../vendor/occt/'+path});
  const bytes=new Uint8Array(data);
  let result=occt.ReadStepFile(bytes,{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.005,angularDeflection:.6});
  const tooLarge=r=>r?.meshes?.reduce((n,m)=>n+(m.attributes?.position?.array?.length??0)/3,0)>6000||r?.meshes?.reduce((n,m)=>n+(m.index?.array?.length??0)/3,0)>6000;
  if(result?.success&&tooLarge(result))result=occt.ReadStepFile(bytes,{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.02,angularDeflection:1});
  if(!result?.success||tooLarge(result)||result.meshes.length>50)throw Error('STEP 无法解析或网格过大，请先简化');
  let nodeCount=0;function copyRoot(n,depth=0){if(!n||depth>15||++nodeCount>150||!Array.isArray(n.meshes)||!Array.isArray(n.children)||n.meshes.length>50||n.children.length>150)throw Error('源装配树超出限额');return {name:String(n.name??'').slice(0,100),meshes:n.meshes.slice(),children:n.children.map(c=>copyRoot(c,depth+1))}}let root;try{if(result.root)root=copyRoot(result.root)}catch{/* retain usable meshes without inventing a hierarchy */}
  self.postMessage({result:{success:true,...(root?{root}:{}),meshes:result.meshes.map(m=>({name:m.name,color:m.color,attributes:m.attributes,index:m.index}))}});
 }catch(e){self.postMessage({error:String(e?.message??e)})}
};
