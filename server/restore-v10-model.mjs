import {createDecipheriv,createHash} from 'node:crypto';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
const [dir,keyFile,target]=process.argv.slice(2);
if(!dir||!keyFile||!target||process.argv.length!==5)throw Error('Usage: node server/restore-v10-model.mjs ENCRYPTED_V10_DIRECTORY PRIVATE_32_BYTE_KEY NEW_OUTPUT_GLB');
const sha=b=>createHash('sha256').update(b).digest('hex');
const key=await readFile(keyFile);
if(!(await lstat(keyFile)).isFile()||key.length!==32)throw Error('Expected the private owner-protected model key');
const m=JSON.parse(await readFile(resolve(dir,'manifest.json'),'utf8'));
if(m.version!==1||m.algorithm!=='AES-256-GCM'||m.aad!=='Alan V10 facial reconstruction model archive v1'||
 !/^[a-f0-9]{24}$/.test(m.nonce)||!/^[a-f0-9]{32}$/.test(m.tag)||!/^[a-f0-9]{64}$/.test(m.plaintextSha256)||
 !/^[a-f0-9]{64}$/.test(m.encryptedSha256)||!Array.isArray(m.parts)||m.parts.length<1||m.parts.length>220)
 throw Error('Invalid archive manifest');
const encrypted=[];
for(const [i,p] of m.parts.entries()){
 if(p.name!=='model-'+String(i).padStart(3,'0')+'.enc')throw Error('Unexpected archive part');
 const data=await readFile(resolve(dir,p.name));
 if(data.length!==p.bytes||data.length>96000||sha(data)!==p.sha256)throw Error('Archive part checksum mismatch');
 encrypted.push(data);
}
const sealed=Buffer.concat(encrypted);
if(sealed.length!==m.bytes||sha(sealed)!==m.encryptedSha256)throw Error('Archive checksum mismatch');
const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(m.nonce,'hex'));
decipher.setAAD(Buffer.from(m.aad));decipher.setAuthTag(Buffer.from(m.tag,'hex'));
const plain=Buffer.concat([decipher.update(sealed),decipher.final()]);
if(sha(plain)!==m.plaintextSha256||plain.readUInt32LE(0)!==0x46546c67)throw Error('Restored model failed verification');
await writeFile(target,plain,{mode:0o600,flag:'wx'});
console.log('Verified model SHA-256',m.plaintextSha256);
