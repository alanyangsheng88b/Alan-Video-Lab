// The canonical Editing route keeps its one existing panel in the shared
// drawer. Only its activation/refresh is registered; timeline/transport,
// responsive geometry and all actual editor commands remain shell-owned.
export function mountOneEditingWorkspace({lookup,showLeft,focusInDrawer,editorTools}){
 const timeline=lookup('timelineToggle');
 if(timeline?.getAttribute('aria-expanded')==='false')timeline.click();
 showLeft(editorTools.panel);
 editorTools.refresh();focusInDrawer(editorTools.heading);
 return {refresh:()=>editorTools.refresh()};
}
// Existing module-picker presentation (not another Editing workspace).
export function mountOneEditingMenuTools({add,leave,timeline,read,call,pop}){
 add('editing-timeline','返回多轨时间轴',()=>leave(timeline));
 add('editing-fit','适应全片',()=>leave(()=>{timeline();if(read().count)call('fitTimeline')}));
 add('editing-review','画面批注',()=>pop('oneMark'));
}
