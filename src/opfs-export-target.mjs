import {StreamTarget} from 'mediabunny';

// Candidate only. Exclusive origin-private staging; never target an existing
// user file. A successful read remains live until the consumer explicitly disposes.
export async function createOpfsExportDestination({format}) {
 if(!['webm','mp4'].includes(format))throw Error('OPFS pilot format unsupported');
 if(typeof navigator.storage?.getDirectory!=='function')throw Error('OPFS unavailable; explicit Buffer export remains available');
 const root=await navigator.storage.getDirectory();
 const dir=await root.getDirectoryHandle('alan-opfs-export-pilot',{create:true});
 const name='job-'+crypto.randomUUID()+'.'+format;
 const handle=await dir.getFileHandle(name,{create:true});
 let fileWriter,closed=false,removed=false,finalized=false;
 const stats={writes:0,bytesWritten:0,maxWrite:0,maxEnd:0};
 async function dispose(){
  if(removed)return;
  if(fileWriter&&!closed){try{await fileWriter.abort()}catch{}closed=true}
  try{await dir.removeEntry(name)}catch(error){if(error.name!=='NotFoundError')throw error}
  removed=true;
 }
 try{
  if(typeof handle.createWritable!=='function')throw Error('OPFS writable file unavailable');
  fileWriter=await handle.createWritable({keepExistingData:false});
  const writable=new WritableStream({
   async write(chunk){
    if(chunk.type!=='write'||!(chunk.data instanceof Uint8Array)||!Number.isSafeInteger(chunk.position)||chunk.position<0)throw Error('Invalid positional write');
    await fileWriter.write(chunk);
    stats.writes++;
    stats.bytesWritten+=chunk.data.byteLength;
    stats.maxWrite=Math.max(stats.maxWrite,chunk.data.byteLength);
    stats.maxEnd=Math.max(stats.maxEnd,chunk.position+chunk.data.byteLength);
   },
   async close(){await fileWriter.close();closed=true},
   async abort(reason){await fileWriter.abort(reason);closed=true}
  });
  const target=new StreamTarget(writable,{chunked:false});
  target.on('finalized',()=>{finalized=true});
  return {target,stats,name,dispose,async finish(){
   if(!closed||!finalized||removed)throw Error('OPFS staging output is not finalized');
   const file=await handle.getFile();
   if(!file.size||file.size!==stats.maxEnd)throw Error('Incomplete OPFS staging output');
   return file;
  }};
 }catch(error){await dispose();throw error}
}
