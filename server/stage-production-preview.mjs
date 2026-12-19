// Stage the approved V10 example and a deterministic local Kokoro line bank.
// No publication, asset generation, arbitrary URLs, or copies to source.
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {stage} from './stage-private-sample.mjs';
import {material} from './stage-stock-voice.mjs';
const self=fileURLToPath(import.meta.url);
function assert(ok,message){if(!ok)throw Error(message)}

export async function stageProduction([guard,dist,out,project,voice,music,v10,digest,v9,reference,bank,...rest]){
 assert(guard==='--owner-only'&&dist&&out&&project&&voice&&music&&v10&&digest&&v9&&reference&&bank&&!rest.length,
  'Usage: node server/stage-production-preview.mjs --owner-only dist NEW_PATH project.json voice.wav music.wav V10.glb SHA V9.glb reference.png BANK_DIR');
 const approved=await material(bank);
 const manifest=await stage([guard,dist,out,project,voice,music,v10,digest,'V10',v9,reference]);
 const dest=join(out,'production-voice');await mkdir(dest,{mode:0o700});
 for(const [name,bytes] of approved.data)await writeFile(join(dest,name),bytes,{mode:0o600,flag:'wx'});
 return {manifest,stockVoice:{mode:'offline-bundled-native-cues',takes:approved.takes,totalBytes:approved.total,sha256:approved.sha256}};
}
if(process.argv[1]&&resolve(process.argv[1])===self)
 stageProduction(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1});
