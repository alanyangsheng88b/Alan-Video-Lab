// Local acceptance only; never run with private inputs in public CI.
// node tests/face-v10.probe.mjs --owner-only --baseline V9.glb --baseline-sha256 SHA9 \
//   --actor V10.glb --sha256 SHA10 --project lesson.json --project-sha256 SHA_PROJECT \
//   --out NEW_EXTERNAL_DIR --browser chromium
// Run again with a separate folder for webkit. Paired PNGs have V9 left,
// V10 right, alternating at each identical time/angle. Keep the folder private.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstat, mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs, promisify} from 'node:util';
import sharp from 'sharp';
import {compareRigs} from './face-v10-rig.mjs';

const string = {type: 'string'};
const {values: args} = parseArgs({options: {
  'owner-only': {type: 'boolean'}, baseline: string, 'baseline-sha256': string,
  actor: string, sha256: string, project: string, 'project-sha256': string,
  out: string, browser: {type: 'string', default: 'chromium'}
}});
assert(args['owner-only'] && args.out && ['chromium','webkit'].includes(args.browser));
assert.notEqual(args.sha256, args['baseline-sha256'], 'Comparison cannot reuse the same model');
const root = fileURLToPath(new URL('../', import.meta.url));
const external = path => relative(root, path).startsWith('..' + sep);
const out = resolve(args.out);
assert(external(out) && await realpath(dirname(out)) === dirname(out));
async function verify(path, digest) {
  assert(path && /^[a-f0-9]{64}$/.test(digest));
  const info = await lstat(path);
  assert(info.isFile() && info.size <= (20 << 20) && external(await realpath(path)));
  const bytes = await readFile(path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, 'Unexpected owner asset');
  return bytes;
}
const rig = compareRigs(await verify(args.baseline, args['baseline-sha256']), await verify(args.actor, args.sha256));
await verify(args.project, args['project-sha256']);
await mkdir(out, {mode: 0o700});
const save = (name, bytes) => writeFile(join(out, name), bytes, {mode: 0o600, flag: 'wx'});
async function take(name, actor, digest) {
  const dir = join(out, name);
  // Separate processes prevent retained loader, animation or card caches from
  // making a comparison appear successful with the wrong actor.
  await promisify(execFile)(process.execPath, [
    fileURLToPath(new URL('./face-v9.probe.mjs', import.meta.url)), '--owner-only', '--articulation',
    '--actor', actor, '--sha256', digest, '--project', args.project, '--project-sha256', args['project-sha256'],
    '--out', dir, '--browser', args.browser
  ]);
  return JSON.parse(await readFile(join(dir, 'summary.json'), 'utf8'));
}
const before = await take('V9', args.baseline, args['baseline-sha256']);
const after = await take('V10', args.actor, args.sha256);
assert.equal(before.reconstructedV10, false);
assert.equal(after.reconstructedV10, true);
assert(before.measuredChannels.every(k => after.measuredChannels.includes(k)), 'Real V9 channel lost');
assert.equal(after.projectSha256, before.projectSha256);
assert.deepEqual(after.active, before.active);
assert.equal(after.frames, before.frames);
assert.equal(after.performanceFrames, after.frames);
assert(after.peakArticulation.silentCorrectivePoses >= before.peakArticulation.silentCorrectivePoses,
  'Silent oral corrective support regressed');
assert.deepEqual(before.poses.map(p => [p.sheet,p.id,p.at,p.yaw]), after.poses.map(p => [p.sheet,p.id,p.at,p.yaw]));

async function paired(name, cols, edge) {
  const poses = before.poses.filter(p => p.sheet === name);
  const width = cols * edge, height = (poses.length / cols) * edge;
  const raw = {width: width * 2, height, channels: 3};
  const output = Buffer.alloc(width * height * 6), diff = Array(poses.length).fill(0);
  for (const [side, version] of ['V9','V10'].entries()) {
    const {data, info} = await sharp(join(out, version, name + '.png')).removeAlpha().raw().toBuffer({resolveWithObject: true});
    assert.deepEqual([info.width,info.height,info.channels],[width,height,3]);
    for (let y = 0; y < height; y++) for (let col = 0; col < cols; col++) {
      const src = 3 * (y * width + col * edge), dst = 3 * (y * width * 2 + col * edge * 2);
      data.copy(output, dst + side * edge * 3, src, src + edge * 3);
      if (side) for (let x = 0; x < edge * 3; x += 3) {
        let delta = 0;
        for (let k = 0; k < 3; k++) delta += Math.abs(data[src+x+k] - output[dst+x+k]);
        if (delta > 24) diff[Math.floor(y / edge) * cols + col]++;
      }
    }
  }
  assert(Math.min(...diff) > 15, 'V9 and V10 rendered indistinguishable frames in ' + name);
  await save(name + '-paired.png', await sharp(output, {raw}).png().toBuffer());
  return {pairs: poses.length, minChangedPixels: Math.min(...diff)};
}
const images = {};
for (const [name, columns, size] of [['expressions',4,352],['angles',3,352],['overlap',3,352],['articulation',6,244]])
  images[name] = await paired(name, columns, size);
const summary = {browser: args.browser, rig, images, retained: before.channels, measured: after.channels,
  handoffs: after.handoffs, boundaryStep: after.maxBoundaryStep, narrationFrames: after.frames,
  maxVisemeDeviation: after.maxDeviation, collisionsChecked: false};
await save('comparison.json', JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary));
