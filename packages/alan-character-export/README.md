# Alan Character Export 1.1 / Publication 2

This is the Studio's optional local publisher, also exported through the runtime SDK. It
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
  pin / state, plus README.zh.md, the pinned catalog and a compact source delta.
  This is an **owner-only, unencrypted, source-recoverable** publication of the
  selected LOD. Other tiers are informational pins, not silent network fallbacks.
  The raw GLB freezes wardrobe/material at the authored frame. The offline SDK
  replays wardrobe keys along with body, hands, gaze, speech and expression.
  Local audio, full edit history, viewport and other project data are not packed.
  Save a separate editable Studio project and retain original audio for authoring.
- **Trust:** asset.extras.alanIntegrity covers the exact GLB bytes with this
  64-hex field replaced by 64 ASCII zeroes. This detects corruption; it is
  not a signature. Studio import restores only a bounded, typed recipe against a
  known-good model. Untrusted import bytes are not fed to arbitrary glTF
  loaders, network resolvers or script execution. For independent playback
  of a trusted export use GLTFLoader and AnimationMixer.

## Local playback in another app

```js
import {loadCharacterPackage} from 'alan-character-sdk';
const player = await loadCharacterPackage(await file.arrayBuffer(), {
  scene, expectedSha256 // optional pin from a trusted, separate receipt
});
player.play();
player.update(deltaSeconds); // call each render frame
player.seek(0.5); // actor time, seconds
player.actor.setExpression('smile', .9); // same editable SDK actor
player.dispose(); // release GPU resources and revoke the local source
```

Only the selected tier can be recovered. A bounded STORE reader checks file
names, lengths, CRCs, both GLB checksums, the release manifest and the rig.
The ALD1 sidecar stores the original GLB header and sparse original 32-bit
words changed by joint normalization. **Only** after the recovered BIN + header
and catalog match their SDK-pinned SHA-256 does the loader decode the source.
Archive GLBs themselves are not handed to an untrusted runtime loader. The
catalog's existing relative paths are inert in this mode. A ZIP receipt is not
a signature: pass an independent expectedSha256 for exact publication identity.
Only the Studio's own unmodified STORE archives are accepted. Import a V1 ZIP
with restoreReleaseZIP(actor, bytes) and authorized original assets before
re-publishing for offline use. New ZIPs use stable x.y.z versions; the selected
asset revision and the publication version are distinct.

## Checks

```sh
node --test packages/alan-character-export/*.test.mjs
# Owner only, using approved originals outside the source tree:
# Keep low.glb, medium.glb, closeup.glb and v112.glb together in INPUT.
node packages/alan-character-export/verify-private.mjs INPUT/{low,medium,closeup,v112}.glb
node packages/alan-character-export/package-example.mjs INPUT NEW_PRIVATE_ZIP_OUTPUT
node packages/alan-character-export/verify-private.mjs --examples NEW_PRIVATE_OUTPUT MEDIUM.glb
```

Verification uses the production rig and real Three.js GLTFLoader,
AnimationMixer and image decoding in Node. It compares world transforms,
skinned vertex positions and eye, tongue and facial weights at sampled times,
retargets the motion to the full actor, and rejects corrupted bytes. The
second command with --examples creates only the verified 4-second greeting
GLBs and their checksums. It requires a new directory outside the checkout.

## Version 1.2: constrained props in a publication

```js
const opts = {version:'1.2.0', fps:30, sceneData:approvedProject.scene};
const full = await exportCharacterGLB(actor, opts);
const clip = await exportAnimationGLB(actor, opts);
const zip = await exportReleaseZIP(actor, opts);
```

Pass the **same authorized scene recipe** at all three entry points. No host
camera, shell, DOM, arbitrary mesh, script or external URL is included. A
bounded vocabulary of interaction objects and time-stamped events is checked
against the command schema before baking. Full GLB includes the procedural
meshes, their sampled TRS and the validated scene recipe. The mesh-free clip
contains the same constrained joint samples but no prop geometry or scene.
Use the full GLB or ZIP to restore a Studio project with props, not a bare
clip retarget. The approved source asset pin, GLB integrity stamp, manifest
file digests and offline delta validation apply unchanged.

Read `receipt.sceneData` on full GLB import, or `receipt.manifest.sceneData`
on ZIP import. Legacy actor-only takes have neither. In a new host use
`loadCharacterPackage`, mount **player.root** (which also owns props), and
call the player's `seek`, `play` and `update` methods rather than advancing its
actor directly. The player replays whitelisted procedural definitions from
verified metadata, not an untrusted glTF scene. The SDK compatibility floor
is 1.2.0 when the package includes such a recipe.
