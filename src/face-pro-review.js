// Companion assets only exist in an explicitly packaged owner preview. The
// authenticated actor and its global loader are never replaced by a comparison.
const kinds={
  split:{path:/^(?:\/sample\/([a-f0-9]{64})\/comparison\.glb|\/private\/([a-f0-9]{64})\.glb)$/,limit:20<<20,type:'model/gltf-binary',magic:0x676c5446},
  reference:{path:/^\/sample\/([a-f0-9]{64})\/reference\.png$/,limit:4<<20,type:'image/png',magic:0x89504e47}
};
function asset(kind,path){
  if(typeof path!=='string')return null;
  const spec=kinds[kind],match=spec.path.exec(path);
  if(!match||match[0]!==path)return null;
  return {path,type:spec.type,digest:match[1]??match[2],magic:spec.magic,limit:spec.limit};
}
async function verifiedFile(spec,signal){
  // Do not resolve against document.baseURI or follow a redirect.
  const url=new URL(spec.path,location.origin);
  const response=await fetch(url,{signal,mode:'same-origin',credentials:'same-origin',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok||Number(response.headers.get('content-length'))>spec.limit)throw Error('对照素材暂不可用');
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength<20||bytes.byteLength>spec.limit||new DataView(bytes).getUint32(0)!==spec.magic)
    throw Error('对照素材格式不符');
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if([...hash].map(n=>n.toString(16).padStart(2,'0')).join('')!==spec.digest)
    throw Error('对照素材校验未通过');
  return new Blob([bytes],{type:spec.type});
}

export function loadVerifiedPortraitReference(path,signal){
 const spec=asset('split',path);
 if(!spec)throw Error('无效的对照模型地址');
 return verifiedFile(spec,signal);
}

export function loadVerifiedDesignReference(path,signal){
 const spec=asset('reference',path);
 if(!spec)throw Error('无效的设计图地址');
 return verifiedFile(spec,signal);
}

export function connectFaceReview(ui,renderer,assets){
  const paths={split:asset('split',assets?.comparisonUrl),reference:asset('reference',assets?.referenceUrl)};
  const version=['V10','V11.2'].includes(assets?.comparisonVersion)?assets.comparisonVersion:'V9';
  const active=new Map();
  const baseline=ui.el.querySelector('#faceProBaseline');
  const image=ui.el.querySelector('#faceProReference');
  let objectUrl=null,disposed=false;
  ui.setReviewAvailability({split:!!paths.split,reference:!!paths.reference,...(version!=='V9'?{version}:{})});
  function off(kind){
    const job=active.get(kind);
    if(!job)return;
    active.delete(kind);job.abort();
    if(kind==='split'){
      renderer.setSideBySide({enabled:false});
      baseline.dataset.rendered='false';
      // Drop private pixels when the auxiliary viewer closes.
      baseline.width=baseline.height=1;
    }else{
      image.removeAttribute('src');
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      objectUrl=null;
    }
    ui.setReview(kind,'off');
  }
  async function toggle(kind){
    if(disposed||!paths[kind])return;
    if(active.has(kind)){off(kind);return}
    const job=new AbortController();
    active.set(kind,job);ui.setReview(kind,'loading');
    try{
      const file=await verifiedFile(paths[kind],job.signal);
      if(job.signal.aborted)return;
      if(kind==='split'){
        const ready=await renderer.setSideBySide({canvas:baseline,enabled:true,modelFile:file,version});
        if(!ready){offIfCurrent();return}
      }else{
        objectUrl=URL.createObjectURL(file);
        image.src=objectUrl;
        await image.decode();
      }
      if(!job.signal.aborted)ui.setReview(kind,'on');
    }catch(error){
      if(job.signal.aborted)return;
      offIfCurrent();
      ui.status('无法打开'+(kind==='split'?version+' 对比':'设计参考图')+'：'+(error?.message||'请重试'));
    }
    function offIfCurrent(){if(active.get(kind)===job)off(kind)}
  }
  function dispose(){disposed=true;off('split');off('reference')}
  return {toggle,dispose};
}
