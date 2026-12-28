// Pure interaction rules. Keep transient cursor/gesture state out of saved projects.
import {limits, timecode} from './review-marks.mjs';
import {snapTime} from './core.ts';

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

// Shared drop/snap decision for a shelf insertion, a desktop move or a touch
// move. References (not IDs) distinguish the in-flight clip from its neighbors.
export function timelineDropStart(raw, clips, exclude, {snapping, time, zoom, fps}) {
  if (!snapping) return Math.max(0, raw);
  const edges = [time];
  for (const c of clips) if (c !== exclude) edges.push(c.start, c.start + c.duration);
  return snapTime(raw, edges, 8 / zoom, fps);
}

const liveUnlocked = (clips, clip, locked) => !locked.has(clip.track) && clips.includes(clip);

// Resolve only the exact dragged clip after the editor's destination gate.
// Audio and text may move between their paired rails; other kinds stay put.
export function resolveClipDrop(clips, drag, key, index, locked) {
  const c = drag?.clip;
  if (!c || c.id !== key || !liveUnlocked(clips, c, locked)) return;
  if (c.track !== index && !(c.kind === 'audio' && [5, 6].includes(index)) &&
      !(c.kind === 'text' && [3, 4].includes(index))) return;
  return c;
}

// Recheck the current project, locks and exact no-op threshold at commit.
// History, mark updates, selection and mutation remain one editor transaction.
export function canCommitClipMove(clips, c, at, index, locked, busy) {
  if (busy || locked.has(index) || !liveUnlocked(clips, c, locked)) return false;
  return !(c.track === index && Math.abs(at - c.start) < 1e-9);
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


// Ripple only the selected track. An overlap through the removed interval is
// ambiguous: retain the existing non-ripple Delete instead of shifting it.
export function rippleDeletePlan(clips, original, locked) {
  if (!original || !liveUnlocked(clips, original, locked) ||
      !Number.isFinite(original.start) || !Number.isFinite(original.duration) || original.duration<=0) return null;
  const end=original.start+original.duration, moves=[];
  for(const c of clips){
    if(c===original||c.track!==original.track)continue;
    if(!Number.isFinite(c.start)||!Number.isFinite(c.duration)||c.duration<=0)return null;
    if(c.start<end-1e-8 && c.start+c.duration>original.start+1e-8)return null;
    if(c.start>=end-1e-8)moves.push({clip:c,start:Math.max(original.start,c.start-original.duration)});
  }
  return moves;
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
  if (e.code === 'Space') {
    // Native buttons and disclosures own their Space activation. Timeline
    // clip focus deliberately keeps the established transport shortcut.
    const focusedControl = e.target?.closest?.('button,summary,[role="button"]');
    if (focusedControl && !focusedControl.matches?.('.clip')) return;
    return 'play';
  }
  if (e.key === 'Delete' || e.key === 'Backspace') return 'delete';
  if (key === 's') return 'split';
}
