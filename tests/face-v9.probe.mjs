// Real skinned portraits and speech regression. No untrusted URLs, renderer
// mocks or persisted test portraits in the source tree. Pass an empty NEW
// external output path; --owner-only additionally requires both input hashes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstat, mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {dirname, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {chromium, webkit} from '@playwright/test';
import {createServer} from 'vite';
import {auditFace} from '../server/audit-alan-face.mjs';
import {checkTimeline, checkGlb} from '../server/stage-private-sample.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const {values: opts} = parseArgs({options: {
  'owner-only': {type: 'boolean'}, articulation: {type: 'boolean'}, actor: {type: 'string'}, sha256: {type: 'string'},
  project: {type: 'string'}, 'project-sha256': {type: 'string'},
  out: {type: 'string'}, browser: {type: 'string', default: 'chromium'}
}});
const owner = !!opts['owner-only'];
assert(['chromium', 'webkit'].includes(opts.browser));
assert(opts.out, 'Supply a new --out directory outside the repository');
const out = resolve(opts.out);
const outside = path => relative(root, path).startsWith('..' + sep);
assert(outside(out) && await realpath(dirname(out)) === dirname(out), 'Keep QA evidence outside the source tree');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function local(path, digest, limit) {
  assert(path && /^[0-9a-f]{64}$/.test(digest), 'Both inputs require a SHA-256');
  const stat = await lstat(path);
  assert(stat.isFile() && stat.size <= limit && outside(await realpath(path)));
  const bytes = await readFile(path);
  assert.equal(sha(bytes), digest, 'Unexpected input digest');
  return bytes;
}

if (!owner) assert(!(opts.articulation || opts.actor || opts.project || opts.sha256 || opts['project-sha256']));
const actor = owner ? await local(opts.actor, opts.sha256, 20 << 20) :
  await readFile(resolve(root, 'public/models/Alan_textured.glb'));
checkGlb(actor);
const project = owner ? await local(opts.project, opts['project-sha256'], 4 << 20) : null;
if (project) checkTimeline(project);
await mkdir(out, {mode: 0o700});
const record = (name, bytes) => writeFile(resolve(out, name), bytes, {mode: 0o600, flag: 'wx'});
const layers = (...ids) => ids.map((preset, i) => ({
  id: 'layer-' + i, preset, intensity: 1, start: 0, duration: 4, group: 'all', entry: .1, exit: .2
}));
const stress = [
  {id: 'laugh-wink', face: {clips: layers('laugh', 'wink')}},
  {id: 'angry-surprise', face: {clips: layers('angry', 'surprised')}},
  {id: 'held-closure', face: {clips: layers('laugh', 'excited'), visemes: [{time: 0, value: [0, 0, 0, 0, 1, 0]}]}}
];
const audit = await auditFace(actor, {extraPoses: () => stress});
assert(audit.rig.compatible);
assert.deepEqual(audit.rig.jointCounts, [65]);
const {embedded, runtime} = audit;
const {presets} = runtime;
assert(runtime.poses.every(p => p.withinEnvelope), 'Extreme pose beyond the existing displacement budget');
assert.equal(runtime.capabilities.visemeCount, 6);
assert.deepEqual(presets.speechSweep.failed, []);
if (owner) {
  assert.equal(presets.speechSweep.samples, 72);
  assert.equal(presets.expressions.length, 12);
  assert.deepEqual(presets.duplicatePoses, []);
  assert(presets.expressions.every(p => p.withinEnvelope && (p.id === 'neutral' || p.movedVertices > 0)));
  assert(embedded.distinctArkitFields >= 32);
  assert.equal(embedded.distinctArkitFields, embedded.arkitChannels.length);
  assert.deepEqual(embedded.scaledCopies, []);
  assert.equal(embedded.visemes.length, 6);
}

// Load the real source modules on loopback. Private media never enter the
// server root: Playwright passes verified File objects to the normal importer.
const server = await createServer({root, configFile: false, appType: 'custom', logLevel: 'error',
  server: {host: '127.0.0.1', port: 0, hmr: false, watch: null},
  plugins: [{name: 'portrait-qa', configureServer(s) {
    s.middlewares.use('/portrait-qa', (_, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Alan portrait regression</title><input type="file" multiple>');
    });
  }}]});
let browser;
try {
  await server.listen();
  browser = opts.browser === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('/portrait-qa', server.resolvedUrls.local[0]).href);
  await page.locator('input').setInputFiles([
    {name: 'actor.glb', mimeType: 'model/gltf-binary', buffer: actor},
    ...(project ? [{name: 'lesson.json', mimeType: 'application/json', buffer: project}] : [])
  ]);
  const evidence = await page.evaluate(async ({stressCases, articulation}) => {
    const [{makeGeneratedRuntime}, {usePresenterAsset, loadAlan, createPresenter},
      {motionLibraryIR}, {facePresets, expressionSupport}, {validateScene, evaluateObjects, sample},
      {VISEME_CHANNELS}] = await Promise.all([
      import('/src/generated-runtime.js'), import('/src/presenter.js'),
      import('/src/motion-library-take.mjs'), import('/src/face-expressions.mjs'),
      import('/src/scene-ir.mjs'), import('/src/face-channels.mjs')
    ]);
    const [model, lesson] = document.querySelector('input').files;
    const caps = await usePresenterAsset(model);
    const studio = makeGeneratedRuntime({mobile: false});
    const scene = motionLibraryIR({action: 'idle', duration: 4, startPose: 'idle', endPose: 'hold', loop: false});
    scene.presenter.face = {blink: false, gaze: 0};
    const approved = facePresets.filter(({id}) => expressionSupport(caps, id).enabled);
    const choices = approved.map(({id}) => ({id, face: {clips: [{id: 'portrait', preset: id, start: 0,
      duration: 4, intensity: 1, entry: .1, exit: .2, group: 'all'}]}}));
    const angles = [0, -Math.PI / 4, -Math.PI / 2];
    const poses = [], pictures = {}, at = 1.2;
    function sheet(name, patterns, columns, yawFor, edge = 352) {
      const grid = document.createElement('canvas');
      grid.width = edge * columns; grid.height = edge * Math.ceil(patterns.length / columns);
      const ctx = grid.getContext('2d', {willReadFrequently: true});
      const rasters = [];
      for (const [i, item] of patterns.entries()) {
        const ir = structuredClone(scene);
        ir.presenter.face = {...scene.presenter.face, ...item.face};
        const yaw = yawFor(i);
        const {canvas, pose} = studio.renderFace(validateScene(ir), at, edge, edge,
          {yaw, pitch: 0, zoom: 1, card: true});
        const x = i % columns * edge, y = Math.floor(i / columns) * edge;
        ctx.drawImage(canvas, 0, canvas.height - edge, edge, edge, x, y, edge, edge);
        // The additional peak articulation sweep checks live rig values.
        // Avoid keeping a second copy of 72 rasters or comparing every pair.
        const rgba = name === 'articulation' ? null : ctx.getImageData(x, y, edge, edge).data;
        const differences = rasters.map(other => {
          let n = 0;
          for (let k = 0; k < rgba.length; k += 4) {
            const delta = Math.abs(rgba[k] - other[k]) + Math.abs(rgba[k+1] - other[k+1]) + Math.abs(rgba[k+2] - other[k+2]);
            if (delta > 24) n++;
          }
          return n;
        });
        if (rgba) rasters.push(rgba);
        const {applied} = pose.face;
        const hits = re => Object.entries(applied).filter(([key, v]) => re.test(key) && v > .01).length;
        const bounded = Object.values(applied).every(v => Number.isFinite(v) && v >= 0 && v <= 1);
        poses.push({sheet: name, id: item.id, at, yaw, bounded, differences,
          face: pose.face.arkitCount, eyes: hits(/^eye/), mouth: hits(/^(mouth|jaw|viseme)/),
          corrective: (applied.mouthV9Grin ?? 0) + (applied.mouthV9Round ?? 0),
          target: item.channel ? applied[item.channel] : undefined,
          closed: applied.viseme_mbp, jaw: applied.jawOpen,
          lift: Math.max(0, ...Object.entries(applied).filter(([key]) => /^mouth(UpperUp|LowerDown)/.test(key)).map(([, v]) => v))});
      }
      pictures[name] = grid.toDataURL('image/png').split(',')[1];
    }
    try {
      await studio.prepare(validateScene(scene));
      sheet('expressions', choices, Math.min(4, choices.length), () => 0);
      sheet('angles', choices.filter(({id}) => ['neutral', 'smile', 'laugh'].includes(id))
        .flatMap(item => angles.map(() => item)), 3, i => angles[i % 3]);
      if (lesson) sheet('overlap', stressCases, 3, () => 0);
      if (articulation) {
        const matrix = choices.flatMap(item => VISEME_CHANNELS.map((channel, index) => ({
          id: item.id + ':' + channel, channel,
          face: {...item.face, visemes: [{time: 0, value: VISEME_CHANNELS.map((_, i) => Number(i === index))}]}
        })));
        sheet('articulation', matrix, VISEME_CHANNELS.length, () => 0, 244);
      }
    } finally { studio.dispose() }

    // Speech is evaluated using the production pose mixer, not a 30-second
    // encode or an inference from stored keys. Check every authored frame.
    let frames = 0, maxDeviation = 0, performanceFrames = 0, seededFrames = 0, blinkFrames = 0;
    let handoffs = 0, maxBoundaryStep = 0, speechCorrective = 0;
    const active = VISEME_CHANNELS.map(() => 0);
    if (lesson) {
      const p = JSON.parse(await lesson.text());
      const actor = createPresenter(await loadAlan());
      try {
        // Around both edges of each dissolving layer, evaluate the selected
        // physical rig 1 ms before and after the seam. Full-blink and viseme
        // coefficients live in [0, 1]. This catches a cut, not subtle motion.
        if (articulation) {
          const {v9ExpressionReel} = await import('/src/v9-expression-reel.mjs');
          const reel = v9ExpressionReel(), cfg = reel.presenter;
          const evaluate = time => {
            const scene = evaluateObjects(reel, time);
            const targets = Object.fromEntries(Object.entries(cfg.targets ?? {}).map(([n, id]) => [n, scene.get(id).position]));
            return actor.pose(cfg, time, scene.get(cfg.target).position, targets).face.applied;
          };
          for (const [i, clip] of cfg.face.clips.entries()) {
            if (!i) continue;
            const prev = cfg.face.clips[i - 1], end = prev.start + prev.duration;
            if (!(end > clip.start)) throw Error('Expression handoff missing');
            for (const time of [clip.start, end]) {
              const left = evaluate(time - .001), right = evaluate(time + .001);
              for (const [k, v] of Object.entries(left))
                maxBoundaryStep = Math.max(maxBoundaryStep, Math.abs(right[k] - v));
            }
            handoffs++;
          }
        }
        for (const c of p.clips.filter(c => c.track === 7)) {
          const ir = validateScene(c.ir), config = ir.presenter;
          for (let f = 0; f < c.duration * p.fps; f++) {
            const t = c.offset + f / p.fps, scene = evaluateObjects(ir, t);
            const position = id => scene.get(id).position;
            const targets = Object.fromEntries(Object.entries(config.targets ?? {}).map(([name, id]) => [name, position(id)]));
            const {face} = actor.pose(config, t, position(config.target), targets);
            speechCorrective = Math.max(speechCorrective, face.applied.mouthV9Grin ?? 0, face.applied.mouthV9Round ?? 0);
            if (Number.isInteger(config.face.performanceSeed)) seededFrames++;
            if (face.naturalPerformance && face.reconstructedV9) performanceFrames++;
            if (face.applied.eyeBlinkLeft > .5 && face.applied.eyeBlinkRight > .5) blinkFrames++;
            const expected = sample(config.face.visemes, t).map(v => v * sample(config.face.speech, t));
            const sum = Math.max(1, expected.reduce((a,b) => a + b, 0));
            for (const [i, name] of VISEME_CHANNELS.entries()) {
              const value = face.applied[name];
              if (value > 1e-6) active[i]++;
              maxDeviation = Math.max(maxDeviation, Math.abs(value - expected[i] / sum));
            }
            frames++;
          }
        }
      } finally {actor.dispose()}
    }
    return {poses, pictures, frames, active, maxDeviation, performanceFrames, seededFrames, blinkFrames,
      handoffs, maxBoundaryStep, speechCorrective, reconstructedV10: !!caps.reconstructedV10};
  }, {stressCases: stress, articulation: !!opts.articulation});
  const {pictures, poses, frames, active, maxDeviation, performanceFrames, seededFrames, blinkFrames} = evidence;
  for (const [name, image] of Object.entries(pictures)) await record(name + '.png', Buffer.from(image, 'base64'));
  const expressionRows = poses.filter(p => p.sheet === 'expressions');
  assert.equal(expressionRows.length, owner ? 12 : 2);
  const views = poses.filter(p => p.sheet === 'angles');
  assert.equal(views.length, owner ? 9 : 6);
  for (const [i, view] of views.entries()) {
    for (let j = 0; j < i; j++) {
      const threshold = views[j].yaw === view.yaw ? 15 : 1000;
      assert(view.differences[j] > threshold, 'Camera heading or expression did not change the rendered mesh');
    }
  }
  assert(poses.every(row => row.bounded && row.face === embedded.arkitChannels.length));
  const minPixels = Math.min(...expressionRows.flatMap(row => row.differences));
  assert(minPixels > 15, 'Two different expression recipes produced the same portrait');
  if (owner) {
    assert(expressionRows.some(row => row.eyes && row.mouth));
    const closed = poses.find(p => p.id === 'held-closure');
    assert.equal(closed.closed, 1);
    assert.equal(closed.jaw, 0);
    assert.equal(closed.lift, 0);
    assert.equal(frames, 900);
    assert.equal(performanceFrames, seededFrames, 'Authored V9 cues and actual reconstructed actor differ');
    if (performanceFrames) assert(blinkFrames > 0 && blinkFrames < frames / 5, 'Natural eyelids stayed open or closed');
    assert.equal(active.length, 6);
    assert(active.every(count => count > 0), 'A viseme was never used in narration');
    assert(Number.isFinite(maxDeviation) && maxDeviation < 1e-6, 'A narrated viseme was lost');
  }
  let peakArticulation;
  if (opts.articulation) {
    assert.equal(evidence.handoffs, 11);
    assert(evidence.maxBoundaryStep < .05, 'Expression transition cut');
    assert.equal(evidence.speechCorrective, 0, 'Silent correction displaced authored speech');
    const matrix = poses.filter(p => p.sheet === 'articulation');
    const closed = matrix.filter(p => p.id.endsWith(':viseme_mbp'));
    assert.equal(new Set(matrix.map(p => p.id)).size, 72);
    assert.equal(closed.length, 12);
    for (const p of matrix) {
      assert.equal(p.target, 1, 'Lost peak articulation: ' + p.id);
      assert.equal(p.corrective, 0, 'Silent corrective leaked into narration: ' + p.id);
    }
    assert(closed.every(p => p.jaw === 0 && p.lift === 0), 'Bilabial closure lost');
    peakArticulation = {cases: matrix.length, closures: closed.length,
      silentCorrectivePoses: expressionRows.filter(p => p.corrective > 0).length};
  }
  assert.deepEqual(errors, []);
  const summary = {browser: opts.browser, modelSha256: audit.sha256, projectSha256: project && sha(project),
    channels: embedded.distinctArkitFields, speechPairs: presets.speechSweep.samples,
    measuredChannels: embedded.arkitChannels, reconstructedV10: evidence.reconstructedV10,
    handoffs: evidence.handoffs, maxBoundaryStep: evidence.maxBoundaryStep,
    frames, active, maxDeviation, performanceFrames, blinkFrames, minPixels, peakArticulation, collisionTested: false,
    bounded: runtime.poses.map(({id, withinEnvelope, peakHeightFraction}) => ({id, withinEnvelope, peakHeightFraction})), poses};
  await record('summary.json', JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify({...summary, poses: undefined, bounded: undefined, measuredChannels: undefined}));
} finally {
  await browser?.close();
  await server.close();
}
