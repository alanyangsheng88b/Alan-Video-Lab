import {melody, noteHz, beatAt} from './scenarios.mjs';

// The audio clock drives both the performance and the metronome. We never
// synthesize notes at animation-frame speed or construct audio before a tap.
export function createHarp(makeAudio=()=>new (window.AudioContext||window.webkitAudioContext)()){
  let context, origin=0, elapsed=0, tempo=104, next=0, timer, playing=false;
  let revision=0;
  const pattern=melody.map(()=>true), voices=new Set();
  // Keep exact beat boundaries stable when converting tempo back to seconds.
  const beats=()=>playing?Math.round((context.currentTime-origin)*tempo/60*1e9)/1e9:elapsed;
  function kill(voice){
    voice.osc.onended=null;
    voice.osc.stop();voice.osc.disconnect();voice.gain.disconnect();
    voices.delete(voice);
  }
  function pluck(midi,start,step){
    const time=Math.max(start,context.currentTime);
    // Quiet second harmonic with a shorter decay for a rounded, plucked note.
    for(const [mult,volume,decay] of [[1,.12,.44],[2,.033,.21]]){
      const osc=context.createOscillator(), gain=context.createGain();
      const voice={osc,gain,start:time,step};voices.add(voice);
      osc.frequency.value=noteHz(midi)*mult;
      gain.gain.setValueAtTime(.0001,time);
      gain.gain.exponentialRampToValueAtTime(volume,time+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,time+decay);
      osc.connect(gain);gain.connect(context.destination);
      osc.onended=()=>{osc.disconnect();gain.disconnect();voices.delete(voice)};
      osc.start(time);osc.stop(time+decay+.01);
    }
  }
  function schedule(){
    const now=beats();
    // Don't play an accumulated burst after a throttled tab wakes.
    next=Math.max(next,Math.ceil(now-.08));
    while(next<now+.17*tempo/60){
      const {index}=beatAt(next);
      if(pattern[index])pluck(melody[index],origin+next*60/tempo,index);
      next++;
    }
  }
  function retime(){
    if(!playing)return;
    const now=context.currentTime;
    for(const voice of voices)if(voice.start>now)kill(voice);
    next=Math.floor(beats())+1;
    schedule();
  }
  function pause(){
    revision++;
    elapsed=beats();
    playing=false;clearInterval(timer);
    for(const voice of voices)kill(voice);
  }
  return {
    get beat(){return beats()},
    get tempo(){return tempo},
    get playing(){return playing},
    get pattern(){return pattern.slice()},
    async play(){
      if(playing)return;
      const request=++revision;
      context??=makeAudio();
      if(context.state!=='running')await context.resume();
      if(request!==revision)return;
      if(context.state!=='running')throw Error('音频尚未启用');
      origin=context.currentTime-elapsed*60/tempo;
      next=Math.ceil(elapsed);playing=true;schedule();timer=setInterval(schedule,40);
    },
    pause,
    toggle(step){
      if(!Number.isInteger(step)||step<0||step>=pattern.length)throw Error('未知音符');
      pattern[step]=!pattern[step];retime();
    },
    setTempo(value){
      if(!Number.isFinite(value)||value<64||value>144)throw Error('速度超出范围');
      elapsed=beats();tempo=value;
      if(playing)origin=context.currentTime-elapsed*60/tempo;
      retime();
    },
    reset(){pause();pattern.fill(true);elapsed=0;tempo=104},
    dispose(){pause();context?.close().catch(()=>{});context=null}
  };
}
