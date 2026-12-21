// One source of truth: the same validators, clip clock and PCM spans as Video Lab.
// No DOM, URL resolution, external media, scene scripts or AI are executed here.
import {validateScene} from '../../src/scene-ir.mjs';
import {active, endTime, fadeAt, localTime} from '../../src/core.ts';
import {drawMotion, motionAudio} from '../../src/alan-motion.mjs';
import {renderFrameCount, frameSamples, mixSpan, sampleRate} from '../../src/browser-export-plan.mjs';

export const maxInputBytes = 512 * 1024;
const valid = (condition, message) => { if (!condition) throw Error(message); };
const range = (v, max=60) => Number.isFinite(v) && v >= 0 && v <= max;
const unsupported = 'Motion CPU accepts only 2D motion. Export mixed/3D projects via Video Lab.';
const keys = (obj,names) => valid(obj && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).every(k=>names.includes(k)), 'Unsupported project field');

function motionScene(raw) {
  valid(raw?.version===2 && raw.motion && !raw.presenter && raw.objects?.length===0, unsupported);
  const ir = validateScene(raw);
  valid(!ir.tracks.length && !ir.captions.length && !ir.signals.length && !ir.labels.length &&
    !ir.operators.length && !ir.cad && !ir.cinema && !ir.ik && !ir.physics && !ir.electrical, unsupported);
  return ir;
}

export function normalizeProject(raw) {
  let wrapper = raw;
  if (!Array.isArray(raw?.clips)) {
    const ir = motionScene(raw);
    wrapper = {
      ratio:ir.motion.orientation==='portrait'?'9:16':'16:9',
      clips:[{track:2, kind:'scene', scene:'generated', start:0, offset:0, duration:ir.duration, ir}]
    };
  }
  valid(wrapper.motionProjectVersion===undefined || wrapper.motionProjectVersion===1, 'Unsupported motion version');
  keys(wrapper, ['motionProjectVersion','clips','fps','ratio','muted','locked','assets','annotations']);
  const {clips:items, fps=30, ratio, muted=[], assets=[]} = wrapper;
  const sizes={'16:9':[1920,1080],'9:16':[1080,1920],'1:1':[1080,1080],'4:3':[1440,1080]};
  valid(typeof ratio==='string' && Object.hasOwn(sizes,ratio) && [30,60].includes(fps), 'Invalid ratio or frame rate');
  valid(items.length>0 && items.length<=16 && Array.isArray(assets) && !assets.length, unsupported);
  valid(Array.isArray(muted) && !muted.includes(2), 'Motion track is muted');
  let cost=0, synthesis=0;
  const clips = items.map(c=>{
    valid(c?.kind==='scene' && c.track===2 && c.scene==='generated', unsupported);
    keys(c,['id','track','name','kind','scene','start','offset','duration','ir','fadeIn','fadeOut','gain']);
    const {start, offset, duration, fadeIn=0, fadeOut=0, gain=1} = c;
    const ir = motionScene(c.ir);
    valid([start,offset,duration,fadeIn,fadeOut].every(v=>range(v)) && duration>=1/fps &&
      offset+duration<=ir.duration+1e-8 && start+duration<=60 && range(gain,1), 'Invalid clip range');
    synthesis += ir.duration*ir.motion.layers.length;
    cost += renderFrameCount(duration,fps) * Math.max(1,ir.motion.layers.length);
    return {start,offset,duration,fadeIn,fadeOut,gain,ir};
  });
  valid(cost<=28_800 && synthesis<=960, 'Scene exceeds local work budget');
  const duration=endTime(clips);
  const [width,height] = sizes[ratio];
  return {width,height,fps,frames:renderFrameCount(duration,fps),duration,clips};
}

export function soundtrack({clips,duration,fps}) {
  const mix = new Float32Array(frameSamples(duration,fps));
  for (const c of clips) {
    const pcm = motionAudio(c.ir.motion,c.ir.duration,sampleRate);
    const span = mixSpan(c,pcm.length,mix.length);
    for(let i=0;i<span.length;i++)mix[i+span.start]+=span.gain*pcm[span.offset+i];
  }
  for(let i=0;i<mix.length;i++) {
    if (!Number.isFinite(mix[i])) throw Error('Invalid motion sample');
    mix[i] = Math.max(-1,Math.min(1,mix[i]));
  }
  return mix;
}

export function drawFrame(ctx, {clips,frames,width,height,fps}, frame) {
  valid(Number.isInteger(frame) && frame>=0 && frame<frames, 'Frame out of range');
  const t=frame/fps;
  ctx.globalAlpha=1;
  ctx.fillStyle='#081326';
  ctx.fillRect(0,0,width,height);
  for (const clip of clips) {
    if (!active(clip,t)) continue;
    ctx.save();
    try {
      ctx.globalAlpha=fadeAt(t-clip.start,clip.duration,clip.fadeIn,clip.fadeOut);
      drawMotion(ctx,clip.ir.motion,localTime(clip,t),width,height);
    } finally { ctx.restore(); }
  }
}
