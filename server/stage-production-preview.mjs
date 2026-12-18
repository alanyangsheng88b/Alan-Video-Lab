// Stage the approved V10 example and a deterministic local Kokoro line bank.
// No publication, asset generation, arbitrary URLs, or copies to source.
import {createHash} from 'node:crypto';
import {lstat,mkdir,readFile,readdir,realpath,writeFile} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {stage} from './stage-private-sample.mjs';
import {PRODUCTION_BANK_SHA256,verifyVoiceBank} from '../src/production-voice.mjs';
import {canonicalVoice} from '../src/production-pcm.mjs';

const self=fileURLToPath(import.meta.url),repo=resolve(dirname(self),'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function assert(ok,message){if(!ok)throw Error(message)}
function outside(root,p){const rel=relative(root,p);return isAbsolute(rel)||rel.startsWith('..'+sep)}

async function material(bankPath){
 const bank=await realpath(bankPath);
 assert(outside(repo,bank)&&(await lstat(bankPath)).isDirectory(),'Voice bank must be an external directory');
 async function inspect(name,limit){
  const p=join(bank,name),s=await lstat(p);
  assert(s.isFile()&&s.size>0&&s.size<=limit,'Invalid bank resource: '+name);
  const b=await readFile(p);
  assert(b.length===s.size,'Bank resource changed: '+name);
  return b;
 }
 const manifest=await inspect('manifest.json',1024*1024);
 assert(sha(manifest)===PRODUCTION_BANK_SHA256,'Exact Mandarin bank manifest is not pinned');
 const rows=verifyVoiceBank(JSON.parse(manifest.toString('utf8')));
 const allow=new Set(['manifest.json',...rows.map(x=>x.sha256+'.wav')]);
 const listed=await readdir(bank);
 assert(listed.length===allow.size&&listed.every(x=>allow.has(x)),'Unexpected private bank paths');
 const data=[['manifest.json',manifest]];
 let total=manifest.length;
 for(const e of rows){
  const name=e.sha256+'.wav',bytes=await inspect(name,44+e.samples*2);
  assert(sha(bytes)===e.sha256,'Unexpected PCM fingerprint');
  const a=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  canonicalVoice(a,e.samples);
  total+=bytes.length;assert(total<=28*1024*1024,'Voice bank budget exceeded');
  data.push([name,bytes]);
 }
 return {data,total,takes:rows.length};
}

export async function stageProduction([guard,dist,out,project,voice,music,v10,digest,v9,reference,bank,...rest]){
 assert(guard==='--owner-only'&&dist&&out&&project&&voice&&music&&v10&&digest&&v9&&reference&&bank&&!rest.length,
  'Usage: node server/stage-production-preview.mjs --owner-only dist NEW_PATH project.json voice.wav music.wav V10.glb SHA V9.glb reference.png BANK_DIR');
 const approved=await material(bank);
 const manifest=await stage([guard,dist,out,project,voice,music,v10,digest,'V10',v9,reference]);
 const dest=join(out,'production-voice');await mkdir(dest,{mode:0o700});
 for(const [name,bytes] of approved.data)await writeFile(join(dest,name),bytes,{mode:0o600,flag:'wx'});
 return {manifest,stockVoice:{mode:'offline-bundled-native-cues',takes:approved.takes,totalBytes:approved.total,sha256:PRODUCTION_BANK_SHA256}};
}
if(process.argv[1]&&resolve(process.argv[1])===self)
 stageProduction(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1});
