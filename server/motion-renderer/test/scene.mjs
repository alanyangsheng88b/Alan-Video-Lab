import {motionTemplate} from '../../../src/alan-motion.mjs';

export function scene(kind = 'type', orientation = 'landscape', duration = 6) {
  return {
    version: 2, title: 'Alan · Native motion', duration, background: '#081326',
    camera: {position:[0,0,4], target:[0,0,0], fov:48},
    objects:[], tracks:[], captions:[], signals:[],
    review: ['本练习为动画演示，并非测量数据。'],
    motion: motionTemplate(kind, orientation, duration)
  };
}
export function clip(ir = scene()) {
  return {
    id:'motion-one', track:2, kind:'scene', name:ir.title,
    scene:'generated', ir, start:0, offset:0, duration:ir.duration
  };
}
