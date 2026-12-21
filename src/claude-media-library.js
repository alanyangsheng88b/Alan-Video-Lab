import './claude-media-library.css';
import {bindMediaInsertCard} from './media-insert-readiness.mjs';

const labels={image:'图片',video:'视频',audio:'音频'};
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el};
const nameKey=text=>text.normalize('NFKC').toLocaleLowerCase();

// Keep #assets and its cards native: specialised workspaces borrow this exact node.
// Only the editor applies the view filter, and file/clip/undo state stays in editor.js.
export function mountClaudeMediaLibrary({host,upload,preview,insert,retry}){
 const controls=node('section');controls.id='claudeMediaControls';
 controls.setAttribute('aria-label','筛选工程本地素材');
 const query=node('input');query.type='search';query.maxLength=180;
 query.placeholder='搜索本地素材';query.setAttribute('aria-label','查找本地素材');
 const kind=node('select');kind.setAttribute('aria-label','本地素材类型');
 for(const [value,label] of [['all','全部类型'],...Object.entries(labels)])kind.append(new Option(label,value));
 const reset=node('button','清除素材筛选');reset.type='button';reset.hidden=true;
 const count=node('small');count.setAttribute('role','status');
 const empty=node('p');empty.id='claudeMediaEmpty';empty.hidden=true;
 controls.append(query,kind,count,reset,empty);
 if(upload?.parentElement===host.parentElement&&host.previousElementSibling?.matches('h3')){
  upload.after(host.previousElementSibling,controls,host);
 }else host.before(controls);
 const cards=new Map();
 function filter(){
  const search=nameKey(query.value.trim()),type=kind.value;
  let shown=0;
  for(const {button,asset,matchName} of cards.values()){
   const visible=(type==='all'||type===asset.kind)&&matchName.includes(search);
   button.toggleAttribute('data-claude-media-excluded',!visible);
   if(visible)shown++;
  }
  const active=!!search||type!=='all';
  reset.hidden=!active;
  count.textContent=shown+' 项本地素材';
  empty.hidden=shown!==0;
  empty.textContent=active?'没有匹配的素材。':'导入本机图片、视频或音频后在这里使用。';
 }
 query.oninput=kind.onchange=filter;
 reset.onclick=()=>{query.value='';kind.value='all';filter();query.focus()};
 function remove(key,view){
  if(view.asset.refreshLibraryThumbnail===view.update)delete view.asset.refreshLibraryThumbnail;
  if(view.asset.refreshInsertCard===view.insertReady)delete view.asset.refreshInsertCard;
  view.button.remove();cards.delete(key);
 }
 return {sync(assets){
  let changed=false;
  for(const [key,view] of cards)if(assets.get(key)!==view.asset){remove(key,view);changed=true}
  let index=0;
  for(const [key,asset] of assets){
   let view=cards.get(key);
   if(!view){
    const button=node('button');button.type='button';button.className='asset';
    button.dataset.claudeAsset=asset.kind;button.draggable=true;
    button.title=asset.file.name;
    button.setAttribute('aria-label',asset.file.name+' · 添加到时间轴');
    const name=node('span',asset.file.name);name.className='claude-media-name';
    const type=node('small',labels[asset.kind]);type.className='claude-media-kind';
    button.append(name,type);
    const update=preview(button,asset);asset.refreshLibraryThumbnail=update;
    const readiness=node('small');readiness.className='claude-media-kind';button.append(readiness);
    const insertReady=bindMediaInsertCard(button,asset,{stateLabel:readiness,insert:()=>insert(key,asset),
     retry:()=>retry?.(key,asset),drag:e=>e.dataTransfer.setData('text/plain','asset:'+key)});
    asset.refreshInsertCard=insertReady;
    view={button,asset,update,insertReady,matchName:nameKey(asset.file.name)};
    cards.set(key,view);changed=true;
   }
   // Unchanged nodes retain focus, decoded thumbnails and drag identity.
   if(host.children[index]!==view.button)host.insertBefore(view.button,host.children[index]??null);
   index++;
  }
  if(changed||!cards.size)filter();
 }};
}
