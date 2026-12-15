import { zipSync, unzipSync, strToU8, strFromU8 } from 'three/addons/libs/fflate.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { inspectGLB, sha256 } from '../../packages/alan-character-assets/index.mjs';
import { JOINTS } from '../../packages/alan-character-core/catalog.mjs';
import { disposeAvatar } from './image-avatar-provider.mjs';
import { decodeGaussianBinding } from './gaussian-binding.mjs';

export const GAUSSIAN_PACKAGE = 'alan-gaussian-avatar/1';
const LIMITS = {'manifest.json': 8 * 1024, 'character.glb': 64 * 1024 * 1024, 'surface.agb': 8 * 1024 * 1024};
export const MAX_GAUSSIAN_ZIP_BYTES = 73 * 1024 * 1024;
const QUALITY = ['low', 'medium', 'high', 'ultra'];
const exact = (value) => value instanceof Uint8Array ? value : new Uint8Array(value);

export async function createGaussianPackage(glb, sidecar, { count, quality } = {}) {
 const model = exact(glb), surface = exact(sidecar);
 if (!model.length || model.length > LIMITS['character.glb'] || !surface.length || surface.length > LIMITS['surface.agb'] ||
     !Number.isSafeInteger(count) || count < 1 || count > 300000 || !QUALITY.includes(quality)) throw Error('高斯包资料超出支持范围。');
 const manifest = {
  spec: GAUSSIAN_PACKAGE, binding: 'AGB1', source: 'mesh-bound-local',
  quality, count, glb: { bytes: model.byteLength, sha256: await sha256(model) },
  surface: { bytes: surface.byteLength, sha256: await sha256(surface) },
  notes: ['配套资源，不是 GLB 的原生扩展', '几何和动画以 GLB 为准', '不是训练得到的 3DGS / 4DGS', '不包含输入照片'],
 };
 return zipSync({'manifest.json': strToU8(JSON.stringify(manifest)), 'character.glb': model, 'surface.agb': surface}, {level: 3});
}

function selfContainedGLB(bytes) {
 // Reject any resource reference before the loader can issue a network request.
 if (bytes.byteLength < 20) throw Error('角色 GLB 头无效。');
 const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), jsonLen = dv.getUint32(12, true);
 if (dv.getUint32(0,true)!==0x46546c67 || dv.getUint32(4,true)!==2 ||
     dv.getUint32(8,true)!==bytes.byteLength || dv.getUint32(16,true)!==0x4e4f534a ||
     jsonLen<4 || jsonLen>Math.min(bytes.byteLength-20,8*1024*1024)) throw Error('角色 GLB 头无效。');
 const doc = JSON.parse(strFromU8(bytes.subarray(20,20+jsonLen)));
 for (const list of [doc.buffers,doc.images]) {
  if (list!==undefined && !Array.isArray(list)) throw Error('GLB 资源清单无效。');
  if (list?.some(resource=>resource?.uri!==undefined)) throw Error('高斯包仅支持自含 GLB，不加载外部资源。');
 }
 if (doc.extensionsRequired?.length) throw Error('高斯包不支持额外的 GLB 解码扩展。');
}

export async function loadGaussianPackage(zip) {
 const bytes = exact(zip), encountered = new Set();
 if (!bytes.length || bytes.length > MAX_GAUSSIAN_ZIP_BYTES) throw Error('高斯包大小超出支持范围。');
 const files = unzipSync(bytes,{ filter: (entry) => {
  const cap = Object.hasOwn(LIMITS,entry.name) ? LIMITS[entry.name] : undefined;
  if (!cap || encountered.has(entry.name) || !entry.originalSize || entry.originalSize > cap || entry.size > bytes.length)
   throw Error('高斯包包含重复、超限或未知文件。');
  encountered.add(entry.name);return true;
 }});
 if (encountered.size !== 3) throw Error('高斯包缺少模型、清单或绑定文件。');
 const manifest = JSON.parse(strFromU8(files['manifest.json']));
 const mesh = files['character.glb'], surface = files['surface.agb'];
 if (manifest?.spec !== GAUSSIAN_PACKAGE || manifest.binding !== 'AGB1' || manifest.source !== 'mesh-bound-local' ||
     !QUALITY.includes(manifest.quality) || !Number.isSafeInteger(manifest.count) || manifest.count < 1 || manifest.count > 300000)
  throw Error('高斯包版本或能力声明不受支持。');
 for (const [bytes,ref] of [[mesh,manifest.glb],[surface,manifest.surface]]) {
  if (bytes.byteLength!==ref?.bytes || await sha256(bytes)!==ref.sha256) throw Error('GLB 与高斯绑定不匹配或文件已损坏。');
 }
 const character=await inspectLocalStudioGLB(mesh);
 const gltf={scene:character.root,animations:character.actions},stats=character.stats;
 let binding;
 try {
  binding=decodeGaussianBinding(gltf.scene,surface);
  if (binding.count !== manifest.count) throw Error('高斯数量与清单不一致。');
  return {root:gltf.scene,actions:gltf.animations,binding,stats,manifest};
 } catch (err) {binding?.dispose();disposeAvatar(gltf.scene);throw err;}
}

export async function inspectLocalStudioGLB(data){
 const mesh=exact(data);
 if(!mesh.length||mesh.length>LIMITS['character.glb'])throw Error('本地角色 GLB 大小超出支持范围。');
 selfContainedGLB(mesh);
 const buffer=mesh.buffer.slice(mesh.byteOffset,mesh.byteOffset+mesh.byteLength), stats=inspectGLB(buffer);
 if(stats.bones!==65||stats.morphs!==52||!JOINTS.every(k=>stats.joints.some(j=>j.name===k)))
  throw Error('只接收 Alan 兼容的自含 GLB：须保留 65 根规范骨骼和 52 个面部通道。');
 const gltf=await new GLTFLoader().parseAsync(buffer,'');
 return {root:gltf.scene,actions:gltf.animations,stats};
}
