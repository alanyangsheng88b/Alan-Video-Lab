// Alan Character Asset Specification v1. The network side accepts only the
// exact owner release; arbitrary user files are not trusted by a URL or label.
import { FACE_CONTROLS } from '../alan-character-core/catalog.mjs';
const ARKIT_CHANNELS = FACE_CONTROLS.map(c => c.id);
const origins = new WeakMap();
// A verified publisher can grant a *single*, owner-selected tier for local
// playback. Do not fall back to a network request, even after revocation.
const offline = new WeakMap();

export const MANIFEST_SHA256 = '6b691b3257746dc820f765323ed532e7f65ea81994116eba0b545ebbe6fb3c4e';

export const SPEC = 'alan-character-asset/1';
export const RIG = '6282ab72a3e583fa4c0dd73b919bc02247a779d3351d4c6d198fdaa849bd9dd9';
export const RELEASE = Object.freeze({
  low: 'b5cb3daeeb4d3ab3865f7613098db85ec018d656d419270ccbd6b33cdfb3c22a',
  medium: '4bab20e48b3ada5bd1a62d452ec69cc5df8089ffe67fbd0d00122ec08a9d556f',
  closeup: 'ae10846319fb76a83cffcc6194b2c414b6b192a3237bec26a54bbf5be37d3d27',
  v112: '3be522cb34f3fe41c02fe3e983f115b591560fc80bedc525d9337139d63ddd17'
});

const requireAsset = (ok, message) => { if (!ok) throw new Error('Alan: ' + message); };
const positive = x => Number.isSafeInteger(x) && x > 0;
const at = (list, i) => Number.isInteger(i) && i >= 0 ? list?.[i] : undefined;
const decoder = new TextDecoder('utf-8', {fatal:true});
const MAX_MODEL = 20 * 1024 * 1024;
const MAX_MANIFEST = 256 * 1024;
const absolute = digest => '/private/' + digest + '.glb';
const raw = data => {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  throw new TypeError('Expected GLB bytes');
};
export async function sha256(data) {
  requireAsset(globalThis.crypto?.subtle, 'SHA-256 需要 HTTPS 或本地安全上下文');
  const b = await crypto.subtle.digest('SHA-256', raw(data));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}

// Purposefully narrow: JSON + BIN, no external URIs. This is a structural
// reader, not a promise that an arbitrary file can be safely rendered.
function read(data) {
  const bytes = raw(data), n = bytes.byteLength;
  requireAsset(n >= 32 && n <= 64*1024*1024 && !(n % 4), 'GLB 长度无效');
  const v = new DataView(bytes.buffer, bytes.byteOffset, n), u = off => v.getUint32(off, true);
  requireAsset(u(0) === 0x46546c67 && u(4) === 2 && u(8) === n, 'GLB v2 文件头无效');
  const end = 20 + u(12);
  requireAsset(end + 8 <= n && end <= 8*1024*1024 && end%4 === 0 &&
    u(16) === 0x4e4f534a && u(end+4) === 0x004e4942 && end + 8 + u(end) === n, 'GLB 区块无效');
  const g = JSON.parse(decoder.decode(bytes.subarray(20, end)));
  const bound = g.buffers?.[0]?.byteLength;
  requireAsset(g.asset?.version === '2.0' && g.buffers?.length === 1 && !('uri' in g.buffers[0]) &&
    positive(bound) && u(end) >= bound && u(end) - bound <= 3, 'GLB 必须使用内嵌缓冲区');
  for (const b of g.bufferViews ?? []) {
    const start = b.byteOffset ?? 0;
    requireAsset(b.buffer === 0 && Number.isSafeInteger(start) && start >= 0 &&
      positive(b.byteLength) && start + b.byteLength <= bound, 'GLB 视图越界');
  }
  for (const image of g.images ?? []) {
    requireAsset(!('uri' in image) && at(g.bufferViews, image.bufferView), '仅支持内嵌纹理');
  }
  return g;
}

export function inspectGLB(data) {
  const g = read(data), nodes = g.nodes ?? [], seen = new Set(), parents = new Map();
  const todo = [...(at(g.scenes, g.scene ?? 0)?.nodes ?? [])];
  const skins = new Set(), names = new Set(), targets = new Set();
  let triangles = 0;
  while (todo.length) {
    const i = todo.pop(), node = at(nodes, i);
    requireAsset(node && !seen.has(i), 'GLB 节点层次无效');
    seen.add(i);
    for (const child of node.children ?? []) { todo.push(child); parents.set(child, i); }
    if (node.skin !== undefined) skins.add(node.skin);
    if (node.mesh === undefined) continue;
    const mesh = at(g.meshes, node.mesh);
    requireAsset(mesh?.primitives?.length, 'GLB 网格缺失');
    const labels = mesh.extras?.targetNames ?? [];
    for (const p of mesh.primitives) {
      const position = at(g.accessors, p.attributes?.POSITION);
      const size = p.indices === undefined ? position?.count : at(g.accessors, p.indices)?.count;
      requireAsset((p.mode ?? 4) === 4 && position?.type === 'VEC3' && positive(position.count) &&
        positive(size) && !(size%3), 'GLB 三角面无效');
      if (node.skin !== undefined) {
        for (const key of ['JOINTS_0', 'WEIGHTS_0']) {
          const a = at(g.accessors, p.attributes[key]);
          requireAsset(a?.count === position.count && a.type === 'VEC4', '缺少完整蒙皮权重');
        }
      }
      triangles += size / 3;
      for (const [k, target] of (p.targets ?? []).entries()) {
        const a = at(g.accessors, target.POSITION);
        if (a && a.type === 'VEC3' && a.count === position.count && typeof labels[k] === 'string') {
          targets.add(labels[k]);
        }
      }
    }
  }
  const joints = [];
  for (const i of skins) {
    const skin = at(g.skins, i), inverse = at(g.accessors, skin?.inverseBindMatrices);
    requireAsset(skin?.joints?.length && new Set(skin.joints).size === skin.joints.length &&
      inverse?.type === 'MAT4' && inverse.count === skin.joints.length, 'GLB 绑定姿势无效');
    for (const index of skin.joints) {
      const name = at(nodes, index)?.name;
      requireAsset(seen.has(index) && name, '缺少命名骨骼');
      if (names.has(name)) continue;
      names.add(name);
      const parent = parents.get(index);
      joints.push({name, parent:skin.joints.includes(parent) ? nodes[parent].name : null});
    }
  }
  const channels = ARKIT_CHANNELS.filter(name => targets.has(name));
  return {
    triangles, bones:joints.length, morphs:channels.length, joints, channels,
    targetNames:[...targets], materials:g.materials?.length ?? 0,
    textures:g.textures?.length ?? 0, animations:g.animations?.length ?? 0,
    bytes:raw(data).byteLength
  };
}

export function validateManifest(m) {
  requireAsset(m?.spec === SPEC && m.id === 'alan' && m.version === '11.3.0' &&
    m.revision === 'g4' && m.rig?.sha256 === RIG && m.rig.joints?.length === 65 &&
    JSON.stringify(m.channels) === JSON.stringify(ARKIT_CHANNELS), '资产清单或版本不匹配');
  requireAsset(m.models && Object.keys(m.models).length === 4, '角色档位不完整');
  for (const [quality, hash] of Object.entries(RELEASE)) {
    const model = m.models[quality];
    requireAsset(model?.sha256 === hash && model.url === absolute(hash) &&
      model.bones === 65 && model.morphs === 52 && positive(model.bytes) && model.bytes <= MAX_MODEL &&
      positive(model.triangles) && positive(model.materials) && positive(model.textures), '模型版本锁不匹配');
  }
  return m;
}

export async function verifyGLB(data, model) {
  requireAsset(Object.values(RELEASE).includes(model?.sha256) &&
    model.bytes === raw(data).byteLength && model.bytes <= MAX_MODEL, '角色文件不属于锁定版本');
  requireAsset(await sha256(data) === model.sha256, '角色文件 SHA-256 校验失败');
  const info = inspectGLB(data);
  requireAsset(info.bones === 65 && info.morphs === 52 &&
    ['triangles','bones','morphs','materials','textures'].every(k => info[k] === model[k]), '角色几何或绑定不匹配');
  return info;
}

async function readProtected(url, limit, signal, exact = false) {
  const origin = globalThis.location?.origin;
  const target = new URL(url, origin);
  requireAsset((!origin || target.origin === origin) && !target.username && !target.password &&
    !target.search && !target.hash && (target.protocol === 'https:' ||
      (target.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(target.hostname))),
    '仅接受同源受控资产');
  const response = await fetch(target, {
    signal, mode:'same-origin', credentials:'same-origin', redirect:'error', cache:'no-store',
    referrerPolicy:'no-referrer'
  });
  requireAsset(response.status === 200 && !response.redirected && response.body?.getReader &&
    !/^text\/html/i.test(response.headers.get('content-type') ?? ''), '无法访问私有资源，请检查授权');
  const len = response.headers.get('content-length');
  if (len !== null && !response.headers.get('content-encoding')) {
    requireAsset(+len <= limit && (!exact || +len === limit), '响应长度不符');
  }
  const reader = response.body.getReader(), out = new Uint8Array(limit);
  let offset = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (value.byteLength > limit - offset) {
        await reader.cancel();
        throw new Error('Alan: 资源超过长度限制');
      }
      out.set(value, offset); offset += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  requireAsset(offset && (!exact || offset === limit), '资源不完整');
  return exact ? out.buffer : out.buffer.slice(0, offset);
}

export async function loadManifest(url = '/private/manifest.json', {signal} = {}) {
  const bytes = await readProtected(url, MAX_MANIFEST, signal);
  requireAsset(await sha256(bytes) === MANIFEST_SHA256, '角色清单 SHA-256 校验失败');
  const m = validateManifest(JSON.parse(decoder.decode(bytes)));
  origins.set(m, new URL(url, globalThis.location?.origin).origin);
  return m;
}

export async function openLocalCatalog(catalog, quality, model) {
  requireAsset(Object.hasOwn(RELEASE, quality) && raw(catalog).length<=MAX_MANIFEST &&
    raw(model).length<=MAX_MODEL, '离线模型或清单超限');
  const bytes = new Uint8Array(raw(catalog));
  requireAsset(await sha256(bytes) === MANIFEST_SHA256, '离线资产清单校验失败');
  const manifest = validateManifest(JSON.parse(decoder.decode(bytes)));
  const source = new Uint8Array(raw(model)).buffer;
  await verifyGLB(source, manifest.models[quality]);
  offline.set(manifest, {quality,source});
  return manifest;
}

export function closeLocalCatalog(manifest) {
  const entry = offline.get(manifest);
  if (entry) entry.source = null;
}

export async function loadModelBytes(manifest, quality = 'medium', {signal} = {}) {
  validateManifest(manifest);
  requireAsset(Object.hasOwn(RELEASE, quality), '未知角色精度');
  const model = {...manifest.models[quality]};
  const local = offline.get(manifest);
  if (local) {
    signal?.throwIfAborted();
    requireAsset(local.quality === quality && local.source, '离线包未包含此档位或已关闭');
    const data = local.source.slice(0);
    await verifyGLB(data, model);
    signal?.throwIfAborted();
    return data;
  }
  const origin = origins.get(manifest) ?? globalThis.location?.origin;
  requireAsset(origin, '请先从受控地址加载版本清单');
  const data = await readProtected(new URL(model.url, origin), model.bytes, signal, true);
  await verifyGLB(data, model);
  signal?.throwIfAborted();
  return data;
}
