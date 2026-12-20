// Catalog describes authorized, separately staged releases. Nothing in this
// module ships model bytes or user-supplied URLs in the public source tree.
export const electronicsCatalog=[
 {id:'electronics.esp32-s3-devkitc-1-v1.1.claude',label:'Claude 原版',title:'ESP32-S3-DevKitC-1 v1.1 · Claude',stem:'claude',background:'#121619'},
 {id:'electronics.esp32-s3-devkitc-1-v1.1.dot',label:'Dot 原版',title:'ESP32-S3-DevKitC-1 v1.1 · Dot',stem:'dot',background:'#101726'},
];
export const assemblyVersion='1.1-runtime.1';
export const electronicsManifest='/electronics/manifest.json';
const byId=new Map(electronicsCatalog.map(e=>[e.id,e]));
const hex=/^[0-9a-f]{64}$/;
export function validateElectronics(raw){
 const fields=['id','version','sha256','anchor','motion'];
 if(!raw||typeof raw!=='object'||Object.keys(raw).some(k=>!fields.includes(k))||!byId.has(raw.id)||raw.version!==assemblyVersion||!hex.test(raw.sha256)||raw.anchor!=='productAsset'||!['still','turn','disassemble','assemble','lesson'].includes(raw.motion))throw Error('电子资产版本、校验值或动画无效');
 return Object.fromEntries(fields.map(k=>[k,raw[k]]));
}
export function resolveElectronics(manifest,entry){
 if(manifest?.schema!=='electronics-asset-catalog/v1'||!Array.isArray(manifest.assets))throw Error('电子资产目录不可用');
 const matches=manifest.assets.filter(a=>a?.id===entry.id&&a.version===assemblyVersion);
 if(matches.length>1)throw Error('电子资产目录有重复的版本记录');
 const [r]=matches;
 const file='/electronics/'+entry.stem+'/model.glb',poster='/electronics/'+entry.stem+'/assembled.webp';
 if(!r||r.model?.path!==file||r.thumbnail?.path!==poster||!hex.test(r.model.sha256)||!Number.isInteger(r.model.bytes)||r.model.bytes<32||r.model.bytes>8*1024*1024)throw Error('电子资产文件未配置');
 return {...r,path:file,poster,sha256:r.model.sha256,bytes:r.model.bytes};
}
// Do not fall back by product/category when reopening a pinned project.
export function resolvePinnedElectronics(manifest,raw){
 const spec=validateElectronics(raw);
 const record=resolveElectronics(manifest,byId.get(spec.id));
 if(record.sha256!==spec.sha256)throw Error('工程锁定的电子资产版本与当前库不符');
 return record;
}
export async function fetchElectronicsManifest(){
 let r;
 try{r=await fetch(electronicsManifest,{credentials:'same-origin',redirect:'error',cache:'no-store'})}
 catch{throw Error('无法连接电子元器件资产库，请检查网络或登录状态。')}
 if(r.status===401)throw Error('请登录后重新读取电子元器件资产库。');
 if(r.status===403)throw Error('当前账号没有读取权限，请检查资产库授权。');
 if(r.status===404)throw Error('当前发布没有部署电子元器件资产库。');
 if(r.status!==200)throw Error('电子元器件资产库暂不可用（HTTP '+r.status+'）。');
 if(!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')??''))throw Error('资产库地址返回了网页而不是资产清单，请检查部署。');
 const m=await r.json().catch(()=>{throw Error('电子元器件资产清单不是有效 JSON。')});
 if(m?.schema!=='electronics-asset-catalog/v1'||!Array.isArray(m.assets))throw Error('电子元器件资产清单版本不匹配。');
 return m;
}
export function createElectronicsScene(entry,record,motion='lesson',duration=30){
 const v=(t,n,ease)=>({time:t,value:n,...(ease?{ease}:{})});
 const keys=motion==='turn'||motion==='lesson'?[v(0,[0,0,0],'smooth'),v(duration*(motion==='lesson'?.23:1),[0,motion==='lesson'?2*Math.PI-.003:2*Math.PI-.003,0])]:[];
 const part={id:'productAsset',name:entry.title,shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#ffffff',opacity:1,metalness:0,roughness:.5};
 return {version:2,title:entry.title,duration,background:entry.background,camera:{position:[3.35,3.2,4.65],target:[0,0,0],fov:35},
   objects:[part],tracks:[...(keys.length?[{object:part.id,property:'rotation',keys}]:[]),...(motion==='lesson'?[
     {object:'@camera',property:'position',keys:[v(0,[3.35,3.2,4.65],'smooth'),v(duration*8/30,[3.35,3.2,4.65],'smooth'),v(duration*11/30,[2.85,3.85,2.9],'smooth'),v(duration*17.8/30,[2.9,3.95,3.1],'smooth'),v(duration*24/30,[3.7,3,4.6],'smooth'),v(duration,[3.35,3.2,4.65])]},
   ]:[])],captions:[],signals:[],labels:[],
   review:['精细外观与原网页拆装演示；教学可视化，不代表真实电路仿真。','以资产版本和 SHA-256 锁定模型；原始源码与派生件分开保管。'],
   cinema:{studio:true,environment:.86,shadow:true,exposure:1.05},
   electronics:validateElectronics({id:entry.id,version:record.version,sha256:record.sha256,anchor:part.id,motion})};
}
export function assemblyProgress(mode,t,duration){
 const x=Math.max(0,Math.min(1,t/duration));
 if(mode==='disassemble')return x;
 if(mode==='assemble')return 1-x;
 if(mode!=='lesson')return 0;
 if(x<.2)return 0;
 if(x<.31)return (x-.2)/.11;
 if(x<.79)return 1;
 if(x<.92)return (.92-x)/.13;
 return 0;
}
