import {canSplit} from './core';
import './timeline-ui.css';

const by = id => document.getElementById(id);
const shortcuts = {
  undo:['Control+Z Meta+Z','撤销上一步 · Ctrl / ⌘ Z'],
  redo:['Control+Shift+Z Meta+Shift+Z Control+Y','重做 · Ctrl / ⌘ ⇧ Z'],
  split:['S Control+B Meta+B','在播放头处分割 · S'],
  delete:['Delete Backspace','删除选中片段，不移动后续片段'],
  duplicate:['','复制到本轨下一个空位'],
  play:['Space','播放 / 暂停 · 空格'],
  back:['ArrowLeft Shift+ArrowLeft','上一帧 · ←，按住 Shift 后退 1 秒'],
  forward:['ArrowRight Shift+ArrowRight','下一帧 · →，按住 Shift 前进 1 秒']
};

export function labelClip(button, clip, selected, locked, retained=false) {
  button.dataset.clipId = clip.id;
  button.setAttribute('aria-pressed', String(selected));
  const timing = clip.start.toFixed(2)+' – '+(clip.start+clip.duration).toFixed(2)+' 秒';
  const tips = [clip.text || clip.name, timing, button.title];
  if (clip.track === 4 && typeof clip.text === 'string' && clip.text.trim() && by('app').dataset.oneWorkspace === 'true') {
    // Show what the narrator says, rather than five identically named subtitles.
    button.textContent = clip.text.trim();
    button.setAttribute('aria-label', clip.name + ' · ' + clip.text.trim());
  }
  if (retained) {
    button.dataset.voiceRetained = 'true';
    tips.push('已确认保留原旁白');
  } else if (clip.track === 4 && typeof clip.voiceBaseline === 'string' && clip.voiceBaseline !== clip.text) {
    button.dataset.voiceStale = 'true';
    tips.push('旁白需更新');
  }
  tips.push(locked ? '轨道已锁定' : '点选后定位，拖中间移动，拖两端裁剪');
  button.title = tips.filter(Boolean).join(' · ');
  button.setAttribute('aria-description', button.title);
}

export function createTimelineFeedback() {
  const lanes = by('lanes'), ruler = by('ruler'), cut = by('split');
  let selected, locked, fps, hasClips, initialized = false, hint = '';
  let previous, followFrame;
  const status = document.createElement('span');
  status.id = 'timelineContext';
  status.setAttribute('aria-hidden','true');

  function setup() {
    const title = by('studioTimelineTitle');
    if (initialized || !title) return;
    initialized = true;
    title.append(status);
    for (const [id,[binding,tooltip]] of Object.entries(shortcuts)) {
      const button = by(id);
      if (binding) button.setAttribute('aria-keyshortcuts',binding);
      button.title = tooltip;
    }
    by('seek').setAttribute('aria-label','拖动定位播放时间');
  }

  queueMicrotask(setup);
  function refresh(clip, isLocked, count, frameRate, undo, redo) {
    setup();
    selected = clip; locked = isLocked; fps = frameRate; hasClips = count > 0;
    by('undo').disabled = !undo;
    by('redo').disabled = !redo;
    by('delete').disabled = by('duplicate').disabled = !clip || locked;
    hint = '';
    const name = clip ? (clip.text || clip.name) : '';
    status.textContent = clip ? name+' · '+clip.duration.toFixed(2)+' 秒' : count ? '点选片段开始编辑' : '添加素材后，在这里剪辑';
    status.title = status.textContent;
    if (previous === clip?.id) return;
    previous = clip?.id;
    // Scroll the lane stack only. Do not move the page, preview or inspector.
    cancelAnimationFrame(followFrame);
    if (!clip) return;
    followFrame = requestAnimationFrame(() => {
      const item = lanes.querySelector('.clip.selected');
      if (!item || !lanes.clientHeight) return;
      const r = item.getBoundingClientRect(), area = lanes.getBoundingClientRect();
      if (r.top < area.top) lanes.scrollTop += r.top - area.top - 4;
      else if (r.bottom > area.top + lanes.clientHeight) lanes.scrollTop += r.bottom - area.top - lanes.clientHeight + 4;
      const edge = lanes.querySelector('.tracklabel')?.getBoundingClientRect().right || area.left;
      if (r.right <= edge || r.left >= area.left + lanes.clientWidth) lanes.scrollLeft += r.left - edge - 6;
    });
  }
  function position(time) {
    const point = cutPoint(time, fps);
    const valid = selected && !locked && canSplit(selected, point);
    const next = !selected ? (hasClips ? '点选片段' : '') : locked ? '轨道已锁定' :
      selected.duration < .1 ? '片段过短' : valid ? '可分割 · 拖两端裁剪' : '点片内定位再分割';
    if (next === hint && ruler.dataset.hint === next) return;
    hint = next;
    cut.disabled = !valid;
    cut.title = valid ? shortcuts.split[1] : hint || '先添加并选中一个片段';
    ruler.dataset.hint = hint;
    const heading = by('cineScaleHeading');
    if (heading) heading.dataset.hint = hint;
  }
  return {refresh, position};
}

// The cut is on the displayed project frame, not a subframe from the playback clock.
export const cutPoint = (time, fps) => Math.floor(time * fps + 1e-8) / fps;
