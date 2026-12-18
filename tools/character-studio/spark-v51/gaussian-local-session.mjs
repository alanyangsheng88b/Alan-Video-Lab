// A single user-saved original asset in this browser and this origin. No asset writes
// by default, network requests, or deletion of unrelated IndexedDB stores.
const DB_NAME='alan-gaussian-v53-local', STORE='workspace', ASSET='saved-original';
export const GAUSSIAN_LOCAL_MAX_BYTES=256*1024*1024;
const QUALITY=new Set(['fast','balanced','original']);
const AXIS=new Set(['y+','z+','y-','z-']);
const normalizeQuality=q=>QUALITY.has(q)?q:'balanced';
const validOpacity=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;

// Pose uses normalized world coordinates relative to the fitted asset center.
// Read three dense finite components explicitly; Array.every skips holes.
function poseVector(value){
 if(!Array.isArray(value)||value.length!==3)return null;
 const xyz=[value[0],value[1],value[2]];
 return xyz.every(v=>Number.isFinite(v)&&Math.abs(v)<=64)?xyz:null;
}
function normalizePose(pose){
 if(!pose||typeof pose!=='object')return null;
 const position=poseVector(pose.position),target=poseVector(pose.target);
 if(!position||!target)return null;
 const distance=Math.hypot(position[0]-target[0],position[1]-target[1],position[2]-target[2]);
 if(distance<.024||distance>16.05)return null;
 return {position,target};
}
const readableError=(err,fallback)=>{
 if(err?.name==='QuotaExceededError')return new Error('浏览器空间不足；之前保存的资产未替换。');
 if(err?.name==='SecurityError'||err?.name==='NotAllowedError')return new Error('浏览器禁止保存本机资产。请保留原文件。');
 if(err instanceof Error && /^无法|^不支持/.test(err.message))return err;
 return new Error(fallback,{cause:err});
};

function openWorkspace(){
 if(!globalThis.indexedDB)return Promise.reject(new Error('无法使用浏览器本机存储。'));
 return new Promise((resolve,reject)=>{
  let interrupted=false;
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
  request.onblocked=()=>{
   interrupted=true;reject(new Error('无法打开本机存储，请先关闭其他工作室标签页。'));
  };
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result;
   if(interrupted){db.close();return}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
 });
}
async function transact(mode,makeRequest){
 const db=await openWorkspace();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode);
   let value,reason;
   tx.oncomplete=()=>resolve(value);
   tx.onabort=()=>reject(reason||tx.error||new Error('无法完成本机资产操作。'));
   tx.onerror=()=>{reason=reason||tx.error};
   let request;
   try{request=makeRequest(tx.objectStore(STORE))}
   catch(error){reason=error;tx.abort();return}
   request.onsuccess=()=>{value=request.result};
   request.onerror=()=>{reason=request.error};
  });
 }finally{db.close()}
}

function validFile(name,size){
 return typeof name==='string'&&name.length>=5&&name.length<=255&&/\.(?:ply(?:\.gz)?|spz)$/i.test(name)&&
   !/[\u0000-\u001f\u007f/\\]/.test(name)&&Number.isSafeInteger(size)&&size>0&&size<=GAUSSIAN_LOCAL_MAX_BYTES;
}
export async function saveGaussianLocalSession(file,{quality,axis='y+',pose,opacity=1}={}){
 if(!(file instanceof Blob)||!validFile(file.name,file.size))throw new Error('不支持保存此资产。请选择有效的 PLY 或 PLY.GZ 文件。');
 if(!AXIS.has(axis))throw new Error('不支持此高斯朝向；之前保存的资产未替换。');
 if(!validOpacity(opacity))throw new Error('无法保存无效透明度；之前保存的资产未替换。');
 const camera=normalizePose(pose);
 if(pose!=null&&!camera)throw new Error('无法保存无效取景；之前保存的资产未替换。');
 const summary={name:file.name,size:file.size,quality:normalizeQuality(quality),axis,pose:camera,opacity,savedAt:Date.now()};
 try{
  // Blob slices are not copied into an ArrayBuffer. IndexedDB's one put leaves
  // the previous asset untouched if quota or I/O aborts this transaction.
  await transact('readwrite',store=>store.put({...summary,blob:file.slice(),lastModified:file.lastModified||0},ASSET));
 }catch(err){throw readableError(err,'无法保存本机资产；之前保存的资产未替换。')}
 return summary;
}
export async function loadGaussianLocalSession(){
 let record;
 try{record=await transact('readonly',store=>store.get(ASSET))}
 catch(err){throw readableError(err,'无法读取浏览器的本机资产。')}
 if(record===undefined)return null;
 if(!(record?.blob instanceof Blob)||!validFile(record.name,record.size)||record.blob.size!==record.size||
   !Number.isSafeInteger(record.savedAt))throw new Error('无法读取本机资产：保存记录无效。');
 const {name,size,savedAt}=record;
 const validAxis=AXIS.has(record.axis);
 const lastModified=Number.isSafeInteger(record.lastModified)&&record.lastModified>=0?record.lastModified:0;
 return {file:new File([record.blob],name,{lastModified}),name,size,
  quality:normalizeQuality(record.quality),axis:validAxis?record.axis:'y+',
  pose:validAxis?normalizePose(record.pose):null,opacity:validOpacity(record.opacity)?record.opacity:1,savedAt};
}
export async function clearGaussianLocalSession(){
 try{await transact('readwrite',store=>store.delete(ASSET))}
 catch(err){throw readableError(err,'无法删除本机保存的资产。')}
}
