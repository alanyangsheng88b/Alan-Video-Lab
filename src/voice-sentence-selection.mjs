import {inspectPerformanceAudio} from './performance-director.mjs';
import {VOICE_RATE} from './production-pcm.mjs';

// Ignore only spoken-language separators. Keep digits, decimal points, signs,
// units and case: "3.3 V" must not match "33 V". String lengths and slices
// share the textarea's UTF-16 offsets. No token may be partially selected.
const spoken=s=>s.replace(/[\s，。！？、；：“”‘’!?;]+/gu,'');
const frame=t=>Math.round(t*VOICE_RATE);

/**
 * Recheck the exact, pre-effect WAV on each use. A valid receipt identifies
 * measured word/character spans, not phonemes and not a signature attesting
 * to whoever generated the JSON. Never reuse it for a changed or padded WAV.
 */
export async function alignedSentenceRange(file,receipt,{text,selectionStart,selectionEnd,offset=0,duration}={}){
 if(typeof text!=='string'||!text.trim()||text.length>180||!Number.isInteger(selectionStart)||
    !Number.isInteger(selectionEnd)||selectionStart<0||selectionEnd<=selectionStart||selectionEnd>text.length)
  throw Error('请先在本句文案中选中完整字词。');
 const {rows}=await inspectPerformanceAudio(file,receipt);
 const count=(file.size-44)/2;
 if(!Number.isFinite(offset)||offset<0||(duration!==undefined&&(!Number.isFinite(duration)||duration<=0)))
  throw Error('原始音频选区无效。');
 const begin=frame(offset),end=duration===undefined?count:frame(offset+duration);
 if(begin>=end||end>count)throw Error('当前声音时段与原始音频不一致。');
 const left=spoken(text.slice(0,selectionStart)).length,right=spoken(text.slice(0,selectionEnd)).length;
 if(left===right)throw Error('请选中字词，不要只选标点或空格。');
 let transcript='',start,stop;
 for(const row of rows){
  const a=frame(row.start),b=frame(row.end);
  if(b<=begin||a>=end)continue;
  const token=spoken(row.text);
  if(!token)continue;
  if(a<begin||b>end||a>=b)throw Error('录音截过已有字词，请选择完整本句后再对齐。');
  if(transcript.length===left)start=a;
  transcript+=token;
  if(transcript.length===right)stop=b;
 }
 if(transcript!==spoken(text))throw Error('收据字词与本句不同，请用实际朗读文案重新对齐。');
 if(start===undefined||stop===undefined||stop<=start)
  throw Error('选区切开了对齐词，请扩大选择至完整字词。');
 return {start:(start-begin)/VOICE_RATE,end:(stop-begin)/VOICE_RATE};
}
