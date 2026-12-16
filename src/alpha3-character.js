import './alpha3-character.css';
import {openCharacterWorkspace} from './character-studio.js';

// The workspace owns navigation, never a second project, preview engine or
// undo stack. Changes remain in the existing character audition until Apply.
export function openAlpha3Character({onExit} = {}) {
 const session = {};
 openCharacterWorkspace(session);
 const dialog = session.element;
 if (!dialog?.open) return null;
 const back = dialog.querySelector('#characterClose');
 const motion = document.createElement('button');
 motion.type = 'button';
 motion.id = 'a3-character-motion';
 motion.textContent = '动效';
 back.id = 'a3-back';
 back.before(motion);
 let destination = 'editing', fromPop = false;

 const guard = document.createElement('dialog');
 guard.id = 'a3-character-discard';
 guard.setAttribute('aria-labelledby','a3-character-prompt');
 guard.innerHTML = '<form method="dialog"><strong id="a3-character-prompt">放弃人物修改？</strong>' +
  '<p>刚才的调整还没有应用到工程。</p><div><button value="stay" autofocus>继续编辑</button>' +
  '<button value="discard">放弃并离开</button></div></form>';
 dialog.append(guard);
 session.confirmDiscard = (proceed, switching = false) => {
  if (!dialog.open || guard.open) return;
  if (!session.dirty()) return proceed();
  session.suspend(true);
  guard.querySelector('[value=discard]').textContent = switching ? '放弃并切换' : '放弃并离开';
  guard.returnValue = 'stay';
  guard.addEventListener('close', () => {
   if (!dialog.open) return;
   const discard = guard.returnValue === 'discard';
   if (!discard || switching) session.suspend(false);
   if (discard) proceed();
  }, {once:true});
  guard.showModal();
 };
 function requestExit(next = 'editing', options = {}) {
  session.confirmDiscard(() => {
   destination = next;
   fromPop = !!options.fromPop;
   dialog.close();
  });
 }
 back.onclick = () => requestExit();
 motion.onclick = () => requestExit('motion');
 dialog.addEventListener('cancel', event => {
  if (event.target !== dialog) return;
  event.preventDefault();
  requestExit();
 });
 dialog.addEventListener('close', () => {
  onExit?.(destination, {applied:dialog.returnValue === 'applied', fromPop});
 }, {once:true});
 return {element:dialog, requestExit, get dirty(){ return session.dirty() }};
}
