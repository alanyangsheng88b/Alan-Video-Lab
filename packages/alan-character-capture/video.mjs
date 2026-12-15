// Local-only video source. Public times are seconds on the media presentation
// timeline, not frame numbers, audio ticks or wall-clock times.
import { BlobSource, EncodedPacketSink, Input, MP4, QTFF, WEBM, VideoSampleSink } from 'mediabunny'

const CACHE = 4 * 1024 * 1024
const metadataOnly = { metadataOnly:true }
const clamp = (n,lo,hi) => Math.max(lo, Math.min(hi,n))
const mediaError = () => new Error('无法解码本地视频，请检查文件或换用此浏览器支持的 MP4、MOV 或 WebM 编码。')
const ensureOpen = s => { if(!s || s.disposed) throw new Error('视频已关闭，请重新选择文件。') }
const decoders = new WeakMap()

export function captureWindow(duration, {start=0,end=duration,fps=15,maxWidth=960}={}) {
  if(![duration,start,end,fps,maxWidth].every(Number.isFinite) ||
    start<0 || start>=end || end>duration+1e-6 || fps<.1 || fps>120 ||
    maxWidth<16 || maxWidth>4096) throw new RangeError('视频裁剪区间、采样率或分析尺寸超出范围。')
  return {start,end:Math.min(duration,end),fps,maxWidth:Math.floor(maxWidth)}
}

// Pick the first observed picture crossing a sample boundary. Never fill a gap
// with duplicates. Tiny tolerances allow for 1 ms Matroska timestamp rounding.
export function frameSampler({start,end,fps}) {
  let last = -Infinity, next = start
  return time => {
    if (!Number.isFinite(time) || time<start-1e-7 || time>=end ||
        time<=last || time+0.00051<next) return false
    last = time
    next = start+(Math.floor((time-start+0.00051)*fps)+1)/fps
    return true
  }
}

function mediaEvent(video, name, signal, change) {
  signal?.throwIfAborted()
  return new Promise((resolve,reject)=>{
    function done(error) {
      clearTimeout(timer)
      video.removeEventListener(name,ready)
      video.removeEventListener('error',fail)
      signal?.removeEventListener('abort',abort)
      if(error) reject(error); else resolve()
    }
    const ready=()=>done()
    const abort=()=>done(signal.reason)
    const fail=()=>done(mediaError())
    const timer=setTimeout(()=>done(new Error('本地视频解码超时，请缩短片段或重试。')),20000)
    signal?.addEventListener('abort',abort,{once:true})
    video.addEventListener(name,ready,{once:true})
    video.addEventListener('error',fail,{once:true})
    try { change?.() } catch(e){ done(e) }
  })
}

/** One owned, revocable local source per file. Never pass a URL or a playlist.
 * source.fps is an estimate over the first 120 packets, never a time base.
 * Presentation timestamps retain edit lists and the video/audio offset. */
export async function openVideo(file, {video,signal}={}) {
  signal?.throwIfAborted()
  if (!(file instanceof Blob) || !file.size) throw new TypeError('请选择有效的本地视频文件。')
  video ??= document.createElement('video')
  const input = new Input({ source:new BlobSource(file,{maxCacheSize:CACHE}), formats:[MP4,QTFF,WEBM] })
  let url
  const dispose = () => {
    if (source.disposed) return
    source.disposed=true
    decoders.delete(source)
    input.dispose()
    if(url && video.getAttribute('src')===url) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    if(url) URL.revokeObjectURL(url)
  }
  const source={file, video, id:crypto.randomUUID(), name:file.name || '本地视频', disposed:false, dispose}
  try {
    const track = await input.getPrimaryVideoTrack()
    signal?.throwIfAborted()
    if(!track) throw mediaError()
    const audio=await input.getPrimaryAudioTrack()
    const [codec,videoStart,audioStart,stats,webCodecs] = await Promise.all([
      track.getCodecParameterString().catch(()=>null),track.getFirstTimestampOrNull(),
      audio?.getFirstTimestampOrNull().catch(()=>null) ?? null,
      track.computePacketStats(120, metadataOnly).catch(()=>null),
      typeof VideoDecoder!=='undefined' && track.canDecode().catch(()=>false)
    ])
    signal?.throwIfAborted()
    if(videoStart===null) throw mediaError()
    url=URL.createObjectURL(file)
    video.muted=true
    video.playsInline=true
    video.preload='auto'
    await mediaEvent(video,'loadedmetadata',signal,()=>{video.src=url;video.load()})
    const duration=Number.isFinite(video.duration) ? video.duration : await input.computeDuration()
    if(!Number.isFinite(duration) || duration<=0 || !video.videoWidth || !video.videoHeight) throw mediaError()
    const rate=stats?.averagePacketRate
    Object.assign(source,{
      url, duration, width:video.videoWidth, height:video.videoHeight,
      fps:Number.isFinite(rate) && rate>0 ? rate : null, fpsSamples:stats?.packetCount ?? 0,
      codec:codec || await track.getCodec() || '未知', videoStart, audioStart,
      avOffset:audioStart==null ? null : videoStart-audioStart,
      timing:webCodecs ? 'webcodecs-pts' : 'native-pts', cacheBytes:CACHE
    })
    signal?.throwIfAborted()
    decoders.set(source,{track,packets:new EncodedPacketSink(track)})
    return source
  } catch(e) {
    dispose()
    signal?.throwIfAborted()
    if(e instanceof Error && /视频/.test(e.message)) throw e
    throw mediaError()
  }
}

/** Pause and move the displayed video to a time on its original media clock. */
export async function seekVideo(source,time,{signal}={}) {
  ensureOpen(source)
  signal?.throwIfAborted()
  if(!Number.isFinite(time)) throw new RangeError('视频定位时间无效。')
  const v=source.video
  v.pause()
  const target=clamp(time,0,source.duration)
  if (v.readyState<2 || v.seeking || Math.abs(v.currentTime-target)>1e-7)
    await mediaEvent(v,'seeked',signal,()=>{v.currentTime=target})
  ensureOpen(source)
  return v.currentTime
}

// Decoding order can be different from presentation order (notably B-frames).
// getNextPacket() would be wrong here. Seek the first transition in PTS instead.
export async function adjacentTimestamp(sink,time,direction,duration,signal) {
  const at=async t=>{
    signal?.throwIfAborted()
    return (await sink.getPacket(t,metadataOnly))?.timestamp ?? null
  }
  // Chromium truncates e.g. 1/15s to .066666; compensate only for
  // microsecond conversion loss, never by rounding to a nominal frame.
  const now=await at(time+2e-6)
  if (now===null) return direction<0 ? 0 : Math.max(0,(await sink.getFirstPacket(metadataOnly))?.timestamp ?? 0)
  if (direction<0) return Math.max(0,await at(now-1e-6) ?? now)
  let lo=now, hi=Math.min(duration,now+1/30)
  let next=await at(hi)
  while((next===null || next<=now) && hi<duration){
    lo=hi
    hi=Math.min(duration, now+2*(hi-now))
    next=await at(hi)
  }
  if(next===null || next<=now) return now
  // If next's predecessor is now, there's no intermediate packet.
  const previous=await at(next-1e-6)
  if(previous!==null && previous>now) return firstBetween(at,now,lo,Math.min(previous,next))
  return next
}
async function firstBetween(at,now,lo,hi) {
  let answer=hi
  for(let i=0;i<48 && hi-lo>1e-7;i++) {
    const mid=(lo+hi)/2, stamp=await at(mid)
    if(stamp===null || stamp<=now) lo=mid
    else { hi=mid;answer=stamp }
  }
  return answer
}

export async function stepVideo(source,direction=1,{signal}={}) {
  ensureOpen(source)
  source.video.pause()
  const stamp=await adjacentTimestamp(decoders.get(source).packets,source.video.currentTime,direction,source.duration,signal)
  await seekVideo(source,stamp,{signal})
  return stamp
}

// A native seek can legally present an earlier B-frame, particularly at a VFR
// transition. Read the actual decoded picture's timestamp. If the browser has
// neither PTS API, do not misrepresent a requested seek time as a measurement.
async function nativePicture(source,target,context,signal) {
  const video=source.video
  const {width,height}=context.canvas
  if(typeof VideoFrame==='function') {
    await seekVideo(source,target,{signal})
    const frame=new VideoFrame(video)
    try {
      context.drawImage(frame,0,0,width,height)
      return frame.timestamp/1e6
    } finally { frame.close() }
  }
  if(!video.requestVideoFrameCallback) throw new Error('请使用支持原始视频帧时间戳的新版浏览器。')
  let timer,id
  try {
    const presented=new Promise(resolve=>{
      id=video.requestVideoFrameCallback((_,data)=>resolve(data.mediaTime))
      timer=setTimeout(()=>resolve(null),400)
    })
    await seekVideo(source,target,{signal})
    const t=await presented
    signal?.throwIfAborted()
    if(t!==null) context.drawImage(video,0,0,width,height)
    return t
  } finally {
    clearTimeout(timer)
    video.cancelVideoFrameCallback(id)
  }
}

async function* packetFrames(source,{start,end,fps},signal,context) {
  const {packets}=decoders.get(source)
  let lastQuery=-Infinity, lastTime=-Infinity
  for (let i=0;start+i/fps<end;i++) {
    ensureOpen(source)
    signal?.throwIfAborted()
    const query=start+i/fps
    const packet=await packets.getPacket(query,metadataOnly)
    if(!packet || packet.timestamp<start-1e-7 || packet.timestamp>=end || packet.timestamp<=lastQuery) continue
    lastQuery=packet.timestamp
    const target=Math.min(end,lastQuery+Math.min(.0001,packet.duration/4))
    const t=await nativePicture(source,target,context,signal)
    if(!Number.isFinite(t) || t<start || t>=end || t<=lastTime) continue
    lastTime=t
    yield t
  }
}

async function* decodedFrames(source,range,signal,context) {
  const samples=new VideoSampleSink(decoders.get(source).track)
  const pick=frameSampler(range)
  const {width,height}=context.canvas
  for await (const sample of samples.samples(range.start,range.end)) {
    const t=sample.timestamp
    try {
      ensureOpen(source)
      signal?.throwIfAborted()
      if(!pick(t)) continue
      sample.draw(context,0,0,width,height)
    } finally { sample.close() }
    yield t
  }
}

/** Sequential local decode. The returned image is valid only until next();
 * consume it before requesting another image. No raw frame array or upload. */
export async function* sampleVideo(source,options={}) {
  ensureOpen(source)
  const {signal}=options
  signal?.throwIfAborted()
  const range=captureWindow(source.duration,options)
  const image=document.createElement('canvas')
  const scale=Math.min(1,range.maxWidth/Math.max(source.width,source.height))
  image.width=Math.max(1,Math.round(source.width*scale))
  image.height=Math.max(1,Math.round(source.height*scale))
  const context=image.getContext('2d',{alpha:false,willReadFrequently:true})
  if(!context) throw new Error('无法创建视频采样画布。')
  source.video.pause()
  const frames=source.timing==='webcodecs-pts'?decodedFrames:packetFrames
  // Some WebM writers leave the last block duration unset: final PTS equals
  // media duration. Include that packet only at EOF, never past a cut boundary.
  const decodeRange=range.end===source.duration ? {...range,end:range.end+1e-7} : range
  let index=0
  try {
    for await(const time of frames(source,decodeRange,signal,context)) {
      signal?.throwIfAborted()
      const progress=clamp((time-range.start)/(range.end-range.start),0,1)
      yield {time,timestampMs:time*1000,image,index:index++,progress,timing:source.timing}
      signal?.throwIfAborted()
    }
    if(!index) throw new Error('所选时间段没有可解码的视频帧，请扩大裁剪范围。')
  } finally {
    image.width=image.height=1
  }
}
