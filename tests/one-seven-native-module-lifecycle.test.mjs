import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createModuleToolLifecycle} from '../src/one-module-tool-lifecycle.mjs';
import {mountOneCharacterTools} from '../src/one-pro-character-tools.mjs';
import {mountOneScienceTools} from '../src/one-pro-science-tools.mjs';
import {mountOneEditingWorkspace,mountOneEditingMenuTools} from '../src/one-pro-editing-tools.mjs';
import {mountOneMotionTools} from '../src/one-pro-motion-tools.mjs';
import {mountOneThreeTools} from '../src/one-pro-three-tools.mjs';
import {createOneAudioTools,mountOneVoiceTools,mountOneMusicTools} from '../src/one-pro-audio-tools.mjs';

test('one connected tool host switches all seven registered native modules; stale audio and science leases cannot affect other workspaces',()=>{
 const calls=[],readTracks=[],writes=[];
 class Node{
  constructor(tag,id='',text=''){this.tag=tag;this.id=id;this.textContent=text;this.children=[];this.parentNode=null;this.attributes={};this.disabled=false;this.ownerDocument=doc}
  get isConnected(){return this.tag==='root'||!!this.parentNode?.isConnected}
  remove(){if(this.parentNode){const p=this.parentNode;p.children.splice(p.children.indexOf(this),1);this.parentNode=null}}
  append(...nodes){for(const n of nodes){n.remove();n.parentNode=this;this.children.push(n)}}
  before(n){const p=this.parentNode;n.remove();const at=p.children.indexOf(this);p.children.splice(at,0,n);n.parentNode=p}
  replaceWith(n){const p=this.parentNode;n.remove();const at=p.children.indexOf(this);p.children.splice(at,1,n);this.parentNode=null;n.parentNode=p}
  replaceChildren(){for(const n of [...this.children])n.remove()}
  setAttribute(k,v){this.attributes[k]=v}
  getAttribute(k){return this.attributes[k]??null}
  click(){if(!this.disabled)this.onclick?.()}
  find(id){return this.id===id?this:this.children.map(c=>c.find(id)).find(Boolean)}
 }
 const doc={createComment:t=>new Node('comment','',t)};
 const el=(tag,id,text)=>new Node(tag,id,text);
 const button=(id,text,action)=>Object.assign(el('button',id,text),{onclick:action});
 const shared=el('root','shared'),tools=el('section','oneModuleActions'),drawer=el('root','drawer'),library=el('root','library');
 shared.append(tools);
 const science=el('form','scienceModelControls'),before=el('span','before'),after=el('span','after');
 library.append(before,science,after);
 const sceneFormHandler=()=>calls.push('science native input');science.oninput=sceneFormHandler;
 const motion=el('panel','oneProMotion'),three=el('panel','oneThreeTools'),character=el('panel','oneProCharacter');
 const edit=el('panel','oneProEditing'),heading=el('h3','edit-title'),toggle=el('button','timelineToggle');
 drawer.append(edit);edit.append(heading);toggle.setAttribute('aria-expanded','true');
 const input=el('input','oneProMotionText');input.value='未提交 MG 草稿';motion.append(input);
 const axis=el('input','three-x');axis.value='12.5';three.append(axis);
 const refresh={};const wrap=(panel,name)=>({panel,refresh(){refresh[name]=(refresh[name]??0)+1}});
 const project={selected:'scene',time:.5,frame:15,history:2,gain:{5:.5,6:.6}};
 const gains={5:{id:'narration',name:'旁白',gain:.5,editable:true},6:{id:'score',name:'配乐',gain:.6,editable:true}};
 const audioTools=createOneAudioTools({el,button,run:(mutates,action)=>{assert.equal(mutates,true);action()},proAudio:{
  read(track){readTracks.push(track);return gains[track]},
  nudge(track,id,delta){assert.equal(id,gains[track].id);writes.push([track,id,delta]);gains[track].gain+=delta;project.gain[track]+=delta;project.history++}
 }});
 const imp=el('button','import'),search=el('input','search');
 const host={tools,audioTools,motionTools:wrap(motion,'motion'),threeTools:wrap(three,'three'),characterTools:wrap(character,'character'),editorTools:{...wrap(edit,'editing'),heading},
  add(id,label,action,mutates=false){assert.equal(mutates,false);const n=button(id,label,action);tools.append(n);return n},
  by:id=>id==='import'?imp:id==='search'?search:id==='scienceModelControls'?science:null,
  openGuide:(...a)=>calls.push(['guide',...a]),track:n=>calls.push(['locateAudio',n]),
  showMotion:()=>calls.push('motion shelf'),inspect:filter=>{calls.push(['inspect',filter]);return true},
  pop:id=>calls.push(['pop',id]),showLeft:panel=>calls.push(['showLeft',panel?.id??null]),focusInDrawer:n=>calls.push(['focus',n.id]),
  getScience:()=>({previewEsp32Explosion(){calls.push('ESP32 native preview')}}),
  lookup:id=>id==='timelineToggle'?toggle:null,leave:action=>action(),timeline:()=>calls.push('focus timeline'),read:()=>({count:1}),call:id=>calls.push(['command',id])
 };
 const slot=createModuleToolLifecycle();
 function activate(mount){slot.release('module-panel');tools.replaceChildren();assert.equal(slot.mount(mount,host,'module-panel'),true)}
 function ids(){return tools.children.map(n=>n.id)}
 const beforeProject=structuredClone(project);
 activate(mountOneVoiceTools);
 assert.deepEqual(ids(),['voice-guide','voice-gain','oneModuleAudio']);
 const audio=tools.find('oneModuleAudio'),up=audio.find('oneModuleAudioUp'),label=audio.find('oneModuleAudioLevel');
 assert.equal(label.textContent,'旁白 · 50%');assert.equal(readTracks.at(-1),5);
 tools.find('voice-guide').click();tools.find('voice-gain').click();
 assert.deepEqual(calls.slice(-2),[['guide',5],['locateAudio',5]]);
 activate(mountOneMotionTools);
 assert.equal(audio.isConnected,false);assert.equal(up.disabled,true);
 const readCount=readTracks.length;up.onclick();slot.refresh('module-panel');
 assert.equal(readTracks.length,readCount);assert.deepEqual(writes,[]);
 assert.deepEqual(ids(),['motion-shelf','oneProMotion','motion-edit']);
 tools.find('motion-edit').click();assert.deepEqual(calls.at(-1),['inspect',{hasMotion:true}]);
 activate(mountOneMusicTools);
 assert.deepEqual(ids(),['music-upload','music-gain','oneModuleAudio']);assert.equal(tools.find('oneModuleAudio'),audio);
 assert.equal(label.textContent,'配乐 · 60%');assert.equal(readTracks.at(-1),6);assert.equal(up.disabled,false);
 tools.find('music-upload').click();tools.find('music-gain').click();
 assert.deepEqual(calls.slice(-2),[['guide',5,'oneGuideMusic'],['locateAudio',6]]);
 assert.deepEqual(project,beforeProject);
 up.click();assert.deepEqual(writes,[[6,'score',.05]]);assert.equal(label.textContent,'配乐 · 65%');
 const expectedProject=structuredClone(project);
 activate(mountOneScienceTools);
 assert.equal(audio.isConnected,false);assert.equal(science.parentNode,tools);assert.equal(library.children[1].tag,'comment');
 up.onclick();assert.deepEqual(writes,[[6,'score',.05]]);
 tools.find('electronics-esp32-explode').click();assert.equal(calls.at(-1),'ESP32 native preview');
 activate(mountOneThreeTools);
 assert.deepEqual(library.children,[before,science,after]);assert.equal(science.oninput,sceneFormHandler);
 assert.equal(three.parentNode,tools);assert.equal(axis.value,'12.5');
 tools.find('three-inspector').click();assert.deepEqual(calls.at(-1),['inspect',{kind:'scene',generated:true,useObject:true}]);
 activate(mountOneEditingMenuTools);
 assert.equal(three.isConnected,false);
 assert.deepEqual(ids(),['editing-timeline','editing-fit','editing-review']);
 tools.find('editing-fit').click();assert.deepEqual(calls.slice(-2),['focus timeline',['command','fitTimeline']]);
 slot.mount(mountOneEditingWorkspace,host,'editing-panel');
 assert.equal(edit.parentNode,drawer);
 const editCount=refresh.editing;
 slot.release('module-panel');slot.refresh('module-panel');slot.refresh('editing-panel');
 assert.equal(refresh.editing,editCount+1);
 activate(mountOneCharacterTools);
 slot.release('editing-panel');slot.refresh('editing-panel');slot.refresh('module-panel');
 assert.equal(character.parentNode,tools);
 tools.find('character-face').click();assert.deepEqual(calls.at(-1),['pop','openFacePro']);
 activate(mountOneMotionTools);assert.equal(input.parentNode,motion);assert.equal(input.value,'未提交 MG 草稿');
 activate(mountOneVoiceTools);assert.equal(audio.parentNode,tools);assert.equal(label.textContent,'旁白 · 50%');
 assert.equal(up.disabled,false);assert.equal(readTracks.at(-1),5);
 assert.deepEqual(project,expectedProject);
 assert.equal(project.gain[5],beforeProject.gain[5]);assert.equal(project.history,beforeProject.history+1);
 assert.deepEqual(writes,[[6,'score',.05]]);
 const modules=readFileSync(new URL('../src/one-modules.js',import.meta.url),'utf8');
 const workspace=readFileSync(new URL('../src/one-workspace.js',import.meta.url),'utf8');
 for(const id of ['character','electronics','editing','motion','three','voice','music']){
  assert.equal([...modules.matchAll(new RegExp("\\['"+id+"',mountOne\\w+\\]","g"))].length,1,id);
  assert.doesNotMatch(modules,new RegExp("case '"+id+"':"));
 }
 assert.doesNotMatch(workspace,/motionTools\.refresh\(|threeTools\.refresh\(|modules\.refreshAudio\(|characterTools\.refresh\(/);
});
