function db(){return new Promise((resolve,reject)=>{const q=indexedDB.open('alan-video-lab',1);q.onupgradeneeded=()=>q.result.createObjectStore('projects');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
function writeProject(d,value,key,guard){
 return new Promise((resolve,reject)=>{
  const t=d.transaction('projects','readwrite');
  // A successful put can still be rolled back. Wait for the transaction.
  let failure;
  t.oncomplete=()=>resolve();
  t.onerror=e=>{failure=e.target.error??t.error};
  t.onabort=()=>reject(failure??t.error??Error('本机存储写入已中止'));
  const store=t.objectStore('projects');
  const put=()=>{try{store.put(value,key)}catch(error){failure=error;t.abort()}};
  if(!guard){put();return}
  // Compare and write inside the same transaction. No separate read/write
  // window in which a save from another page could be overwritten.
  const q=store.get(key);
  q.onsuccess=()=>{
   const prior=q.result, revision=prior==null?null:prior.__alanLocalSaveRevision;
   const matching=Array.isArray(prior?.clips)?prior.clips.find(c=>c.id===guard.clipId):null;
   const incompatible=prior!=null&&!Array.isArray(prior.clips);
   if(incompatible||revision!==guard.revision||(prior?.clips.length&&!matching)){
    failure=Error('另一个页面已保存更新，请重新打开工程');t.abort();return;
   }
   put();
  };
 });
}

// Some WebKit stores cannot prepare Blob/File data. Only that error gets
// one atomic retry, never a quota failure, user abort or generic write error.
const fileTag='alan-project-file-v1',byteLimit=32*1024*1024;
async function binaryAssets(assets){
 if(assets.reduce((n,a)=>n+a.file.size,0)>byteLimit)
  throw Error('此浏览器无法直接保存文件，兼容保存的素材合计不能超过 32 MiB');
 let timer;
 try{
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('素材读取超时，请重试')),10000)});
  const files=assets.map(async a=>{
   const {file}=a,bytes=await file.arrayBuffer();
   if(bytes.byteLength!==file.size)throw Error('素材读取不完整');
   return {...a,file:{format:fileTag,bytes,size:file.size,name:file.name,type:file.type,lastModified:file.lastModified}};
  });
  return await Promise.race([Promise.all(files),timeout]);
 }finally{clearTimeout(timer)}
}
export async function saveProject(value,key='current',guard){
 const d=await db();
 try{
  try{await writeProject(d,value,key,guard)}
  catch(error){
   const assets=value?.assets;
   if(!/preparing Blob\/File data to be stored in object store/i.test(error?.message)||
      !Array.isArray(assets)||!assets.length||!assets.every(a=>a.file instanceof File))throw error;
   await writeProject(d,{...value,assets:await binaryAssets(assets)},key,guard);
  }
 }finally{d.close()}
}
export async function loadProject(key='current'){
 const d=await db();
 try{
  const value=await new Promise((resolve,reject)=>{
   const q=d.transaction('projects').objectStore('projects').get(key);
   q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
  });
  let total=0;
  for(const asset of value?.assets??[]){
   const file=asset.file;
   if(file?.format!==fileTag)continue;
   if(!(file.bytes instanceof ArrayBuffer)||file.bytes.byteLength!==file.size||
      (total+=file.size)>byteLimit||typeof file.name!=='string'||typeof file.type!=='string'||
      !Number.isFinite(file.lastModified))throw Error('本机素材存档无效，无法还原文件');
   asset.file=new File([file.bytes],file.name,{type:file.type,lastModified:file.lastModified});
  }
  return value;
 }finally{d.close()}
}
// Separate database so existing project schema and autosave remain untouched.
function cadDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('alan-video-lab-cad',1);q.onupgradeneeded=()=>q.result.createObjectStore('catalog',{keyPath:'id'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export async function listCAD(){const d=await cadDB();return new Promise((res,rej)=>{const q=d.transaction('catalog').objectStore('catalog').getAll();q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>{d.close();rej(q.error)}})}
export async function putCAD(value){const d=await cadDB();return new Promise((res,rej)=>{const t=d.transaction('catalog','readwrite');t.objectStore('catalog').put(value);t.oncomplete=()=>{d.close();res()};t.onerror=()=>{d.close();rej(t.error)};t.onabort=()=>{d.close();rej(t.error)}})}
// Portable import must be non-overwriting and duplicate/capacity checks atomic
// across independent tabs using the existing catalog transaction.
export async function addPortableCAD(value){
 const d=await cadDB();return new Promise((resolve,reject)=>{
  const t=d.transaction('catalog','readwrite'),store=t.objectStore('catalog'),q=store.getAll();let reason;
  q.onsuccess=()=>{
   const rows=q.result,claim=JSON.stringify(value.scene);
   if(rows.some(x=>JSON.stringify(x.scene)===claim)){reason=Error('相同便携收藏已存在，未重复写入');t.abort();return}
   if(rows.length>=20){reason=Error('本机资产库最多20项，请先删除旧项');t.abort();return}
   store.add(value);
  };
  t.oncomplete=()=>{d.close();resolve()};t.onabort=t.onerror=()=>{d.close();reject(reason??t.error??Error('便携收藏保存失败'))};
 });
}
export async function deleteCAD(id){const d=await cadDB();return new Promise((res,rej)=>{const t=d.transaction('catalog','readwrite');t.objectStore('catalog').delete(id);t.oncomplete=()=>{d.close();res()};t.onerror=()=>{d.close();rej(t.error)}})}

// Dedicated local material database; bounded writes are atomic across tabs.
function materialDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('alan-video-lab-materials',1);q.onupgradeneeded=()=>q.result.createObjectStore('materials',{keyPath:'id'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export async function listMaterials(){const d=await materialDB();return new Promise((res,rej)=>{const q=d.transaction('materials').objectStore('materials').getAll();q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>{d.close();rej(q.error)}})}
export async function putMaterial(value){const d=await materialDB();return new Promise((res,rej)=>{const t=d.transaction('materials','readwrite'),store=t.objectStore('materials'),q=store.getAll();let reason;q.onsuccess=()=>{const all=q.result.filter(v=>v.id!==value.id);const bytes=v=>Object.values(v.material.maps??{}).reduce((n,m)=>n+m.width*m.height*4,0);if(all.length>=20||all.reduce((n,v)=>n+bytes(v),bytes(value))>16*1024*1024){reason=Error('材质库最多20项 / 16 MiB 原始贴图');t.abort()}else store.put(value)};t.oncomplete=()=>{d.close();res()};t.onabort=t.onerror=()=>{d.close();rej(reason??t.error??Error('材质保存失败'))}})}
export async function deleteMaterial(id){const d=await materialDB();return new Promise((res,rej)=>{const t=d.transaction('materials','readwrite');t.objectStore('materials').delete(id);t.oncomplete=()=>{d.close();res()};t.onabort=t.onerror=()=>{d.close();rej(t.error??Error('删除失败'))}})}
