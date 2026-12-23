import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Input,BufferSource,ALL_FORMATS} from 'mediabunny';
// One-second generated color frame and 660Hz sine wave, 64x64 VP8+Opus.
// ffmpeg lavfi color=c=blue:s=64x64:r=30:d=1 & sine=frequency=660:sample_rate=48000:duration=1.
// No existing user assets or network access are needed.
const sound=Buffer.from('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','base64');
const silent=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAATCEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggElTbuMU6uEHFO7a1OsggSs7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjIuMTIuMTAyV0GNTGF2ZjYyLjEyLjEwMkSJiECPQAAAAAAAFlSua8iuAQAAAAAAAD/XgQFzxYh/yRI8l8j3gJyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhAH8oFXgkLCBQLqBQJqBAlWwhFW5gQESVMNn/HNzoGPAgGfImkWjh0VOQ09ERVJEh41MYXZmNjIuMTIuMTAyc3PWY8CLY8WIf8kSPJfI94BnyKFFo4dFTkNPREVSRIeUTGF2YzYyLjI4LjEwMiBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1QwDngQCjw4EAAICQAwCdASpAAEAAAEcIhYWIhYSIAgICdaoD+AIG6EFcMdITAFVYAP7/TRL//FhX8WFfxYV/8WFf/PzO7cX85gCjloEAIQDRAQABEBAAGAAYWC/0AAiOgACjloEAQwDRAQABEBAAGAAYWC/0AAiOgACjloEAZADRAQABEBAAGAAYWC/0AAiOgACjloEAhQDRAQABEBAAGAAYWC/0AAiOgACjloEApwDRAQABEBAAGAAYWC/0AAiOgACjloEAyADRAQABEBAAGAAYWC/0AAiOgACjloEA6QDRAQABEBAUYABhYL/QACI6AACjloEBCwDRAQABEBAAGAAYWC/0AAiOgACjloEBLADRAQABEBAAGAAYWC/0AAiOgACjloEBTQDRAQABEBAAGAAYWC/0AAiOgACjloEBbwDRAQABEBAAGAAYWC/0AAiOgACjloEBkADRAQABEBAAGAAYWC/0AAiOgACjloEBsQDRAQABEBAAGAAYWC/0AAiOgACjloEB0wDRAQABEBAAGAAYWC/0AAiOgACjloEB9ADRAQABEBAAGAAYWC/0AAiOgACjloECFQDRAQABEBAAGAAYWC/0AAiOgACjloECNwDRAQABEBAAGAAYWC/0AAiOgACjloECWADRAQABEBAUYABhYL/QACI6AACjloECeQDRAQABEBAAGAAYWC/0AAiOgACjloECmwDRAQABEBAAGAAYWC/0AAiOgACjloECvADRAQABEBAAGAAYWC/0AAiOgACjloEC3QDRAQABEBAAGAAYWC/0AAiOgACjloEC/wDRAQABEBAAGAAYWC/0AAiOgACjloEDIADRAQABEBAAGAAYWC/0AAiOgACjloEDQQDRAQABEBAAGAAYWC/0AAiOgACjloEDYwDRAQABEBAAGAAYWC/0AAiOgACjloEDhADRAQABEBAAGAAYWC/0AAiOgACjloEDpQDRAQABEBAAGAAYWC/0AAiOgACjloEDxwDRAQABEBAUYABhYL/QACI6AAAcU7trkbuPs4EAt4r3gQHxggGm8IED','base64');

test('native imported video source sound reaches preview/export, persists, and legacy absence stays silent',async({page:p,browserName})=>{
 test.setTimeout(120000);
 test.skip(browserName!=='chromium','Requires browser WebCodecs VP9/Opus paths');
 await p.setViewportSize({width:1440,height:900});
 await p.addInitScript(()=>{
  const play=HTMLMediaElement.prototype.play;
  (window as any).__sourceVideoPlaying=[];
  HTMLMediaElement.prototype.play=function(this:HTMLMediaElement){
   if(this instanceof HTMLVideoElement)this.addEventListener('playing',()=>{
    (window as any).__sourceVideoPlaying.push({muted:this.muted,gain:this.volume,state:this.readyState});
   },{once:true});
   return play.call(this);
  };
 });
 await p.goto('/?studio=editor');
 const track=p.locator('.lane[data-track="0"] .clip');
 const toggle=p.locator('#properties [data-param=sourceAudio]');
 const gain=p.locator('#properties [data-param=gain]');
 async function openProperties(){
  await track.click();
  if(await p.locator('#oneProperties').getAttribute('aria-expanded')!=='true')await p.locator('#oneProperties').click();
  await expect(toggle).toBeVisible();
 }
 const payload={name:'synthetic.webm',mimeType:'video/webm',buffer:sound};
 await p.locator('#file').setInputFiles(payload);
 const card=p.getByRole('button',{name:'synthetic.webm · 添加到时间轴',exact:true});
 await expect(card).toBeEnabled();await card.click();await expect(track).toHaveCount(1);
 await openProperties();
 await expect(toggle).toBeChecked();
 await gain.evaluate(el=>{(el as HTMLInputElement).value='0.4';el.dispatchEvent(new Event('change',{bubbles:true}))});
 await expect(gain).toHaveValue('0.4');
 // Save and reopen with loaded media in the same browser.
 await p.locator('#save').evaluate(el=>(el as HTMLButtonElement).click());
 await expect(p.locator('#notice')).toContainText('已保存');
 await p.reload();await openProperties();
 await expect(toggle).toBeChecked();await expect(gain).toHaveValue('0.4');
 await p.locator('#play').click();
 await p.waitForFunction(()=>(window as any).__sourceVideoPlaying.some((x:any)=>!x.muted&&Math.abs(x.gain-.4)<1e-6&&x.state>=2));
 if((await p.locator('#play').textContent())?.includes('暂停'))await p.locator('#play').click();
 async function render(){
  const out=p.waitForEvent('download',{timeout:45000});
  await p.evaluate(async()=>{
   const api=(window as any).alanEditor.production;
   await api.render({revision:api.describe().revision,format:'webm',quality:720});
  });
  const file=await (await out).path();expect(file).toBeTruthy();
  const bytes=await readFile(file!);
  const input=new Input({source:new BufferSource(bytes),formats:ALL_FORMATS});
  try{
   const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
   expect(video).toBeTruthy();expect(await input.computeDuration()).toBeGreaterThan(.95);
   if(!audio)return {audio:false,peak:0};
   const peak=await p.evaluate(async(base64)=>{
    const audio=new OfflineAudioContext(1,1,8000);
    const raw=Uint8Array.from(atob(base64),x=>x.charCodeAt(0));
    const decoded=await audio.decodeAudioData(raw.buffer);
    return decoded.getChannelData(0).reduce((n,x)=>Math.max(n,Math.abs(x)),0);
   },bytes.toString('base64'));
   return {audio:true,peak};
  }finally{input.dispose()}
 }
 const enabled=await render();expect(enabled.audio).toBe(true);expect(enabled.peak).toBeGreaterThan(.005);expect(enabled.peak).toBeLessThan(.15);
 await openProperties();await toggle.uncheck();await expect(toggle).not.toBeChecked();
 expect(await render()).toEqual({audio:false,peak:0});
 // Simulate an old portable project: absent sourceAudio deliberately remains absent.
 const key='legacy-video';
 async function reopen(bytes:Buffer,sourceAudio?:boolean){
  const c={id:'reopened-clip',track:0,kind:'video',asset:key,name:'旧视频',start:0,duration:1,offset:0,gain:.4,...(sourceAudio===undefined?{}:{sourceAudio})};
  const raw={projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,clips:[c],
   mediaRefs:[{key,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),type:'video/webm',name:'synthetic.webm'}]};
  await p.locator('#jsonFile').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(raw))});
  await expect(p.locator('#notice')).toContainText('按指纹找回');
  await p.locator('#projectMediaFiles').setInputFiles({name:'synthetic.webm',mimeType:'video/webm',buffer:bytes});
  await expect(p.locator('#notice')).toContainText('重连 1');
  await openProperties();
 }
 await reopen(sound);await expect(toggle).not.toBeChecked();expect(await render()).toEqual({audio:false,peak:0});
 await reopen(silent,true);await expect(toggle).toBeChecked();expect(await render()).toEqual({audio:false,peak:0});
});
