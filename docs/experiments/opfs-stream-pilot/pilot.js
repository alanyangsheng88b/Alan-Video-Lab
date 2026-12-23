import {exportVideo} from '../../../src/export.js';
import {createOpfsExportDestination} from '../../../src/opfs-export-target.mjs';
const canvas=document.getElementById('stage'),ctx=canvas.getContext('2d');
const draw=t=>{ctx.fillStyle='#183955';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#ffae63';ctx.fillRect(120,100,1040,12);ctx.fillStyle='#fff';ctx.font='bold 56px sans-serif';ctx.textAlign='center';if(t<4)ctx.fillText('FIRST CAPTION',640,660);else if(t>=6)ctx.fillText('LAST CAPTION',640,660);};
async function inventory(){const root=await navigator.storage.getDirectory();let dir;try{dir=await root.getDirectoryHandle('alan-opfs-export-pilot')}catch(e){if(e.name==='NotFoundError')return [];throw e};const files=[];for await(const key of dir.keys())files.push(key);return files.sort()}
window.inventory=inventory;
window.runPilot=async(mode,abort=false)=>{
 const controller=new AbortController(),start=performance.now();let count=0;
 const options={format:'webm',canvas,draw,duration:10,fps:30,clips:[],assets:new Map(),signal:controller.signal,progress:p=>{count++;if(abort&&p>=.05)controller.abort()}};
 if(mode==='opfs')options.destinationFactory=createOpfsExportDestination;
 if(mode==='denied')options.destinationFactory=async()=>{throw Error('pilot destination denied')};
 try{
  const result=await exportVideo(options);
  const href=URL.createObjectURL(result.blob);const a=document.createElement('a');a.href=href;a.download=mode+'-10s.webm';document.body.append(a);a.click();a.remove();
  window.cleanup=async()=>{URL.revokeObjectURL(href);await result.disposeOutput?.();window.cleanup=null;return inventory()};
  return {mode,bytes:result.blob.size,profile:result.profile,outputStats:result.outputStats??null,actualFile:result.blob instanceof File,elapsedMs:Math.round(performance.now()-start),encodedFrames:count,staged:await inventory()};
 }catch(error){return {mode,error:error.message,encodedFrames:count,staged:await inventory()}}
};
window.capabilities=()=>({opfs:typeof navigator.storage?.getDirectory==='function',picker:typeof window.showSaveFilePicker==='function',videoEncoder:typeof window.VideoEncoder==='function',testOrigin:location.origin});
const out=document.getElementById('receipt');
const controls=['buffer','opfs','abort','denied'].map(id=>document.getElementById(id));
const release=document.getElementById('release');
function busy(value){controls.forEach(x=>x.disabled=value)}
function print(value){out.textContent=JSON.stringify(value,null,2)}
print({status:'ready',capabilities:window.capabilities()});
for(const button of controls)button.addEventListener('click',async()=>{
 busy(true);out.textContent='Encoding '+button.id+'…';
 const result=await window.runPilot(button.id==='abort'?'opfs':button.id,button.id==='abort');
 print(result);release.disabled=!window.cleanup;busy(!!window.cleanup);
});
release.addEventListener('click',async()=>{try{print({cleared:await window.cleanup()});release.disabled=true;busy(false)}catch(e){print({cleanupError:e.message})}});
