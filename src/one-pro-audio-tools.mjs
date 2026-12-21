// Voice and Music share the original native audio clip controls. Their one
// panel belongs to the current module lease; it never owns playback, media,
// selection, history, gain values or a second timeline.
export function createOneAudioTools({el,button,proAudio,run}){
 const audioControls=el('section','oneModuleAudio');
 const audioLabel=el('output','oneModuleAudioLevel');
 audioLabel.setAttribute('aria-live','off');
 let active=null,audioTarget=null;
 function refresh(lease){
  if(active!==lease||!audioControls.isConnected)return;
  const {track}=lease;
  audioTarget=proAudio.read(track);
  const value=audioTarget?audioTarget.name+' · '+Math.round(audioTarget.gain*100)+'%':'请在时间轴选择'+(track===5?'旁白':'配乐')+'片段。';
  if(audioLabel.textContent!==value)audioLabel.textContent=value;
  const decDisabled=!audioTarget?.editable||audioTarget.gain<=0;
  const incDisabled=!audioTarget?.editable||audioTarget.gain>=1;
  if(down.disabled!==decDisabled)down.disabled=decDisabled;
  if(up.disabled!==incDisabled)up.disabled=incDisabled;
 }
 const nudge=delta=>run(true,()=>{
  if(!active||!audioTarget||!audioControls.isConnected)return;
  proAudio.nudge(active.track,audioTarget.id,delta);
  refresh(active);
 });
 const down=button('oneModuleAudioDown','音量 −5%',()=>nudge(-.05));
 const up=button('oneModuleAudioUp','音量 +5%',()=>nudge(.05));
 const steps=el('div','oneModuleAudioSteps');steps.append(down,up);
 audioControls.append(el('h4',null,'所选片段音量'),audioLabel,steps);
 return {
  mount(tools,track){
   if(!proAudio)return;
   const lease={track};
   active=lease;audioTarget=null;tools.append(audioControls);refresh(lease);
   return {
    refresh:()=>refresh(lease),
    dispose(){
     if(active!==lease)return;
     active=null;audioTarget=null;down.disabled=true;up.disabled=true;
     audioControls.remove();
    }
   };
  }
 };
}
export function mountOneVoiceTools({add,openGuide,track,tools,audioTools}){
 add('voice-guide','导入或匹配配音',()=>openGuide(5));
 add('voice-gain','定位旁白片段',()=>track(5));
 return audioTools?.mount(tools,5);
}
export function mountOneMusicTools({add,openGuide,track,tools,audioTools}){
 add('music-upload','导入配乐',()=>openGuide(5,'oneGuideMusic'));
 add('music-gain','定位配乐片段',()=>track(6));
 return audioTools?.mount(tools,6);
}
