// Optional preservation helper: only authenticated owner hosting receives
// the raw key. A Git repository/automatic preview receives ciphertext only.
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {lstat,mkdir,readFile,realpath,writeFile} from 'node:fs/promises';
import {relative,resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const sha=b=>createHash('sha256').update(b).digest('hex');
const aad=Buffer.from('Alan V9 facial reconstruction model archive v1','utf8');
export function sealV9Model(data,key=randomBytes(32),nonce=randomBytes(12)){
 if(!Buffer.isBuffer(data)||data.length>20*1024*1024||data.length<20||data.readUInt32LE(0)!==0x46546c67||
  data.readUInt32LE(8)!==data.length)throw Error('Expected a validated stand-alone GLB');
 const cipher=createCipheriv('aes-256-gcm',key,nonce);
 cipher.setAAD(aad);
 const encrypted=Buffer.concat([cipher.update(data),cipher.final()]);
 const plaintextSha256=sha(data),encryptedSha256=sha(encrypted);
 const tag=cipher.getAuthTag();
 const decipher=createDecipheriv('aes-256-gcm',key,nonce);
 decipher.setAAD(aad);decipher.setAuthTag(tag);
 if(sha(Buffer.concat([decipher.update(encrypted),decipher.final()]))!==plaintextSha256)
  throw Error('Encrypted backup did not round-trip');
 return {encrypted,key,manifest:{version:1,algorithm:'AES-256-GCM',aad:aad.toString(),
  nonce:nonce.toString('hex'),tag:tag.toString('hex'),plaintextSha256,encryptedSha256,bytes:encrypted.length}};
}
async function run(file,out){
 const source=await realpath(file),dir=resolve(out),outer=await realpath(dirname(dir));
 if(![source,dir].every(x=>relative(root,x).startsWith('..'+sep))||outer!==dirname(dir)||
  !(await lstat(file)).isFile())throw Error('Archive only from a new private directory outside the public repository');
 const {encrypted,key,manifest}=sealV9Model(await readFile(source));
 await mkdir(dir,{mode:0o700});
 const vault=resolve(dir,'ciphertext');await mkdir(vault,{mode:0o700});
 manifest.parts=[];
 for(let at=0,i=0;at<encrypted.length;at+=96000,i++){
  const bytes=encrypted.subarray(at,at+96000),name='model-'+String(i).padStart(3,'0')+'.enc';
  await writeFile(resolve(vault,name),bytes,{mode:0o600,flag:'wx'});
  manifest.parts.push({name,sha256:sha(bytes),bytes:bytes.length});
 }
 await writeFile(resolve(vault,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
 await writeFile(resolve(dir,'model-v9.key'),key,{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({parts:manifest.parts.length,plaintextSha256:manifest.plaintextSha256,encryptedSha256:manifest.encryptedSha256}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('Usage: node server/archive-v9-model.mjs VALIDATED_PRIVATE_GLB NEW_PRIVATE_OUTDIR');
 await run(process.argv[2],process.argv[3]);
}
