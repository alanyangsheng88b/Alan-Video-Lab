// Local explicit save: no overwrite/write until a finalized output exists.
// Writable file streams commit on close; a rejected or cancelled pipe is not completion.
export function canStreamSave(scope=globalThis){
 return scope.isSecureContext===true&&typeof scope.showSaveFilePicker==='function'&&typeof scope.navigator?.storage?.getDirectory==='function';
}
export async function saveFinalizedFile(file,handle,signal){
 if(!file||!Number.isSafeInteger(file.size)||file.size<=0||typeof file.stream!=='function'||typeof handle?.createWritable!=='function')throw Error('没有可保存的完整文件');
 if(signal?.aborted)throw Error('已取消导出');
 const writer=await handle.createWritable({keepExistingData:false});
 try{
  if(signal?.aborted)throw Error('已取消导出');
  await file.stream().pipeTo(writer,{signal});
 }catch(e){try{await writer.abort()}catch{}throw e}
 // A fulfilled pipe means close committed. A simultaneous later abort does not
 // undo a committed file; do not report false cancellation after this point.
 return {bytes:file.size,saved:true};
}
