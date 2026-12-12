import {withWordTimings,selectNarration,withRecordingPauses} from './face-timing.mjs';

const sameRegion=(snapshot,c)=>snapshot.id===c.id&&snapshot.asset===c.asset&&snapshot.ir===c.ir&&
  snapshot.start===c.start&&snapshot.offset===c.offset&&snapshot.duration===c.duration&&snapshot.gain===c.gain;

export function timingTools({context,commit,say}){
  const group=document.createElement('div');group.id='faceTimingTools';
  group.innerHTML=`
    <label>导入口型时间戳 JSON（词级 / 字级）
      <input id="visemeTimingFile" type="file" accept=".json"></label>
    <small>从所选片段起点计秒，替换片段内的口型与强度。示例：[{"text":"妈","start":0.4,"end":1}]</small>
    <button id="faceNarrationSync" type="button">按解说轨停顿收口</button>
    <small>按一条本地录音的音量收口，录音外也闭嘴，不识别文字。调整片段后请重新校准。</small>
    <small role="status"></small>`;
  const input=group.querySelector('input'),button=group.querySelector('button'),status=group.querySelector('[role=status]');
  function notice(message){status.textContent=message;say(message)}
  function selected(audio=false){
    const {actor,clips,assets,blocked,muted}=context();
    if(!actor?.ir?.presenter||blocked)throw Error('请先暂停播放，选择可编辑的角色片段');
    if(!audio)return {actor};
    if(muted.has(5))throw Error('请先取消解说音轨静音');
    const recording=selectNarration(actor,clips);
    return {actor,recording,asset:assets.get(recording.asset)};
  }
  async function apply(audio){
    if(input.disabled)return;
    input.disabled=button.disabled=true;
    try{
      const {actor,recording,asset}=selected(audio),snapshot={...actor},track={...recording};
      let data;
      if(audio){
        const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
        if(!Offline)throw Error('当前浏览器无法分析录音，可改用时间戳');
        if(!asset?.file||!Number.isFinite(asset.el.duration))throw Error('请确认本地解说录音已加载完成');
        if(asset.file.size>32*1024*1024||asset.el.duration>120)
          throw Error('请先将录音截到 120 秒、32 MB 以内再校准');
        notice('正在本机分析解说轨…');
        const bytes=await asset.file.arrayBuffer();
        try{data=await new Offline(1,1,16000).decodeAudioData(bytes)}
        catch{throw Error('无法解码解说录音，请换用 WAV 文件')}
      }else{
        const file=input.files?.[0];if(!file)return;
        if(file.size>200000)throw Error('时间戳文件过大');
        data=JSON.parse(await file.text());
      }
      // An asynchronous read may finish after a trim, undo or project change.
      const current=selected(audio);
      if(current.actor!==actor||!sameRegion(snapshot,actor)||audio&&(
        current.recording!==recording||!sameRegion(track,recording)||current.asset!==asset))
        throw Error('片段已改变，请重新操作');
      commit(actor,audio?withRecordingPauses(actor,recording,data):withWordTimings(actor,data));
      notice(audio?'已按 10 ms 音量窗口校准停顿；字音仍按原口型估算':'已按片段时间戳估算中文口型');
    }catch(e){notice(e.message)}
    finally{input.value='';input.disabled=button.disabled=false}
  }
  input.onchange=()=>apply(false);
  button.onclick=()=>apply(true);
  return group;
}
