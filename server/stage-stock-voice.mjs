// Prepare a local stock-only overlay for a verified owner deployment. Never uploads.
import {createHash} from 'node:crypto';
import {lstat,mkdir,mkdtemp,readdir,readFile,realpath,rename,rm,writeFile} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {approvedVoiceRelease} from '../src/production-voice-banks.mjs';
import {verifyVoiceBank} from '../src/production-voice.mjs';
import {canonicalVoice} from '../src/production-pcm.mjs';
import {checkProductionVoice} from './check-production-voice.mjs';

const self=fileURLToPath(import.meta.url);
const repo=resolve(dirname(self),'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=/^[a-f0-9]{64}$/;
function assert(ok,message){if(!ok)throw Error(message)}
function outside(root,p){const rel=relative(root,p);return isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)}
async function plainFile(file,limit){
 const st=await lstat(file);
 assert(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=limit,'Expected a bounded single regular file: '+file.split(sep).at(-1));
 const bytes=await readFile(file);
 assert(bytes.length===st.size,'File size changed during validation');
 return bytes;
}

export async function material(bankPath){
 const bank=await realpath(bankPath);
 assert(outside(repo,bank)&&(await lstat(bankPath)).isDirectory(),'Voice bank must be an external directory');
 const manifest=await plainFile(join(bank,'manifest.json'),1024*1024);
 const hash=sha(manifest),release=approvedVoiceRelease(hash);
 assert(release,'Exact Mandarin bank manifest is not pinned');
 const rows=verifyVoiceBank(JSON.parse(manifest.toString('utf8')));
 const allow=new Set(['manifest.json',...rows.map(x=>x.sha256+'.wav')]);
 const listed=await readdir(bank);
 assert(listed.length===allow.size&&listed.every(x=>allow.has(x)),'Unexpected private bank paths');
 const data=[['manifest.json',manifest]];
 let total=manifest.length;
 for(const e of rows){
  const name=e.sha256+'.wav',bytes=await plainFile(join(bank,name),44+e.samples*2);
  assert(sha(bytes)===e.sha256,'Unexpected PCM fingerprint');
  const a=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const pcm=canonicalVoice(a,e.samples);
  assert(pcm.some(x=>Math.abs(x)>.003),'Stock voice contains no audible PCM');
  total+=bytes.length;assert(total<=28*1024*1024,'Voice bank budget exceeded');
  data.push([name,bytes]);
 }
 return {data,total,takes:rows.length,release,sha256:hash};
}

export async function stageStockVoice([guard,distPath,out,bankPath,buildDigest,...rest]){
 assert(guard==='--owner-only'&&distPath&&out&&bankPath&&digest.test(buildDigest??'')&&!rest.length,
  'Usage: node server/stage-stock-voice.mjs --owner-only DIST NEW_OUTPUT BANK_DIR BUILD_INFO_SHA256');
 assert((await lstat(distPath)).isDirectory(),'Expected a regular build directory');
 const dist=await realpath(distPath),bank=await realpath(bankPath);
 const buildBytes=await plainFile(join(dist,'build-info.json'),16384);
 assert(sha(buildBytes)===buildDigest,'Exact build-info digest does not match');
 const info=JSON.parse(buildBytes);
 assert(info?.name==='alan-video-lab'&&/^[a-f0-9]{40}$/.test(info.commit)&&
  /^2\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(info.version)&&Number.isFinite(Date.parse(info.builtAt)),'Expected stamped Alan Video Lab build metadata');
 const target=resolve(out);
 const parent=await realpath(dirname(target));
 const result=join(parent,target.split(sep).at(-1));
 assert(outside(dist,result)&&outside(bank,result)&&outside(repo,result),'Output must be a new external directory');
 const terms=await plainFile(join(repo,'LICENSE'),65536);
 assert(terms.toString('utf8').includes('Apache License')&&terms.toString('utf8').includes('Version 2.0, January 2004'),'Apache-2.0 license text missing');
 const approved=await material(bankPath);
 const checked=await checkProductionVoice(bankPath);
 assert(checked.sha256===approved.sha256&&checked.takes===approved.takes&&checked.bytes===approved.total,'Voice bank changed during validation');
 const receipt={format:'alan-stock-voice-sidecar-v1',scope:'owner-only',product:{commit:info.commit,version:info.version,buildInfoSha256:buildDigest},
  bank:{release:approved.release,sha256:approved.sha256,bytes:approved.total,lines:checked.lines,takes:approved.takes,selections:checked.selections},
  upstream:{provider:'Kokoro v1.1-zh',preset:'zm_082 / sid 95',license:'Apache-2.0',
   source:'https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh',
   attribution:'Generated Mandarin stock clips: Kokoro by Hexgrad; model bundle packaged by k2-fsa/sherpa-onnx.',
   licenseText:'Kokoro-Apache-2.0.txt',
   runtimeBundle:'https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models',
   documentedBundleSha256:'b78e1ac42b852e839cceaafbe88f66806bf5860992d1d7b9a3f2ad1198427aed'},
  includesPrivateModel:false,includesUserVoice:false};
 // Exclusive reservation avoids clobbering an existing directory. The complete
 // overlay becomes visible at its consumer path only on the atomic rename.
 await mkdir(result,{mode:0o700});
 try{
  const temp=await mkdtemp(join(result,'.stock-'));
  const voice=join(temp,'production-voice'),licenses=join(temp,'licenses');
  await Promise.all([mkdir(voice,{mode:0o700}),mkdir(licenses,{mode:0o700})]);
  for(const [name,bytes] of approved.data)await writeFile(join(voice,name),bytes,{mode:0o600,flag:'wx'});
  await writeFile(join(licenses,'Kokoro-Apache-2.0.txt'),terms,{mode:0o600,flag:'wx'});
  await writeFile(join(licenses,'alan-stock-voice.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
  await rename(temp,join(result,'overlay'));
 }catch(error){await rm(result,{recursive:true,force:true});throw error}
 return receipt;
}
if(process.argv[1]&&resolve(process.argv[1])===self)
 stageStockVoice(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1});
