import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
let texture=null,revision=0,name='',request=0;
export function environmentSource(){return {texture,revision,name}}
export async function importEnvironment(file){
 if(!(file instanceof Blob)||file.size>16*1024*1024||!file.name?.toLowerCase().endsWith('.hdr'))throw Error('请选择不超过 16 MB 的 Radiance .hdr 文件');
 const token=++request,url=URL.createObjectURL(file);let next;
 try{next=await new RGBELoader().loadAsync(url);if(next.image.width>4096||next.image.height>2048)throw Error('HDRI 最大 4096×2048');if(token!==request)throw Error('导入已被更新的请求替代');texture?.dispose();texture=next;next=null;name=file.name;revision++;return {name,width:texture.image.width,height:texture.image.height}}finally{next?.dispose();URL.revokeObjectURL(url)}
}
