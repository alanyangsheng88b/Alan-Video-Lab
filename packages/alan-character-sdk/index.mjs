// Native ESM. Scene ownership stays with the caller. The release tarball
// bundles the rig solver and catalogues, leaving only Three.js as a peer.
export const SDK_VERSION = '1.2.0';
export {loadCharacter} from '../alan-character-runtime/index.mjs';
export * from '../alan-character-core/index.mjs';
export {loadManifest,validateManifest,inspectGLB,verifyGLB,loadModelBytes} from '../alan-character-assets/index.mjs';
export {loadCharacterPackage,inspectReleaseZIP,restoreReleaseZIP,exportReleaseZIP} from '../alan-character-export/index.mjs';
export * as timeline from '../alan-character-timeline/index.mjs';
export * as viseme from '../alan-character-viseme/index.mjs';

export * as command from '../alan-character-command/index.mjs';
export * as director from '../alan-character-director/index.mjs';
export * as interaction from '../alan-character-interaction/index.mjs';
export * as composer from '../alan-character-composer/index.mjs';
export * as acting from '../alan-character-acting/index.mjs';
export * as motionLibrary from '../alan-character-library/index.mjs';
export {CHARACTER_TOOLS,createCharacterToolSession} from '../alan-character-tools/index.mjs';
