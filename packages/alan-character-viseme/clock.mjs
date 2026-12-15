// One-shot buffer sources share the actor's absolute seconds, not a second
// ticker. Re-arm on scrubs, wraps, tempo changes, or suspended-tab drift.
export function audioClock(context, buffer, sha256, notify=()=>{}){
  let playing, origin, speed, offset, closed=false, failed=false
  function stop(){
    if(!playing)return
    playing.stop()
    playing.disconnect()
    playing=null
  }
  function sync({time,playing:active,speed:rate=1,timeline}){
    if(closed)return
    const clip=timeline?.audio
    if(!active||clip?.sha256!==sha256||time>=clip.offset+clip.duration){
      stop()
      failed=false
      return
    }
    if(failed)return
    const now=context.currentTime
    if(playing && rate===speed && offset===clip.offset && Math.abs((now-origin)*speed-time)<.075)return
    stop()
    if(context.state==='suspended')context.resume().catch(()=>{
      if(!closed){failed=true;stop();notify('浏览器已暂停音频，请点暂停后再播放。',true)}
    })
    speed=rate;offset=clip.offset;origin=now-time/speed
    const relative=time-offset
    playing=context.createBufferSource()
    playing.buffer=buffer
    playing.playbackRate.value=speed
    playing.connect(context.destination)
    playing.start(now+Math.max(0,-relative/speed),Math.max(0,relative))
  }
  function dispose(){
    closed=true;stop()
    void context.close().catch(()=>{})
  }
  return {sync,stop,dispose,sha256}
}
