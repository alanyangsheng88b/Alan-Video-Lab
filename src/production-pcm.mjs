// A deliberately small PCM boundary for local narration. Re-encoding strips tags,
// embedded text, project paths and extra RIFF chunks before a File is inserted.
export const VOICE_RATE=24000;
export function encodeVoice(samples,rate=VOICE_RATE){
 if(!(samples instanceof Float32Array)||!Number.isInteger(rate)||rate<8000||rate>96000||
    !samples.length||samples.length>rate*60)throw Error('录音长度或采样率无效。');
 const wav=new ArrayBuffer(44+2*samples.length),view=new DataView(wav);
 const text=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i))};
 text(0,'RIFF');view.setUint32(4,wav.byteLength-8,true);
 text(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);
 view.setUint16(34,16,true);text(36,'data');view.setUint32(40,2*samples.length,true);
 for(let i=0;i<samples.length;i++){
  if(!Number.isFinite(samples[i]))throw Error('录音中含有无效采样。');
  view.setInt16(44+2*i,Math.max(-32768,Math.min(32767,Math.round(samples[i]*32768))),true);
 }
 return wav;
}

// Only the exact, unextended mono PCM container emitted by the bank builder.
export function canonicalVoice(bytes,samples){
 const view=new DataView(bytes),str=(at,n)=>String.fromCharCode(...new Uint8Array(bytes,at,n));
 const u16=at=>view.getUint16(at,true),u32=at=>view.getUint32(at,true);
 if(!Number.isInteger(samples)||samples<=0||samples>VOICE_RATE*60||bytes.byteLength!==44+2*samples||
   str(0,4)!=='RIFF'||u32(4)!==bytes.byteLength-8||str(8,8)!=='WAVEfmt '||u32(16)!==16||
   u16(20)!==1||u16(22)!==1||u32(24)!==VOICE_RATE||u32(28)!==VOICE_RATE*2||
   u16(32)!==2||u16(34)!==16||str(36,4)!=='data'||u32(40)!==samples*2)
  throw Error('配音文件格式不正确。');
 const pcm=new Float32Array(samples);
 for(let i=0;i<samples;i++)pcm[i]=view.getInt16(44+2*i,true)/32768;
 return pcm;
}
