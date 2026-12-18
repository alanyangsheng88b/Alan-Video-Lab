// Structural guard for a matched V9 / V10 take. Keep private vertex arrays
// out of assertion messages, snapshots and reports.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkGlb} from '../server/stage-private-sample.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
function bytesFor(g, bin, index, type, components) {
  const a = g.accessors[index], view = g.bufferViews[a.bufferView];
  assert(a.type === type && a.componentType === 5126 && !a.sparse && view.buffer === 0, 'Expected dense float data');
  const width = components * 4, stride = view.byteStride ?? width;
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const end = start + (a.count - 1) * stride + width;
  assert(Number.isSafeInteger(a.count) && a.count > 0 && stride >= width && start >= 0 &&
    end <= bin.length && end <= (view.byteOffset ?? 0) + view.byteLength, 'Invalid accessor bounds');
  const digest = createHash('sha256');
  for (let p = start; p < end; p += stride) digest.update(bin.subarray(p, p + width));
  return digest.digest('hex');
}

export function modelStructure(data) {
  checkGlb(data);
  const n = data.readUInt32LE(12), g = JSON.parse(data.subarray(20, 20 + n));
  assert.equal(g.skins.length, 1, 'A second skin is not a facial rebuild');
  assert.equal(g.scenes.length, 1, 'Expected a single working scene');
  const bin = data.subarray(28 + n), parents = new Map(), active = new Set(), meshes = new Map();
  const occupied = new Set();
  function visit(id, parent) {
    assert(!active.has(id), 'A node is instanced twice in the active rig');
    const node = g.nodes[id];
    assert(node, 'Dangling scene node');
    active.add(id);
    parents.set(id, parent);
    if (node.mesh !== undefined) {
      const mesh = g.meshes[node.mesh];
      assert(mesh?.name && !meshes.has(mesh.name), 'Duplicate or unnamed render part');
      const shape = mesh.primitives.map(p => bytesFor(g, bin, p.attributes.POSITION, 'VEC3', 3));
      const signature = hash(shape.join(':'));
      assert(!occupied.has(signature), 'A renamed duplicate mesh is visible');
      occupied.add(signature);
      const targets = mesh.extras?.targetNames ?? [];
      assert.equal(new Set(targets).size, targets.length, 'Duplicate channel labels');
      assert(mesh.primitives.every(p => (p.targets?.length ?? 0) === targets.length), 'Unmapped channel labels');
      meshes.set(mesh.name, {targets, shape, skin: node.skin,
        revision: mesh.extras?.alanFacialRevision ?? node.extras?.alanFacialRevision});
    }
    for (const child of node.children ?? []) visit(child, id);
  }
  for (const id of g.scenes[g.scene ?? 0].nodes) visit(id, null);
  assert.equal(meshes.size, g.meshes.length, 'Dormant or missing comparison mesh');
  const skin = g.skins[0], joints = skin.joints.map(id => {
    assert(active.has(id), 'Detached joint');
    const p = parents.get(id), {name, translation, rotation, scale, matrix} = g.nodes[id];
    return {name, parent: g.nodes[p]?.name, translation, rotation, scale, matrix};
  });
  assert.equal(new Set(joints.map(j => j.name)).size, 65, 'Joint names changed or duplicated');
  assert.equal(joints.filter(j => /(?:^|[:_])Head$/.test(j.name)).length, 1, 'Expected one head joint');
  assert.equal(g.accessors[skin.inverseBindMatrices].count, joints.length, 'Incomplete inverse bind pose');
  const bind = bytesFor(g, bin, skin.inverseBindMatrices, 'MAT4', 16);
  return {meshes, joints: joints.length, rest: hash(JSON.stringify(joints)), bind,
    revision: g.asset?.extras?.alanFacialRevision};
}

export function compareRigs(base, candidate) {
  const a = modelStructure(base), b = modelStructure(candidate);
  assert.equal(a.rest, b.rest, 'Joint order, rest transform or parent changed');
  assert.equal(a.bind, b.bind, 'Inverse bind pose changed');
  assert.equal(b.meshes.size, a.meshes.size, 'Expected replacement in place, not another head');
  const body = [...a.meshes.keys()].find(name => a.meshes.get(name).targets.includes('viseme_aa'));
  assert(body && b.revision === 10 && b.meshes.get(body)?.revision === 10, 'Missing V10 body revision');
  const changed = [];
  for (const [name, source] of a.meshes) {
    const next = b.meshes.get(name);
    assert(next && source.skin === next.skin, 'A V9 part or skin binding was lost');
    assert.equal(next.shape.length, source.shape.length, 'Primitive count changed: inspect for an overlay shell');
    assert(source.targets.every(t => next.targets.includes(t)), 'A V9 expression or viseme slot was lost');
    if (source.shape.join(',') !== next.shape.join(',')) changed.push(name);
  }
  assert(changed.includes(body), 'Only metadata or morphs changed, not the neutral face');
  for (const side of ['L', 'R']) {
    assert(changed.includes('Alan_LidUpper_' + side) && changed.includes('Alan_LidLower_' + side),
      'Expected rebuilt upper and lower lids on both eyes');
  }
  return {joints: b.joints, parts: b.meshes.size, changedRestParts: changed.length,
    sameBind: true, sameHierarchy: true, retainedSlots: true};
}
