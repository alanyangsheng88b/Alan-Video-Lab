import test from 'node:test';
import assert from 'node:assert/strict';
import {EDITOR_MODULES} from '../src/editor-contract.mjs';
import {createModuleToolLifecycle} from '../src/one-module-tool-lifecycle.mjs';
import {createOneAudioTools,mountOneVoiceTools,mountOneMusicTools} from '../src/one-pro-audio-tools.mjs';

function fixture(){
 // Lightweight DOM ownership seam; native browser playback and gain
 // persistence remain covered by one-native-audio-gain.spec.ts.
 class Node {
  constructor(tag,id,label){this.tag=tag;this.id=id;this.textContent=label??'';this.children=[];this.parentNode=null;this.attributes={};this.disabled=false}
  get isConnected(){return this.tag==='root'||!!this.parentNode?.isConnected}
  remove(){if(this.parentNode){const p=this.parentNode;p.children.splice(p.children.indexOf(this),1);this.parentNode=null}}
  append(...nodes){for(const n of nodes){n.remove();n.parentNode=this;this.children.push(n)}}
  replaceChildren(){for(const n of [...this.children])n.remove()}
  setAttribute(k,v){this.attributes[k]=v}
  click(){if(!this.disabled)this.onclick?.()}
  find(id){return this.id===id?this:this.children.map(c=>c.find(id)).find(Boolean)}
 }
 const root=new Node('root'),tools=new Node('section','oneModuleActions');root.append(tools);
 const events=[],errors=[],commands=[];
 const clips={voice:{id:'v',track:5,name:'旁白.wav',gain:1},music:{id:'m',track:6,name:'配乐.wav',gain:.16}};
 let selected=clips.voice,locked=false,busy=false,pending=false,numReads=0;
 const el=(tag,id,label)=>new Node(tag,id,label);
 const button=(id,label,action)=>{const b=el('button',id,label);b.onclick=action;return b};
 const proAudio={
  read(track){numReads++;return selected?.track===track?{...selected,editable:!locked&&!busy&&!pending}:null},
  nudge(track,id,delta){
   if(selected?.id!==id||selected.track!==track||locked||busy||pending)throw Error('native rejected stale/locked/busy selection');
   commands.push([track,id,delta]);selected.gain=Math.max(0,Math.min(1,Math.round((selected.gain+delta)*100)/100));
  }
 };
 const run=(mutates,action)=>{try{if(mutates&&(busy||pending))throw Error('shell guarded busy/pending');action()}catch(e){errors.push(e.message)}};
 const audioTools=createOneAudioTools({el,button,proAudio,run});
 const host={tools,audioTools,openGuide:(...args)=>events.push(['guide',...args]),track:n=>events.push(['track',n]),
  add(id,label,action,mutates=false){const b=button(id,label,()=>run(mutates,action));tools.append(b);return b}};
 const slot=createModuleToolLifecycle();
 function mount(fn){slot.release('module-panel');tools.replaceChildren();assert(slot.mount(fn,host,'module-panel'))}
 return {clips,commands,events,errors,tools,slot,host,mount,reads:()=>numReads,select:which=>{selected=clips[which]??null},
  setFlags(flags){({locked=false,busy=false,pending=false}=flags)},find:id=>tools.find(id),refresh:()=>slot.refresh('module-panel')};
}

test('voice/music register original guide and selection routes and share one native gain control through lifecycle',()=>{
 const x=fixture();
 for(const id of ['voice','music'])assert.equal(EDITOR_MODULES.filter(m=>m.id===id).length,1);
 x.mount(mountOneVoiceTools);
 const panel=x.find('oneModuleAudio'),down=x.find('oneModuleAudioDown'),up=x.find('oneModuleAudioUp'),level=x.find('oneModuleAudioLevel');
 assert.deepEqual(x.tools.children.map(n=>n.id),['voice-guide','voice-gain','oneModuleAudio']);
 x.find('voice-guide').click();x.find('voice-gain').click();
 assert.deepEqual(x.events,[['guide',5],['track',5]]);assert.match(level.textContent,/100%/);assert(up.disabled);
 down.click();assert.equal(x.clips.voice.gain,.95);assert.match(level.textContent,/95%/);assert.deepEqual(x.commands,[[5,'v',-.05]]);
 // Switching module does not select or mutate an audio clip.
 x.mount(mountOneMusicTools);assert.equal(x.find('oneModuleAudio'),panel);assert.equal(x.find('oneModuleAudioDown'),down);
 assert.deepEqual(x.tools.children.map(n=>n.id),['music-upload','music-gain','oneModuleAudio']);
 assert.match(level.textContent,/选择配乐/);assert(down.disabled&&up.disabled);
 x.find('music-upload').click();x.find('music-gain').click();assert.deepEqual(x.events.slice(-2),[['guide',5,'oneGuideMusic'],['track',6]]);
 x.select('music');x.refresh();assert.match(level.textContent,/16%/);up.click();assert.equal(x.clips.music.gain,.21);assert.equal(x.clips.voice.gain,.95);
 x.mount(mountOneVoiceTools);assert.match(level.textContent,/选择旁白/);assert(down.disabled&&up.disabled);
 x.select('voice');x.refresh();assert.match(level.textContent,/95%/);assert.equal(x.commands.length,2);
 // Native command parameters still identify track and exact selected clip.
 assert.deepEqual(x.commands,[[5,'v',-.05],[6,'m',.05]]);
});

test('audio controls disable on missing/locked/busy/pending or endpoint; stale selection and teardown cannot mutate',()=>{
 const x=fixture();x.mount(mountOneVoiceTools);
 const down=x.find('oneModuleAudioDown'),up=x.find('oneModuleAudioUp');
 for(const flags of [{locked:true},{busy:true},{pending:true}]){
  x.setFlags(flags);x.refresh();assert(down.disabled&&up.disabled);down.click();up.click();assert.equal(x.commands.length,0);
 }
 x.setFlags({});x.select('none');x.refresh();assert(down.disabled&&up.disabled);
 x.select('voice');x.clips.voice.gain=0;x.refresh();assert(down.disabled&&!up.disabled);
 x.clips.voice.gain=1;x.refresh();assert(!down.disabled&&up.disabled);
 // Native adapter still owns stale selected-clip rejection, even before refresh.
 x.select('music');down.click();assert.equal(x.commands.length,0);assert.match(x.errors.at(-1),/stale/);
 x.select('voice');x.refresh();
 x.slot.release('module-panel');assert.equal(x.find('oneModuleAudio'),undefined);assert(down.disabled&&up.disabled);
 const count=x.reads();x.slot.refresh('module-panel');down.onclick();assert.equal(x.reads(),count);assert.equal(x.commands.length,0);
 // A separate incoming owner cannot be affected by a delayed hidden module observer.
 let refreshes=0;x.slot.mount(()=>({refresh(){refreshes++}}),{},'other-panel');
 x.slot.release('module-panel');x.slot.refresh('other-panel');assert.equal(refreshes,1);
});

test('native audio callback retained by a stale lease cannot refresh or dispose a new module',()=>{
 const x=fixture();
 const first=mountOneVoiceTools(x.host);x.select('music');const second=mountOneMusicTools(x.host);
 const count=x.reads();first.refresh();first.dispose();assert.equal(x.reads(),count);assert.match(x.find('oneModuleAudioLevel').textContent,/16%/);
 second.refresh();assert.equal(x.reads(),count+1);second.dispose();assert.equal(x.find('oneModuleAudio'),undefined);
});
