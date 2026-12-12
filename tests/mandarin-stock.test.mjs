// No model downloads, synthesis or online providers in these contract tests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createScienceFilm} from '../src/science-film.mjs';
import {narrationDraft,prepareStockSpeech,spokenMandarin,stockVoice} from '../server/mandarin-voice.mjs';

test('explicit stock voice and timing; no silent provider or timing substitution',()=>{
  assert.equal(stockVoice('offline',{}),null);
  assert.equal(stockVoice('minimax',{}),null);
  const env={ALAN_VOICE_MODEL_DIR:'./my-local-voice'};
  assert.equal(stockVoice('kokoro',env).sid,95);
  assert.equal(stockVoice('kokoro',env).timing,'estimated');
  assert.equal(stockVoice('melo',env).rate,44100);
  assert.equal(stockVoice('kokoro',{...env,ALAN_VOICE_TIMING:'native'}).timing,'native');
  for(const provider of ['offline','minimax','melo'])assert.throws(()=>stockVoice(provider,
    {...env,ALAN_VOICE_TIMING:'native'}),/Kokoro/);
  for(const provider of ['unknown','toString','__proto__'])assert.throws(()=>stockVoice(provider,env),/PROVIDER/);
  for(const path of ['','   ','/bad\nname','file:///tmp/voice','https://example.invalid/v','//host/share','\\\\server\\share'])
    assert.throws(()=>stockVoice('kokoro',{ALAN_VOICE_MODEL_DIR:path}),/MODEL_DIR/);
  for(const speed of ['Infinity','NaN','.5','1.6'])assert.throws(()=>stockVoice('melo',
    {...env,ALAN_VOICE_SPEED:speed}),/SPEED/);
});

test('phrase breaks and electronics readings are for speech, not edits to authored text',()=>{
  assert.equal(spokenMandarin('GaN HEMT：栅压、栅电荷。'),'氮化镓，高电子迁移率晶体管，栅极电压，栅极电荷。');
  assert.equal(spokenMandarin('栅极控制电流。\n栅下通道。'),'栅极控制电流。栅极下通道。');
  assert.equal(spokenMandarin('SiC MOSFET 和 PCB'),'碳化硅金属氧化物半导体场效应管和印制电路板');
  assert.equal(spokenMandarin('SAR ADC，DAC，2DEG。'),'逐次逼近模数转换器，数模转换器，二维电子气。');
  for(const bad of ['--version','GaNalyzer','$(pause)','纯中文123','！','长'.repeat(181)])
    assert.throws(()=>spokenMandarin(bad));
  const original=createScienceFilm('GaN',{duration:60}),copy=structuredClone(original);
  const draft=narrationDraft(original);
  assert.deepEqual(original,copy);
  assert.equal(draft.narration.length,8);
  assert.deepEqual(draft.narration.map(c=>c.start),[0,6,13,21,29,37,45,53]);
  assert.deepEqual(draft.clips.filter(c=>c.track===4).map(c=>c.text),draft.narration.map(c=>spokenMandarin(c.text)));
  assert.equal(draft.duration,60);
  const short=createScienceFilm('GaN',{duration:6});
  assert.equal(narrationDraft(short),short);
});

test('empty or counterfeit models and oversized scripts fail closed even in native mode',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'alan-stock-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const env={ALAN_VOICE_MODEL_DIR:dir};
  const voice=stockVoice('kokoro',env),cue={start:0,end:6,text:'氮化镓。'};
  await assert.rejects(prepareStockSpeech(voice,[],dir),/1–20/);
  await assert.rejects(prepareStockSpeech(voice,Array(21).fill(cue),dir),/1–20/);
  await assert.rejects(prepareStockSpeech(voice,Array(5).fill({...cue,text:'中'.repeat(130)}),dir),/600/);
  await assert.rejects(prepareStockSpeech(voice,[cue],dir),/Missing or invalid stock asset/);
  await writeFile(join(dir,'model.onnx'),'not a model');
  await assert.rejects(prepareStockSpeech(voice,[cue],dir),/Unexpected stock model digest/);
  await assert.rejects(prepareStockSpeech({...voice,timing:'native'},[cue],dir),
    /Invalid local Kokoro asset/);
  assert.deepEqual(await readdir(dir),['model.onnx']);
});

test('per-cue speeds are explicit, bounded, native-only and matched before inference',async()=>{
  const env={ALAN_VOICE_MODEL_DIR:'./not-a-bundle',ALAN_VOICE_TIMING:'native'};
  const list=ALAN_VOICE_CUE_SPEEDS=>stockVoice('kokoro',{...env,ALAN_VOICE_CUE_SPEEDS});
  assert.equal(stockVoice('kokoro',env).speed,1.04);
  assert.equal(stockVoice('kokoro',{...env,ALAN_VOICE_SPEED:'0.93'}).speed,.93);
  const voice=list('0.75, 1.04,1.5');
  assert.deepEqual(voice.cueSpeeds,[.75,1.04,1.5]);
  assert.equal(voice.speed,undefined);
  for(const bad of ['','1,','1,,1','0.74','1.51','true','1e0','0x1','NaN','1\n2',Array(21).fill('1').join(',')])
    assert.throws(()=>list(bad),/CUE_SPEEDS/);
  assert.throws(()=>stockVoice('kokoro',{...env,ALAN_VOICE_SPEED:'1',ALAN_VOICE_CUE_SPEEDS:'1'}),/CUE_SPEEDS/);
  for(const provider of ['offline','minimax','melo','kokoro'])
    assert.throws(()=>stockVoice(provider,{ALAN_VOICE_MODEL_DIR:'./local',ALAN_VOICE_CUE_SPEEDS:'1'}),/CUE_SPEEDS/);
  await assert.rejects(prepareStockSpeech(voice,[{start:0,end:3,text:'氮化镓。'}],null),/CUE_SPEEDS/);
});
