import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,symlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {approvedVoiceRelease,ORIGINAL_PRODUCTION_BANK_SHA256,PRODUCTION_VOICE_RELEASES} from '../src/production-voice-banks.mjs';
import {PRODUCTION_BANK_SHA256,renderProductionVoice} from '../src/production-voice.mjs';
import {stageStockVoice} from '../server/stage-stock-voice.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const candidate='cc11016c518a5338200e8a5d28062d84c37b6938023ea005f926f46fe3fb7dc4';
test('approved stock releases are immutable exact pins including the original; lookalikes do not match',()=>{
 assert.equal(PRODUCTION_BANK_SHA256,ORIGINAL_PRODUCTION_BANK_SHA256);
 assert.equal(approvedVoiceRelease(PRODUCTION_BANK_SHA256),'kokoro-zh-zm082-original');
 assert.equal(approvedVoiceRelease(candidate),'kokoro-zh-zm082-recovery-01');
 for(const value of [candidate.slice(1),candidate.toUpperCase(),candidate+'\n','f'.repeat(64),null])assert.equal(approvedVoiceRelease(value),null);
 assert.ok(Object.isFrozen(PRODUCTION_VOICE_RELEASES));
});

async function exercise(fn){
 const root=await mkdtemp(join(tmpdir(),'alan-voice-stage-test-'));
 try{
  const dist=join(root,'dist'),bank=join(root,'bank'),out=join(root,'out');
  await Promise.all([mkdir(dist),mkdir(bank)]);
  const build=JSON.stringify({name:'alan-video-lab',version:'2.0.0-alpha.4',commit:'a'.repeat(40),builtAt:'2026-12-19T00:00:00.000Z'});
  await writeFile(join(dist,'build-info.json'),build);
  await writeFile(join(dist,'PRIVATE-SAMPLE.glb'),'not an authorized sidecar input');
  await writeFile(join(bank,'manifest.json'),'{}');
  return await fn({root,dist,bank,out,build,pin:sha(build),args:['--owner-only',dist,out,bank,sha(build)]});
 }finally{await rm(root,{recursive:true,force:true})}
}

test('stock staging refuses unmarked builds, wrong build receipts, unknown pins and linked inputs atomically',()=>exercise(async({root,dist,bank,out,args})=>{
 const noOutput=async()=>assert.ok(!(await readdir(root)).includes('out'));
 await assert.rejects(stageStockVoice(['--public',...args.slice(1)]),/owner-only/);
 await noOutput();
 await assert.rejects(stageStockVoice([...args.slice(0,4),'a'.repeat(64)]),/build-info digest/);
 await noOutput();
 await assert.rejects(stageStockVoice(args),/manifest is not pinned/);
 await noOutput();
 await mkdir(out);await writeFile(join(out,'sentinel'),'prior local stage');
 await assert.rejects(stageStockVoice(args),/manifest is not pinned/);
 assert.equal(await readFile(join(out,'sentinel'),'utf8'),'prior local stage');
 await rm(out,{recursive:true});await rm(join(bank,'manifest.json'));
 await symlink(join(dist,'build-info.json'),join(bank,'manifest.json'));
 await assert.rejects(stageStockVoice(args),/regular file/);
 await noOutput();
}));

test('runtime rejects the wrong manifest media type without consuming its body',async()=>{
 const original=globalThis.fetch;
 let bodyConsumed=false;
 globalThis.fetch=async()=>({ok:true,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyConsumed=true;throw Error('unexpected body read')}}});
 try{
  await assert.rejects(renderProductionVoice({script:[],duration:6}),/不完整/);
  assert.equal(bodyConsumed,false);
 }finally{globalThis.fetch=original}
});

// Explicit release-side integration, omitted in ordinary CI without a local
// approved bank. It uses only frozen WAVs and never synthesizes or downloads.
test('approved local bank stages bytes once; tampered WAV and extra model never reach an overlay',
 {skip:!process.env.ALAN_TEST_APPROVED_STOCK_BANK},()=>exercise(async({root,dist,bank,out,args})=>{
  await cp(process.env.ALAN_TEST_APPROVED_STOCK_BANK,bank,{recursive:true});
  const receipt=await stageStockVoice(args);
  assert.equal(receipt.bank.takes,56);assert.equal(receipt.bank.lines,32);assert.equal(receipt.bank.selections,330);
  const overlay=join(out,'overlay');
  assert.deepEqual((await readdir(overlay)).sort(),['licenses','production-voice']);
  assert.equal(sha(await readFile(join(overlay,'production-voice','manifest.json'))),receipt.bank.sha256);
  assert.deepEqual(JSON.parse(await readFile(join(overlay,'licenses','alan-stock-voice.json'))),receipt);
  await assert.rejects(stageStockVoice(args),{code:'EEXIST'});
  await writeFile(join(bank,'unapproved.glb'),'no');
  const refusal=join(root,'refusal'),alternate=['--owner-only',dist,refusal,bank,args[4]];
  await assert.rejects(stageStockVoice(alternate),/Unexpected private bank paths/);
  assert.ok(!(await readdir(root)).includes('refusal'));
  await rm(join(bank,'unapproved.glb'));
  const name=(await readdir(bank)).find(n=>n.endsWith('.wav'));
  const bytes=await readFile(join(bank,name));bytes[bytes.length-1]^=1;
  await writeFile(join(bank,name),bytes);
  await assert.rejects(stageStockVoice(alternate),/Unexpected PCM fingerprint/);
  assert.ok(!(await readdir(root)).includes('refusal'));
 }));
