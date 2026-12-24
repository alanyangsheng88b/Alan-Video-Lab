import {chromium} from 'playwright';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:'/workspace/shared/amc-chromium-158/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const p=await b.newPage({acceptDownloads:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:4896/mux.html');await p.waitForFunction(()=>typeof window.runMux==='function');
 const r={};const buffers={};for(const mode of ['whole','chunks']){
 const [d,rec]=await Promise.all([p.waitForEvent('download'),p.evaluate(mode=>window.runMux(mode),mode)]);const path=mode+'.webm';await d.saveAs(path);
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,sample_rate,channels','-of','json',path],{encoding:'utf8'}));const pcm=execFileSync('ffmpeg',['-v','error','-i',path,'-f','s16le','-ac','2','-ar','48000','pipe:1'],{maxBuffer:16*1024*1024});buffers[mode]=pcm;r[mode]={...rec,duration:meta.format.duration,stream:meta.streams[0],decodedFrames:pcm.length/4,pcmSHA:createHash('sha256').update(pcm).digest('hex')};
 }
 r.decodedEqual=buffers.whole.equals(buffers.chunks);r.pageErrors=errors;console.log(JSON.stringify(r));await writeFile('mux-receipt.json',JSON.stringify(r,null,2));assert.equal(r.whole.decodedFrames,r.chunks.decodedFrames);assert.equal(r.chunks.blocks,30);assert.equal(r.pageErrors.length,0);assert(r.decodedEqual);
}finally{await b.close()}
