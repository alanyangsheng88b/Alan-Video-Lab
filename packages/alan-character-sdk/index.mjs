// Native ESM. Scene ownership stays with the caller. The release tarball
// bundles the rig solver and catalogues, leaving only Three.js as a peer.
export const SDK_VERSION = '1.1.0';
export {loadCharacter} from '../alan-character-runtime/index.mjs';
export * from '../alan-character-core/index.mjs';
export {loadManifest,validateManifest,inspectGLB,verifyGLB,loadModelBytes} from '../alan-character-assets/index.mjs';
export {loadCharacterPackage,inspectReleaseZIP,restoreReleaseZIP,exportReleaseZIP} from '../alan-character-export/index.mjs';
export * as timeline from '../alan-character-timeline/index.mjs';
export * as viseme from '../alan-character-viseme/index.mjs';
