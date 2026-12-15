import {selectedParts, verifyTimestamp} from './pose.mjs';
export {VISION_ASSETS,VISION_SOURCE} from './pose.mjs';
const cancelled=()=>new DOMException('已取消捕捉。','AbortError');

/** Local, single-in-flight video inference. Source PTS are seconds. close() cancels
 * immediately, releasing all task heaps and graphics contexts via Worker termination.
 * Use a new engine after seeking backwards, changing shots or selecting a new subject.
 * subject is an optional normalized crop; keep fixed across the entire take. */
export async function createVision({parts,signal,onProgress,threshold=.45,subject,segmentation=false}={}){
  signal?.throwIfAborted();
  parts=selectedParts(parts);
  if(segmentation&&(subject||!parts.includes('body')))
    throw Error('人物分割需要完整画面和身体检测。');
  if(!Number.isFinite(threshold)||threshold<.1||threshold>.95)throw Error('检测阈值须在 0.1 到 0.95 之间。');
  if(subject&&(![subject.x,subject.y,subject.width,subject.height].every(Number.isFinite)
    ||subject.x<0||subject.y<0||subject.width<.05||subject.height<.05||subject.x+subject.width>1||subject.y+subject.height>1))
    throw Error('人物选框超出画面。');
  if(typeof Worker==='undefined'||typeof createImageBitmap!=='function'||!globalThis.isSecureContext)
    throw Error('请在 HTTPS 或本机安全环境中使用支持后台图像处理的浏览器。');
  const worker=new Worker('/vision/vision-worker.mjs',{type:'module',name:'Alan Local Capture'});
  let pending=null,ended=false,busy=false,previous=-1;
  const onAbort=()=>shutdown(cancelled());
  function shutdown(reason){
    if(ended)return;
    ended=true;
    signal?.removeEventListener('abort',onAbort);
    worker.terminate();
    pending?.reject(reason);
    pending=null;
  }
  signal?.addEventListener('abort',onAbort,{once:true});
  worker.onerror=e=>{e.preventDefault();shutdown(Error('本地检测引擎载入失败。'+(e.message??'')))};
  worker.onmessageerror=()=>shutdown(Error('无法读取关键点数据。'));
  worker.onmessage=({data})=>{
    if(ended)return;
    if(data.type==='progress'){onProgress?.(data.value);return}
    if(data.type==='error'){shutdown(Error(data.message));return}
    pending?.resolve(data.value);
    pending=null;
  };
  async function request(body,transfer=[]){
    if(ended)throw cancelled();
    if(pending)throw Error('请等待当前检测帧完成。');
    let timer;
    try{
      return await new Promise((resolve,reject)=>{
        pending={resolve,reject};
        timer=setTimeout(()=>shutdown(Error('本地检测超时，请重新分析。')),body.type==='init'?180000:45000);
        worker.postMessage(body,transfer);
      });
    }catch(error){shutdown(error);throw error}
    finally{clearTimeout(timer)}
  }
  const info=await request({type:'init',parts,threshold,segmentation});
  async function detect(source,t,{faceOnly=false}={}){
    if(ended)throw cancelled();
    if(busy)throw Error('当前帧仍在处理中。');
    verifyTimestamp(t,previous);
    busy=true;
    let image;
    try{
      const w=source.videoWidth||source.displayWidth||source.naturalWidth||source.width;
      const h=source.videoHeight||source.displayHeight||source.naturalHeight||source.height;
      const crop=subject?[Math.round(subject.x*w),Math.round(subject.y*h),Math.round(subject.width*w),Math.round(subject.height*h)]:[];
      image=await createImageBitmap(source,...crop);
      const frame=await request({type:'detect',image,t,faceOnly},[image]);
      // Restore landmark positions in original, uncropped video space for overlays.
      if(subject){
        for(const group of [frame.pose,...frame.hands,frame.face])if(group)for(const p of group.landmarks){
          p.x=(crop[0]+p.x*crop[2])/w;p.y=(crop[1]+p.y*crop[3])/h;p.z*=crop[2]/w;
        }
        frame.width=w;frame.height=h;
      }
      previous=t;
      return frame;
    }finally{image?.close();busy=false}
  }
  return {info,detect,close:onAbort};
}
