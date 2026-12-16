// The screen may be waiting on GLB, font or video decode while the timeline
// changes. Only the revision/time that is still requested can publish pixels.
export function previewStamp(project,revision,model,time,width,height){
 return {project,revision,model,time,width,height};
}
export function previewIsCurrent(stamp,current){
 return stamp.project===current.project&&stamp.revision===current.revision&&stamp.model===current.model&&
  stamp.time===current.time&&stamp.width===current.width&&stamp.height===current.height;
}
