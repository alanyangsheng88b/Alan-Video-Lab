// Read a reference from the already verified, bundled GLB. Never replace the
// user's active asset or register this second rig in the editor. The caller
// owns the resulting reference until it disables comparison or exits.
import {LoadingManager} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from './presenter.js';
import {preparePresenterSurface} from './presenter-finish.mjs';

function release(scene){
 const resources=new Set();
 scene.traverse(o=>{
  if(o.geometry)resources.add(o.geometry);
  if(o.skeleton)resources.add(o.skeleton);
  for(const m of [].concat(o.material??[])){
   resources.add(m);
   for(const item of Object.values(m))if(item?.isTexture)resources.add(item);
  }
 });
 for(const asset of resources){
  asset.dispose();
  if(asset.isTexture)asset.image?.close?.();
 }
}

export async function loadPortraitReference(file,version='V9'){
 if(!['V9','V10','V11.2'].includes(version))throw Error('对照版本无效');
 if(!(file instanceof Blob)||file.size<20||file.size>20*1024*1024)throw Error('请选择有效的 '+version+' 对照模型');
 const bytes=await file.arrayBuffer(),header=new DataView(bytes);
 if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
    header.getUint32(8,true)!==bytes.byteLength||header.getUint32(16,true)!==0x4e4f534a)
  throw Error(version+' 对照文件不是完整的 GLB');
 const length=header.getUint32(12,true);
 if(length>bytes.byteLength-20)throw Error(version+' 对照文件不完整');
 const source=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
 if([...(source.buffers??[]),...(source.images??[])].some(v=>Object.hasOwn(v,'uri')))
  throw Error('对照模型必须内置全部资源');
 const manager=new LoadingManager();
 manager.setURLModifier(url=>{
  if(!url.startsWith('blob:'))throw Error('对照模型不能加载外部文件');
  return url;
 });
 const gltf=await new GLTFLoader(manager).parseAsync(bytes,'');
 let actor;
 function dispose(){actor?.dispose();release(gltf.scene)}
 try{
  actor=createPresenter(preparePresenterSurface(gltf));
  const c=actor.faceCapabilities;
  if(!c.reconstructedV9||version==='V9'&&c.reconstructedV10||version==='V10'&&(!c.reconstructedV10||c.reconstructedV11)||
      version==='V11.2'&&(!c.reconstructedV11||c.reconstructedV113||source.asset?.extras?.alanSculptRevision===113||
       source.meshes?.some(m=>m.extras?.alanSculptRevision===113)))
   throw Error('未识别到对照用的 Alan '+version+' 骨骼与面部绑定');
  return {actor,dispose};
 }catch(err){dispose();throw err}
}
