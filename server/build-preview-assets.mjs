// Build-time texture LODs. Preserve all original mesh, UV, skin and joint data.
import sharp from 'sharp';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
const dir=new URL('../public/models/',import.meta.url);
const original=await readFile(new URL('Alan_textured.glb',dir)),jsonLength=original.readUInt32LE(12),json=JSON.parse(original.subarray(20,20+jsonLength)),bin=original.subarray(28+jsonLength);
if(json.buffers.length!==1||!json.images?.length||!json.skins.some(s=>s.joints.length===65))throw Error('Unexpected original ALAN GLB layout');
await mkdir(dir,{recursive:true});
for(const [size,name] of [[1024,'Alan_preview_1024.glb'],[2048,'Alan_preview_2048.glb']]){
 const g=structuredClone(json),replacements=new Map();
 for(const im of g.images){const view=json.bufferViews[im.bufferView];if(!view||view.buffer!==0)throw Error('Unsupported image storage');const start=view.byteOffset??0;const compressed=await sharp(bin.subarray(start,start+view.byteLength)).resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).jpeg({quality:87,mozjpeg:true}).toBuffer();replacements.set(im.bufferView,compressed);im.mimeType='image/jpeg';delete im.uri}
 const chunks=[];let at=0;for(const [i,v] of g.bufferViews.entries()){const source=json.bufferViews[i],data=replacements.get(i)??bin.subarray(source.byteOffset??0,(source.byteOffset??0)+source.byteLength);v.byteOffset=at;v.byteLength=data.length;chunks.push(data);const padding=(4-data.length%4)%4;if(padding)chunks.push(Buffer.alloc(padding));at+=data.length+padding}
 g.buffers[0].byteLength=at;let j=Buffer.from(JSON.stringify(g));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const header=Buffer.alloc(20),binHeader=Buffer.alloc(8);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+j.length+at,8);header.writeUInt32LE(j.length,12);header.writeUInt32LE(0x4e4f534a,16);binHeader.writeUInt32LE(at,0);binHeader.writeUInt32LE(0x004e4942,4);await writeFile(new URL(name,dir),Buffer.concat([header,j,binHeader,...chunks]));console.log(name+' · '+size+'px texture · '+(28+j.length+at)+' bytes')
}

// Unmodified, separately replaceable OCCT library, with its bundled license.
const vendor=new URL('../public/vendor/occt/',import.meta.url),upstream=new URL('../node_modules/occt-import-js/',import.meta.url);
await mkdir(vendor,{recursive:true});
for(const name of ['occt-import-js.js','occt-import-js.wasm'])await copyFile(new URL('dist/'+name,upstream),new URL(name,vendor));
await copyFile(new URL('LICENSE.md',upstream),new URL('LICENSE.md',vendor));
await writeFile(new URL('SOURCE.txt',vendor),'occt-import-js 0.0.23, unmodified. Corresponding wrapper source and build instructions: https://github.com/kovacsv/occt-import-js/tree/0.0.23 ; release archive: https://www.npmjs.com/package/occt-import-js/v/0.0.23 ; OpenCascade source: https://github.com/Open-Cascade-SAS/OCCT . See LICENSE.md. Library assets are separate and replaceable.\n');
