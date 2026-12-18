import {test} from 'node:test';
import assert from 'node:assert/strict';

test('local narration: explicit --narration suffix, no implicit paths or unsupported formats',async()=>{
  const {renderOptions}=await import('../server/local-narration.mjs');
  const args=['project.json','movie.mp4'];
  assert.equal(renderOptions(args).wav,undefined);
  assert.equal(renderOptions([...args,'--narration','voice.wav']).quality,'1080');
  assert.equal(renderOptions([...args,'720','mp4','60','--narration','voice.WAV']).fps,60);
  for(const tail of [['--narration'],['--narration','https://example.invalid/v.wav'],
      ['--narration','a.mp3'],['--narration','a.wav','--narration','b.wav'],
      ['720','png','--narration','voice.wav'],['720','mp4','32']]){
    assert.throws(()=>renderOptions([...args,...tail]));
  }
});
test('local narration: one explicit T5 region, no silent dropping of media or overrun',async()=>{
  const {splitNarration,narrationFilter}=await import('../server/local-narration.mjs');
  const visual={kind:'scene'},clip={kind:'audio',track:5,start:1,offset:.2,duration:2,gain:.7};
  const project={ratio:'16:9',clips:[visual,clip]};
  const {picture,cue}=splitNarration(project);
  assert.deepEqual(picture.clips,[visual]);assert.deepEqual(cue,clip);
  assert.deepEqual(project.clips,[visual,clip]);
  for(const clips of [[visual,clip,clip],[visual,{...clip,track:6}],[visual,{kind:'video'}],
      [visual,{...clip,start:-1}],[visual,{...clip,gain:2}],[visual,{...clip,offset:'file'}],[clip]]){
    assert.throws(()=>splitNarration({clips}));
  }
  assert.throws(()=>narrationFilter(clip,2.5,2.9,30),/timeline/);
  assert.throws(()=>narrationFilter(clip,1.9,4,30),/WAV/);
  assert.throws(()=>narrationFilter(null,4,3,60),/timeline/);
  const filter=narrationFilter(clip,2.5,3.01,30);
  assert.match(filter,/start_sample=9600/);assert.match(filter,/48000S/);
  assert.match(filter,/whole_len=145600/);
});
