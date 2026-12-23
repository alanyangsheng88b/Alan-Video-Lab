// Transient transport behavior: no authored project state is changed.
// The viewport may scroll for a mouse wheel, scrollbar, touch pan or selection.
// Any horizontal change not applied by this controller relinquishes follow until Play is pressed again.
export function createTimelinePlayheadFollow(lanes,getWidth){
  let running=false,following=false,lastLeft=0;
  function begin(){running=true;following=true;lastLeft=lanes.scrollLeft}
  function end(){running=false;following=false}
  function advance(head){
    if(!running)begin();
    const left=lanes.scrollLeft;
    if(Math.abs(left-lastLeft)>0.5)following=false;
    lastLeft=left;
    if(!following||!Number.isFinite(head))return;
    const width=getWidth();
    if(!Number.isFinite(width)||width<=0||head>=left&&head<=left+width)return;
    const next=Math.max(0,Math.min(lanes.scrollWidth-lanes.clientWidth,head-width*0.12));
    lanes.scrollLeft=next;
    // Read back browser clamping/rounding; never interpret our own write as a manual scroll.
    lastLeft=lanes.scrollLeft;
  }
  return {begin,end,advance};
}
