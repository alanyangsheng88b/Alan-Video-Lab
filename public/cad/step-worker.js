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
  self.postMessage({result:{success:true,meshes:result.meshes.map(m=>({name:m.name,color:m.color,attributes:m.attributes,index:m.index}))}});
 }catch(e){self.postMessage({error:String(e?.message??e)})}
};
