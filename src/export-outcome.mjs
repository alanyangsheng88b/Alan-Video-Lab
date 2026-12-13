// Lightweight export receipt for the guided editor. The native exporter
// calls this only after obtaining a nonempty, encoded Blob. A click, codec
// probe or offered fallback is never recorded as a completed export.
const profiles={mp4:{video:['avc'],audio:['aac']},webm:{video:['vp9','vp8'],audio:['opus']}};

export function exportReceipt({format,video,audio}={},bytes){
 if(!Object.hasOwn(profiles,format)||!Number.isSafeInteger(bytes)||bytes<=0)
  throw Error('没有可用的视频导出文件');
 const p=profiles[format];
 if(!p.video.includes(video)||(audio!==null&&!p.audio.includes(audio)))
  throw Error('导出格式和编码不一致');
 return Object.freeze({stage:'complete',format,video,audio,bytes});
}
