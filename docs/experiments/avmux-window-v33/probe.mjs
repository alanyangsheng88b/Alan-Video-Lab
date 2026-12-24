import {chromium} from 'playwright';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {writeFile} from 'node:fs/promises';import {createReadStream} from 'node:fs';
const origin='http://127.0.0.1:4898',results=JSON.parse(await (await import('node:fs/promises')).readFile('unpaced-receipt.json','utf8'));delete results.equivalence;const sha=b=>createHash('sha256').update(b).digest('hex');
function rss(){const rows=execFileSync('ps',['-e','-o','pid=,ppid=,rss='],{encoding:'utf8'}).trim().split('\n').map(s=>s.trim().split(/\s+/).map(Number));const descendants=new Set([process.pid]);for(let i=0;i<rows.length;i++){let changed=false;for(const [pid,ppid] of rows)if(descendants.has(ppid)&&!descendants.has(pid)){descendants.add(pid);changed=true}if(!changed)break}return rows.filter(([pid])=>descendants.has(pid)).reduce((s,r)=>s+r[2],0)}
for(const mode of ['opfs','cancel']){
 const b=await chromium.launch({executablePath:'/workspace/shared/amc-chromium-158/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{const p=await b.newPage({acceptDownloads:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await p.goto(origin);await p.waitForFunction(()=>typeof window.run==='function');
 let samples=[],timer=setInterval(()=>samples.push(rss()),250);samples.push(rss());
 let output,download;
 try{if(mode==='cancel')output=await p.evaluate(()=>window.run('cancel'));else [download,output]=await Promise.all([p.waitForEvent('download',{timeout:120000}),p.evaluate(mode=>window.run(mode),mode)]);}finally{clearInterval(timer)}
 const metrics={sampleCount:samples.length,baselineRSSKiB:samples[0],peakTreeRSSKiB:Math.max(...samples)};assert.equal(errors.length,0);
 if(mode==='cancel'){assert.match(output.error,/controlled cancellation/);assert.equal(output.videoFrames,15);assert(output.audioBlocks<=1);assert.deepEqual(output.staged,[]);results[mode]={...output,...metrics};continue}
 assert(!output.error);assert.equal(output.videoFrames,300);assert(output.maxLeadFrames<=60);const path=mode+'.webm';await download.saveAs(path);const cleared=await p.evaluate(()=>window.cleanup());assert.deepEqual(cleared,[]);
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,sample_rate,channels,start_time','-of','json',path],{encoding:'utf8'}));
 const pcm=execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:a:0','-f','s16le','-ac','2','-ar','48000','pipe:1'],{maxBuffer:4*1024*1024});
 const frameMD5=execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:v:0','-f','framemd5','-'],{encoding:'utf8'}).split('\n').filter(s=>s&&!s.startsWith('#'));assert.equal(frameMD5.length,300);
 const packets=JSON.parse(execFileSync('ffprobe',['-v','error','-show_packets','-show_entries','packet=stream_index,pts_time,duration_time,flags','-of','json',path],{encoding:'utf8'})).packets;
 const boundaries={};for(const k of [0,1]){const ps=packets.filter(x=>x.stream_index===k);boundaries[k]={count:ps.length,first:ps[0],last:ps.at(-1),monotonic:ps.every((v,i)=>i===0||Number(v.pts_time)>=Number(ps[i-1].pts_time)),ptsSha:sha(JSON.stringify(ps))};assert(boundaries[k].monotonic)}
 results[mode]={...output,...metrics,meta,decodedAudioFrames:pcm.length/4,audioSHA:sha(pcm),frameSha:sha(frameMD5.join('\n')),boundaries,cleared};
 }finally{await b.close()}
}
results.equivalence={video:results.buffer.frameSha===results.opfs.frameSha,audio:results.buffer.audioSHA===results.opfs.audioSHA,pts:JSON.stringify(results.buffer.boundaries)===JSON.stringify(results.opfs.boundaries)};console.log(JSON.stringify(results));await writeFile('paced-receipt.json',JSON.stringify(results,null,2));assert(Object.values(results.equivalence).every(Boolean));
