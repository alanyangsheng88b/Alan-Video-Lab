// Serialized SceneIR wardrobe options are independent of Three.js and the mesh.
export const WARDROBE_PARTS = Object.freeze(['cap','shirt','shorts','leftShoe','rightShoe']);
export function normalizeAlanWardrobe(value) {
  const result = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const key of WARDROBE_PARTS) {
    if (Object.hasOwn(value,key) && (value[key] === 'off' || value[key] === 'studio')) result[key] = value[key];
  }
  return result;
}
