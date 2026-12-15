# Alan Character Export v1

This is the Studio's optional local publisher, separate from the runtime SDK. It
runs in a secure context on the owner's device. Each export uses the approved
source bytes already held by the SDK and the active solver, **never** a public
fallback. Nothing is uploaded. Private releases are **not encrypted**. Do not
store outputs in Git or on open file hosts.

```js
import { exportCharacterGLB, exportAnimationGLB, exportReleaseZIP,
         inspectRelease, restoreRelease } from './packages/alan-character-export/index.mjs';

actor.pause(); // freeze edits while the promise is pending
const full = await exportCharacterGLB(actor, {fps:30});
const receipt = await inspectRelease(full); // SHA-256, clip, animated joints, shape count
const motion = await exportAnimationGLB(actor);
const portable = await exportReleaseZIP(actor); // unencrypted, owner-local ZIP
await restoreRelease(actor, full); // validate and restore against pinned source
```

- **Character:** self-contained glTF 2.0 binary. Retains sparse shapes, atlas
  images, 65-joint skeleton, inverse binds, 52 standard channels plus the
  original visemes and corrective targets. The current pose, active garment
  cut, visibility, fitted alternate meshes, and one sampled clip are baked.
  Non-portable skin and cloth shaders become standard PBR approximations.
  No video timeline, camera, stage or host transforms are baked.
- **Motion:** no meshes, skin or textures. 65 named joint targets plus the
  Armature parent, intended to drive the complete character in a Three.js
  AnimationMixer. A bare motion clip does not carry standard glTF weight
  tracks because they require meshes. The embedded recipe can reconstruct
  facial controls in the Studio. A motion import preserves the recipient's
  outfit, placement, material multiplier and quality.
- **Timing:** one cycle at the selected speed, not an infinite loop. At 1.25×,
  a 4-second take plays back in 3.2 seconds, including endpoints (97 samples
  at 30 fps). Use 1× playback in third-party viewers. Host transport,
  transient live crossfades, lighting and camera are not timeline channels.
  Maximum 3,601 samples and 32 MiB per GLB.
- **ZIP:** contains character.glb, motion.glb, release.json with SHA-256
  checksums / skeleton / channels / material and texture inventory / source
  pin / state, plus README.zh.md. Extract before importing a GLB.
- **Trust:** asset.extras.alanIntegrity covers the exact GLB bytes with this
  64-hex field replaced by 64 ASCII zeroes. This detects corruption; it is
  not a signature. Studio import restores only a bounded, typed recipe against a
  known-good model. Untrusted import bytes are not fed to arbitrary glTF
  loaders, network resolvers or script execution. For independent playback
  of a trusted export use GLTFLoader and AnimationMixer.

## Checks

```sh
node --test packages/alan-character-export/codec.test.mjs
# Owner only, using approved originals outside the source tree:
node packages/alan-character-export/verify-private.mjs LOW.glb MEDIUM.glb CLOSEUP.glb V112.glb
node packages/alan-character-export/verify-private.mjs --examples NEW_PRIVATE_OUTPUT MEDIUM.glb
```

Verification uses the production rig and real Three.js GLTFLoader,
AnimationMixer and image decoding in Node. It compares world transforms,
skinned vertex positions and eye, tongue and facial weights at sampled times,
retargets the motion to the full actor, and rejects corrupted bytes. The
second command with --examples creates only the verified 4-second greeting
GLBs and their checksums. It requires a new directory outside the checkout.
