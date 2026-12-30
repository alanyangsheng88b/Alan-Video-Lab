// Fixed data-only fixture for Video Lab's authored-WAV window path (not a task runner).
import { openPcm16Wav, PCM_WINDOW_MAX } from "./audio-wav-window.mjs";
export const PREVIEW_SPEC = Object.freeze({
  sourceBytes:960044,
  sourceSha256:"921b860ea55fe13d6863b0d0bb803c8514457af4b834c97e5a3db0ed3104e5c3",
  sampleRate:48000, channels:2, offsetFrames:24000, frames:144000
});
async function sha256(buffer) {
  const hash=await crypto.subtle.digest("SHA-256",buffer);
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
}
function fourcc(view,offset,text) {
  for (let i=0;i<4;i++) view.setUint8(offset+i,text.charCodeAt(i));
}
export async function renderFixedPublicPreview(source,signal) {
  if (!(source instanceof Blob) || source.size!==PREVIEW_SPEC.sourceBytes) throw Error("FIXED_SOURCE_REQUIRED");
  if (signal?.aborted) throw Error("Cancelled");
  if (await sha256(await source.arrayBuffer())!==PREVIEW_SPEC.sourceSha256) throw Error("SOURCE_DIGEST_MISMATCH");
  const reader=await openPcm16Wav(source,signal);
  const {sampleRate,channels,offsetFrames,frames}=PREVIEW_SPEC;
  if (reader.sampleRate!==sampleRate || reader.numberOfChannels!==channels || reader.length!==240000) throw Error("SOURCE_FORMAT_MISMATCH");
  const dataBytes=frames*channels*2, bytes=new Uint8Array(44+dataBytes), view=new DataView(bytes.buffer);
  fourcc(view,0,"RIFF");view.setUint32(4,36+dataBytes,true);fourcc(view,8,"WAVE");
  fourcc(view,12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);
  view.setUint16(22,channels,true);view.setUint32(24,sampleRate,true);
  view.setUint32(28,sampleRate*channels*2,true);view.setUint16(32,channels*2,true);
  view.setUint16(34,16,true);fourcc(view,36,"data");view.setUint32(40,dataBytes,true);
  for (let start=0;start<frames;start+=PCM_WINDOW_MAX) {
    const count=Math.min(PCM_WINDOW_MAX,frames-start);
    const pcm=await reader.read(offsetFrames+start,count,signal);
    for (let ch=0;ch<channels;ch++) {
      const values=pcm.getChannelData(ch);
      for(let i=0;i<count;i++) view.setInt16(44+((start+i)*channels+ch)*2,Math.round(values[i]*32768),true);
    }
  }
  if (signal?.aborted) throw Error("Cancelled");
  const digest=await sha256(bytes);
  if (signal?.aborted) throw Error("Cancelled");
  return {bytes,receipt:Object.freeze({sourceSha256:PREVIEW_SPEC.sourceSha256,sha256:digest,byteLength:bytes.length,sampleRate,channels,offsetFrames,frames,seconds:frames/sampleRate})};
}
