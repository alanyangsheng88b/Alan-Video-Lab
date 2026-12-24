// Candidate only: integer 48 kHz PCM mixing for mono/stereo authored clip spans.
// No implicit resampling, compression, silence substitution, or external output.
export function windowSpans(spans, start, count) {
 if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(count)||count<=0||!Number.isSafeInteger(start+count))throw Error('invalid window');
 const end=start+count;
 return spans.flatMap(s=>{
   if(![s.start,s.offset,s.length].every(Number.isSafeInteger)||s.start<0||s.offset<0||s.length<=0)throw Error('invalid source span');
   const a=Math.max(start,s.start),b=Math.min(end,s.start+s.length);
   if(b<=a)return [];
   return [{...s,start:a-start,offset:s.offset+(a-s.start),length:b-a}];
 });
}
export function mixPcmWindow(spans, start, count, sampleRate=48000) {
 if(sampleRate!==48000)throw Error('unsupported PCM sample rate');
 const jobs=windowSpans(spans,start,count);
 const out=[new Float32Array(count),new Float32Array(count)];
 for(const s of jobs){
   const b=s.buffer;
   if(!b||b.sampleRate!==sampleRate||![1,2].includes(b.numberOfChannels)||s.offset+s.length>b.length||!Number.isFinite(s.gain)||s.gain<0||s.gain>1)throw Error('unsupported PCM source');
   const gain=Math.fround(s.gain);
   for(let ch=0;ch<2;ch++){
     const data=b.getChannelData(b.numberOfChannels===1?0:ch);
     for(let k=0;k<s.length;k++)out[ch][s.start+k]+=Math.fround(data[s.offset+k]*gain);
   }
 }
 return out;
}
