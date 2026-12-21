// Pure interaction rules. Keep transient cursor/gesture state out of saved projects.
import {limits, timecode} from './review-marks.mjs';

export function stepTime(time, frames, fps, duration) {
  // Even after pausing between frames, a step must land on the encoded grid.
  // The right edge is a real transport boundary (Play there means restart).
  const frame = frames < 0 ? Math.ceil(time * fps - 1e-8) : Math.floor(time * fps + 1e-8);
  return Math.min(duration, Math.max(0, (frame + frames) / fps));
}

export function clipPoint(clip, seconds, fps) {
  const [first, last] = limits(clip, fps);
  if (first > last) return clip.start;
  return Math.max(clip.start, Math.min(last, Math.max(first, Math.round(seconds * fps))) / fps);
}

// Pointer coordinates can be rounded to whole CSS pixels by the browser.
export function clipPointerTime(clip, x, origin, zoom, fps, box) {
  const center = clip.start + clip.duration / 2;
  const visualCenter = box.left + box.width / 2;
  const seconds = Math.abs(x - visualCenter) <= 1 ? center : (x - origin) / zoom;
  return clipPoint(clip, seconds, fps);
}

export function fitTimelineZoom(width, duration) {
  // Leave enough trailing space to keep an end-of-project playhead visible.
  return Math.max(1, Math.min(150, (width - 14) / Math.max(1, duration)));
}

export function trimDelta(clip, left, seconds, fps, sourceEnd = Infinity, {snap = true} = {}) {
  const delta = snap ? Math.round(seconds * fps) / fps : seconds;
  const {start, duration, offset} = clip;
  const min = Math.min(.1, duration);
  if (left) return Math.max(-Math.min(start, offset), Math.min(duration - min, delta));
  // Do not reveal non-existent audio or video when extending its out point.
  // A legacy overlong clip remains editable and is not shortened by a tap.
  const room = Number.isFinite(sourceEnd) ? Math.max(0, sourceEnd - offset - duration) : Infinity;
  return Math.min(room, Math.max(min - duration, delta));
}

export function duplicateStart(clips, original) {
  // First free interval on this track. Never cover the following shot or shift it.
  let start = original.start + original.duration;
  const lane = clips.filter(c => c.track === original.track).sort((a, b) => a.start - b.start);
  for (const c of lane) {
    if (c.start >= start + original.duration - 1e-8) break;
    start = Math.max(start, c.start + c.duration);
  }
  return start;
}

function boundTo(note, clip) {
  if (note.clipId !== clip.id || note.track !== clip.track) return false;
  const [lo, hi] = limits(clip, note.fps);
  return note.startFrame >= lo && note.endFrame <= hi;
}

// Carry only feedback that belongs to the same source frames. A range straddling
// a cut remains stale on the left, and cannot authorize an edit of both halves.
export function marksAfterSplit(notes, original, right) {
  return notes.map(note => boundTo(note, original) && note.startFrame >= limits(right, note.fps)[0]
    ? {...note, clipId: right.id} : note);
}
export function marksAfterMove(notes, original, start, track) {
  return notes.map(note => {
    if (!boundTo(note, original)) return note;
    const fps = note.fps;
    const delta = Math.round((start - original.start) * fps);
    const frame = note.frame + delta;
    return {...note, track, frame, time: frame / fps, timecode: timecode(frame, fps),
      startFrame: note.startFrame + delta, endFrame: note.endFrame + delta};
  });
}

export function shortcut(e) {
  if (e.defaultPrevented || e.isComposing || e.altKey || e.target?.isContentEditable ||
      e.target?.closest?.('input,textarea,select,[contenteditable],dialog,[role="dialog"],[role="textbox"],#motionLibraryPro,#faceProStudio,#productionStudio')) return;
  const key = e.key.toLowerCase();
  if (e.metaKey || e.ctrlKey) {
    if (key === 'z') return e.shiftKey ? 'redo' : 'undo';
    if (!e.shiftKey && key === 'y') return 'redo';
    if (!e.shiftKey && key === 'b' && !e.repeat) return 'split';
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (e.target?.closest?.('[role="slider"],[role="tablist"],[role="menu"],[role="tree"]')) return;
    return e.key === 'ArrowRight' ? 'forward' : 'back';
  }
  if (e.repeat || e.shiftKey) return;
  if (e.code === 'Space') return 'play';
  if (e.key === 'Delete' || e.key === 'Backspace') return 'delete';
  if (key === 's') return 'split';
}
