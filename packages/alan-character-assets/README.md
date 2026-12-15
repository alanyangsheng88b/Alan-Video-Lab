# Alan Character Asset Specification V1

`alan-character-asset/1` is the pinned description of one owner-authorized release. It
is not a content-discovery API. The first release is Alan `11.3.0`, revision `g4`,
with a Medium V11.2 comparison asset. Do not resolve “latest” at playback.

## Source of truth

- Keep the four original binaries in owner-controlled storage, not in the source,
  npm package, public preview tree, analytics, tests, or desktop browser storage.
  The public code contains integrity fingerprints, not credentials or asset bytes.
- All consumers of the deployed suite use **one** protected manifest and the same
  content-addressed GLBs. A second authorized deployment can stage a byte-identical
  immutable snapshot, not separately edited derivatives per host. The
  `/private/` prefix and SHA filenames are not authentication.
- Protect the entire origin at the HTTP layer: test both signed-in and signed-out
  requests to the manifest and **every GLB**, including the comparison. A host that
  serves any of the bytes anonymously is not an eligible destination. Never use a
  public CDN as a fallback. Treat all downloaded models, exports and captures as private.
- The SDK verifies release integrity and compatibility, **not** platform access
  control. The site owner can save local files. The protocol cannot revoke copies
  already made. No license to redistribute Alan follows from the open-source code.

## Deterministic, owner-only staging

From the repo root with the locked dependencies installed:

```sh
node packages/alan-character-assets/verify-owner.mjs "$PRIVATE_SOURCE"
node packages/alan-character-assets/stage.mjs "$OWNER_DIST" \
  "$PRIVATE_SOURCE/low.glb" "$PRIVATE_SOURCE/medium.glb" \
  "$PRIVATE_SOURCE/closeup.glb" "$PRIVATE_SOURCE/v112.glb"
```

Both directories are outside Git. The second command verifies all inputs before
creating a new `private/` under the build target; it will not replace an existing
nonempty release. It is not a deployment command. The first command uses the real
binaries and a stubbed in-memory HTTP transport; it cannot certify a live host's ACL.
Public CI uses `node --test packages/alan-character-assets/assets.test.mjs` without
needing private fixtures.

## Wire contract

- `id`, `version`, `revision`, `spec`, `source`, `compatibility`: stable character,
  version and runtime identity, baseline/source commits, owner-only scope and
  no redistribution. `models` keys: `low`, `medium`, `closeup` (candidate, **not**
  approved Ultra) and `v112` (previous Medium). `defaultQuality` is Medium.
  Each entry has a version, same-origin URL, exact byte length, SHA-256, topology
  hash, triangle breakdown, counts, material-to-texture indices, embedded image
  references with measured dimensions and per-mesh ordered target-name mappings.
- `space`: right-handed, +Y up, +Z forward, +X subject left, ground origin,
  metres, nominal one-metre bind height. Scene placement or render scale does not
  rewrite the source bind. Time is seconds; rotations in the SDK are radians.
  `rig.joints` preserves source order and parent names. Rest transforms and inverse
  binds remain in glTF. The SHA-256 rig signature is the existing
  `tools/alan-v11/audit-tiers.mjs` calculation over the joint tree, local
  transforms and packed inverse binds, not a count-only compatibility test.
- `channels` lists the 52 standard subject-relative controls. Auxiliary visemes,
  mouth correctives and cap compression are **not** counted as standard channels.
  The build checks real nonzero target data and the release hash; it does not
  infer artistic quality or independence from just the number of names.
- `wardrobe` lists five slots. Storage names `default` / `studio` / `off`
  map to SDK values `true` / `'studio'` / `false`. `expressions`,
  `motion.poses` and `motion.actions` identify 12 / 60 / 30 recipes. None of
  the four source GLBs includes a baked clip. The runtime evaluates the versioned
  recipes; the export package creates a separate GLB with actual animation data.

## Consumption and upgrade

```js
import { loadManifest, loadModelBytes } from './packages/alan-character-assets/index.mjs';
const manifest = await loadManifest();
const bytes = await loadModelBytes(manifest, 'medium');
// bytes: verified, self-contained GLB ArrayBuffer. Pass to GLTFLoader.parseAsync or SDK.
```

Use the same `Manifest` object while the session is active. Both reads disallow
redirects and foreign origins. HTTPS is required except for loopback development;
browser fetch uses same-origin credentials, no-store and bounded streams. Exact
manifest bytes (compact UTF-8 JSON plus one LF) and every original model digest
are locked in the SDK. The non-network `inspectGLB` is a structural reader, not
an authenticity claim. Use the export package for user-generated release files.

For a new version, audit the new assets and recipe catalog, pin their hashes
and the manifest digest in a reviewed change, rebuild SDK and private staging,
run the import/export checks and inspect the rendered result before activating.
Rollback reactivates the previous complete protected build and matching SDK;
never replace bytes behind an old digest URL or change the baseline Video Lab site.
