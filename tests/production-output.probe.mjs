// Optional independent decode after the browser run. Example:
// node tests/production-output.probe.mjs <path to production-720p30.webm>
// Emits only aggregate facts, never the lesson, voice, frames or source paths.
import {execFileSync} from 'node:child_process';
import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {statSync} from 'node:fs';

assert.equal(process.argv.length, 3, 'Pass the downloaded six-second production WebM');
const path = resolve(process.argv[2]);
const bytes = statSync(path).size;
assert.ok(bytes > 0 && bytes < 64 * 1024 ** 2, 'Invalid download size');
const media = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams',
  '-show_format', '-of', 'json', path], {encoding: 'utf8'}));
const video = media.streams.find(s => s.codec_type === 'video');
const audio = media.streams.find(s => s.codec_type === 'audio');
assert.match(media.format.format_name, /webm/);
assert.equal(media.streams.length, 2);
assert.match(video.codec_name, /^vp[89]$/);
assert.equal(audio.codec_name, 'opus');
assert.equal(video.width, 1280);
assert.equal(video.height, 720);
assert.equal(+video.nb_read_frames, 180);
assert.equal(video.avg_frame_rate, '30/1');
assert.ok(Math.abs(Number(media.format.duration) - 6) < .04);
assert.equal(+audio.sample_rate, 48000);
assert.equal(audio.channels, 2);

const decode = (...args) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror',
  '-threads', '2', '-i', path, ...args, 'pipe:1'], {maxBuffer: 8 * 1024 ** 2});
// Test both halves away from the lower subtitle band. The first frame can
// differ from a frozen center still; require changes across many samples.
const frameSize = 96 * 54;
const pictures = decode('-map', '0:v:0', '-vf', 'scale=96:54:flags=area,format=gray', '-vsync', '0', '-f', 'rawvideo');
assert.equal(pictures.length, frameSize * 180);
const pcm = decode('-map', '0:a:0', '-ac', '1', '-ar', '24000', '-f', 'f32le');
assert.ok(Math.abs(pcm.byteLength / 4 / 24000 - 6) < .04);
const range = (begin, count) => Array.from({length: count}, (_, i) => begin + i);
const halves = [0, 1].map(half => {
  const meanChanges = range(0, 8).map(i => {
    const a = (half * 90 + 10 * i) * frameSize;
    const b = a + 10 * frameSize;
    const pixels = 96 * 40;
    let delta = 0;
    for (let j = 0; j < pixels; j++) delta += Math.abs(pictures[a + j] - pictures[b + j]);
    return delta / pixels;
  });
  const moving = meanChanges.filter(delta => delta > .2).length;
  assert.ok(moving >= 3, 'Frozen or empty video in half ' + (half + 1));
  let energy = 0, n = 0;
  for (let i = half * 72000; i < Math.min(pcm.length / 4, (half + 1) * 72000); i++) {
    energy += pcm.readFloatLE(4 * i) ** 2;
    n++;
  }
  const rms = Math.sqrt(energy / n);
  assert.ok(rms > .001 && rms <= 1, 'Missing or invalid audio in half ' + (half + 1));
  return {movingIntervals: moving, rms: +rms.toFixed(5)};
});
console.log(JSON.stringify({bytes, video: video.codec_name, audio: audio.codec_name, duration: +media.format.duration,
  frames: +video.nb_read_frames, width: video.width, height: video.height, fps: video.avg_frame_rate, halves}));
