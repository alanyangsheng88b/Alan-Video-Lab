import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {writeFile,readFile,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
function crc32(b){let c=0xffffffff;for(const v of b){c^=v;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(name,data){const n=Buffer.from(name),a=Buffer.alloc(4),z=Buffer.alloc(4);a.writeUInt32BE(data.length);z.writeUInt32BE(crc32(Buffer.concat([n,data])));return Buffer.concat([a,n,data,z])}
function image(i){
 const ih=Buffer.alloc(13);ih.writeUInt32BE(32,0);ih.writeUInt32BE(32,4);ih[8]=8;ih[9]=2;
 const b=Buffer.alloc((32*3+1)*32);for(let y=0;y<32;y++)for(let x=0;x<32;x++){const j=y*97+1+x*3;b[j]=i*35;b[j+1]=30;b[j+2]=230-i*30}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(b)),chunk('IEND',Buffer.alloc(0))])
}
function silentWav(samples){const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+samples*2,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(48000,24);h.writeUInt32LE(96000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(samples*2,40);return Buffer.concat([h,Buffer.alloc(samples*2)])}

import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
const source=await readFile(new URL('../server/frame-pipe.mjs',import.meta.url),'utf8');
const {encodePngStream}=await import('../server/frame-pipe.mjs');
const root=await mkdtemp(join(tmpdir(),'alan-frame-pipe-delta-'));
try{
 const bad=Buffer.from(image(1));
 // The file still has a valid signature, dimensions, and chunk layout, but invalid zlib input.
 const off=bad.indexOf(Buffer.from('IDAT'));assert.ok(off>0);bad[off+4]=0;bad[off+5]=0;
 async function* corrupt(){yield image(0);yield bad;yield image(2)}
 await assert.rejects(encodePngStream({outputPath:join(root,'corrupt.mp4'),fps:30,frameCount:3,frames:corrupt()}));
 assert.deepEqual(await readdir(root),[]);
 // Inject the cancellation at the exact staged lstat return boundary without editing production API.
 const orig="import {mkdtemp,rm,lstat,link} from 'node:fs/promises';";
 assert.equal(source.split(orig).length,2);
 const altered=source.replace(orig,"import {mkdtemp,rm,lstat as realStat,link} from 'node:fs/promises';\nexport const abortAtStat=new AbortController();\nasync function lstat(path){const f=await realStat(path);if(path.endsWith('/final.mp4'))abortAtStat.abort();return f}");
 const instrumented=await import('data:text/javascript;base64,'+Buffer.from(altered).toString('base64'));
 async function* one(){yield image(0)}
 await assert.rejects(instrumented.encodePngStream({outputPath:join(root,'late.mp4'),fps:30,frameCount:1,frames:one(),signal:instrumented.abortAtStat.signal}),/Cancelled/);
 assert.equal(instrumented.abortAtStat.signal.aborted,true);
 assert.deepEqual(await readdir(root),[]);
 console.log(JSON.stringify({pass:2,strictCorruptPNGRejected:true,lateCancelBeforeLinkRejected:true,stageCleanup:true,noOutput:true}));
}finally{await rm(root,{recursive:true,force:true})}
