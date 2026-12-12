function db(){return new Promise((resolve,reject)=>{const q=indexedDB.open('alan-video-lab',1);q.onupgradeneeded=()=>q.result.createObjectStore('projects');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export async function saveProject(value){
 const d=await db();
 try{
  await new Promise((resolve,reject)=>{
   const t=d.transaction('projects','readwrite');
   // A successful put can still be rolled back. Wait for the transaction.
   t.oncomplete=()=>resolve();
   t.onabort=t.onerror=e=>reject(e.target.error??t.error??Error('本机存储写入已中止'));
   t.objectStore('projects').put(value,'current');
  });
 }finally{d.close()}
}
export async function loadProject(){const d=await db();return new Promise((res,rej)=>{const q=d.transaction('projects').objectStore('projects').get('current');q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>{d.close();rej(q.error)}})}

// Separate database so existing project schema and autosave remain untouched.
function cadDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('alan-video-lab-cad',1);q.onupgradeneeded=()=>q.result.createObjectStore('catalog',{keyPath:'id'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export async function listCAD(){const d=await cadDB();return new Promise((res,rej)=>{const q=d.transaction('catalog').objectStore('catalog').getAll();q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>{d.close();rej(q.error)}})}
export async function putCAD(value){const d=await cadDB();return new Promise((res,rej)=>{const t=d.transaction('catalog','readwrite');t.objectStore('catalog').put(value);t.oncomplete=()=>{d.close();res()};t.onerror=()=>{d.close();rej(t.error)};t.onabort=()=>{d.close();rej(t.error)}})}
export async function deleteCAD(id){const d=await cadDB();return new Promise((res,rej)=>{const t=d.transaction('catalog','readwrite');t.objectStore('catalog').delete(id);t.oncomplete=()=>{d.close();res()};t.onerror=()=>{d.close();rej(t.error)}})}

// Dedicated local material database; bounded writes are atomic across tabs.
function materialDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('alan-video-lab-materials',1);q.onupgradeneeded=()=>q.result.createObjectStore('materials',{keyPath:'id'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export async function listMaterials(){const d=await materialDB();return new Promise((res,rej)=>{const q=d.transaction('materials').objectStore('materials').getAll();q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>{d.close();rej(q.error)}})}
export async function putMaterial(value){const d=await materialDB();return new Promise((res,rej)=>{const t=d.transaction('materials','readwrite'),store=t.objectStore('materials'),q=store.getAll();let reason;q.onsuccess=()=>{const all=q.result.filter(v=>v.id!==value.id);const bytes=v=>Object.values(v.material.maps??{}).reduce((n,m)=>n+m.width*m.height*4,0);if(all.length>=20||all.reduce((n,v)=>n+bytes(v),bytes(value))>16*1024*1024){reason=Error('材质库最多20项 / 16 MiB 原始贴图');t.abort()}else store.put(value)};t.oncomplete=()=>{d.close();res()};t.onabort=t.onerror=()=>{d.close();rej(reason??t.error??Error('材质保存失败'))}})}
export async function deleteMaterial(id){const d=await materialDB();return new Promise((res,rej)=>{const t=d.transaction('materials','readwrite');t.objectStore('materials').delete(id);t.oncomplete=()=>{d.close();res()};t.onabort=t.onerror=()=>{d.close();rej(t.error??Error('删除失败'))}})}
