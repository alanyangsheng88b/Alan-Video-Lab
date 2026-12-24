import {chromium} from 'playwright';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:'/workspace/shared/amc-chromium-158/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const result={};const hash=b=>createHash('sha256').update(b).digest('hex');
try{const p=await b.newPage({acceptDownloads:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:4901/');await p.waitForFunction(()=>typeof window.test==='function');
for(const mode of ['buffer','bounded']){
 const [download,r]=await Promise.all([p.waitForEvent('download',{timeout:40000}),p.evaluate(m=>window.test(m),mode)]);const path=mode+'.webm';await download.saveAs(path);assert.equal(r.frames,63);assert.deepEqual(await p.evaluate(()=>window.cleanup()),[]);
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','format=duration:stream=codec_type,codec_name,nb_read_frames,width,height','-of','json',path],{encoding:'utf8'}));assert.equal(Number(meta.streams[0].nb_read_frames),63);
 const f=execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:v','-f','framemd5','-']);const a=execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:a','-f','s16le','-ac','2','-ar','48000','pipe:1']);assert(a.some(v=>v!==0));
 result[mode]={...r,meta,videoSHA:hash(f),audioSHA:hash(a),decodedSampleFrames:a.length/4};
}
for(const mode of ['unsupported','cancel'])result[mode]=await p.evaluate(m=>window.test(m),mode);
assert.match(result.unsupported.error,/视频原声/);assert.equal(result.unsupported.drawn,0);assert.match(result.cancel.error,/取消/);assert.deepEqual(result.cancel.staged,[]);
result.equivalence={video:result.buffer.videoSHA===result.bounded.videoSHA,audio:result.buffer.audioSHA===result.bounded.audioSHA};result.pageErrors=errors;console.log(JSON.stringify(result));await writeFile('receipt.json',JSON.stringify(result,null,2));assert(Object.values(result.equivalence).every(Boolean));assert.deepEqual(errors,[]);
}finally{await b.close()}
