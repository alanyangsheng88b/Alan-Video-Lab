import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadModelBytes} from '../alan-character-assets/index.mjs';
import {preparePresenterSurface} from '../../src/presenter-finish.mjs';

// Scope the cache to an explicit release object. No localStorage, Cache API,
// public fallback or URL-only cache can revive a previous owner's model.
const pools = new WeakMap();
function releaseSource(gltf) {
  const objects = new Set(), bitmaps = new Set();
  gltf.scene.traverse(node => {
    if (node.geometry) objects.add(node.geometry);
    if (node.skeleton) objects.add(node.skeleton);
    for (const mat of [node.material].flat()) {
      if (!mat) continue;
      objects.add(mat);
      for (const item of Object.values(mat)) {
        if (!item?.isTexture) continue;
        objects.add(item);
        if (item.image?.close) bitmaps.add(item.image);
      }
    }
  });
  for (const item of objects) item.dispose();
  for (const item of bitmaps) item.close();
}

// Every actor gets its own cloned skeleton, materials, and morph weights.
// Keep immutable attribute streams / texture images until the *last* release.
export async function acquire(manifest, quality, signal) {
  signal?.throwIfAborted();
  let pool = pools.get(manifest);
  if (!pool) pools.set(manifest, pool = new Map());
  let entry = pool.get(quality);
  if (!entry) {
    const controller = new AbortController();
    entry = {users:0, controller};
    pool.set(quality, entry);
    entry.pending = (async () => {
      const bytes = await loadModelBytes(manifest, quality, {signal:controller.signal});
      const gltf = await new GLTFLoader().parseAsync(bytes, '');
      try {
        controller.signal.throwIfAborted();
        preparePresenterSurface(gltf);
        entry.gltf = gltf;
        return {gltf, bytes};
      } catch (error) {
        releaseSource(gltf);
        throw error;
      }
    })();
  }
  entry.users++;
  let active = true;
  const release = () => {
    if (!active) return;
    active = false;
    if (--entry.users) return;
    pool.delete(quality);
    entry.controller.abort();
    if (entry.gltf) releaseSource(entry.gltf);
    entry.gltf = entry.pending = null;
  };
  // Do not abandon other consumers if just one quality switch is cancelled.
  let cancel;
  try {
    const aborted = new Promise((_, reject) => {
      cancel = () => reject(signal.reason);
      signal?.addEventListener('abort', cancel, {once:true});
    });
    const data = await Promise.race([entry.pending, aborted]);
    signal?.throwIfAborted();
    return {...data, release};
  } catch (error) {
    release();
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
