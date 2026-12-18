# V1.1 · mobile review candidate G4-M2

**Opt-in test asset, not a replacement for the four signed-off Studio
entries.** This directory contains authoring and review tools only. There are
no private binaries, image captures, or download credentials here. A portable
package or SDK client expecting an original G4 digest must reject this file.

## Reproduce in an owner-controlled directory

Prerequisites: Node 24, project dependencies (`npm ci` at repository root),
a matching Playwright Chromium or an executable specified via
`ALAN_CHROMIUM`, Python with NumPy and SciPy. G4 below refers to a private
directory holding the original approved `closeup.glb` and `low.glb`; OUT is a
new owner-only directory outside the repository, not a web root. The generator
takes only the SHA-256-pinned closeup donor. No upload, HTTP server or
production publishing step is run by these tools.

```sh
set -eu
: "${G4:?Set G4 to protected owner directory}"
: "${OUT:?Set OUT to a new private directory}"
umask 077
mkdir -m 700 "$OUT"
P=tools/character-studio/lod-v11
npm ci --prefix "$P" --ignore-scripts
node "$P/build.mjs" --owner-only "$G4/closeup.glb" "$OUT/mobile.glb" > "$OUT/reduction.json"
node "$P/verify.mjs" --owner-only "$G4/closeup.glb" "$OUT/mobile.glb"
python -B tools/alan-v11/check_rank.py "$OUT/mobile.glb" --sha256 6708724a66cc036eb6d859cfb4c873294c809bf1c9497b51f9a6198be3125dba
node tools/alan-v11/check-wardrobe.mjs "$OUT/mobile.glb"
node "$P/review.mjs" --owner-only "$G4" "$OUT/mobile.glb" "$OUT/review"
```

The final command runs off-network in a new Playwright context, parses the
three GLBs and their actual embedded textures using Three.js and the Studio
binding, and saves 15 PNG triptychs plus aggregate metrics. **Left to right:
closeup donor, existing Low, mobile candidate.** All columns have the same
camera, evaluation time, lighting, tone mapping and render resolution. The
renderer and private data remain local. The SDK's release manifest and its
normal network loader are not changed; this authoring tool uses the local
GLTFLoader → preparePresenterSurface → bindRig path to inspect unreleased data.

## Why not a uniform triangle ratio?

The G4 mesh has UV charts sharing rest positions, a skinned lip boundary
meeting a separate oral lining, narrow eyelid seals and hundreds of locks.
A naïve first reduction (28,751 triangles) lost fine hair islands. It was
discarded. M2 fixes the lock roots, tips and opposing points on a guide ring.
It also protects corresponding lid/lash sample rows, oral contacts, field
peaks, small garment islands and garment extents. Attribute-aware edge
collapses weight the rest normals, UVs, weights and selected deformation
fields differently for each part. No draw or morph is dropped. Each retained
vertex selects the same source row across all base and target streams;
indices are then compacted, sparse deltas rebuilt and embedded textures
copied without a resolution cut. The candidate retains the authored scalp
undercoat, cap-compression shape and five wardrobe slots. The old Low is
used only as a comparison, never as a substitute donor.

## Local evidence (2026-12-15, not a release qualification)

Source SHA-256: `ae10846319fb76a83cffcc6194b2c414b6b192a3237bec26a54bbf5be37d3d27`.
Reproducible mobile SHA-256: `6708724a66cc036eb6d859cfb4c873294c809bf1c9497b51f9a6198be3125dba`.

| Metric | G4 closeup | G4 Low | Mobile M2 |
|---|---:|---:|---:|
| File bytes | 16,524,084 | 8,181,992 | 2,932,172 |
| All triangles | 248,722 | 91,858 | 29,600 |
| Submitted triangles, cap / bare | 128,410 / 239,902 | 67,404 / 86,238 | 22,305 / 26,820 |
| Vertex rows | 132,604 | 53,106 | 21,561 |
| Dense attribute + morph + index bytes¹ | 33,032,640 | 14,713,512 | 7,706,376 |
| Parse and rig bind, ms² | 355.4 | 190.2 | 120.6 |
| Synchronous draw upper median, ms² | 217.0 | 90.4 | 48.6 |

1. Sum of packed primitive stream sizes after sparse expansion, including
   repeated references, not measured VRAM, browser heap or texture memory.
2. One Linux Chromium 158.0.8127.0 / ANGLE SwiftShader software run, in the
   table's order, 420 × 420, real AA and WebGL2. Parsing excludes network and
   first draw. Walking and happy expression with cap, 4 warm-up frames then 16
   timed rig updates, renders and one-pixel readbacks. The upper median is
   sample 9 of 16 sorted times. Shared process, shader warming, CPU contention
   and synchronizing readbacks affect these numbers: **not interactive FPS,
   hardware GPU measurements, Safari, Mac or iPhone evidence**.

* Rebuild byte-identical. All 29 primitives, original materials, joint
  hierarchy and inverse-bind fingerprint retained. 65 skeleton nodes; the
  same 52 joints carry nonzero direct skin weights as in the donor. This is
  distinct from the independent numerical rank of **52 facial position
  fields** (minimum normalized Gram eigenvalue 1.50e-6). Gaze directions
  remain strongly anticorrelated, as in the source.
* All 987 protected eyelid/lash boundary and lining positions match in rest
  and every associated morph. Retains 393 scalp/strand islands, 136 brow
  islands. Numeric wardrobe regression: 5 slots, 12 expressions, 60 poses,
  30 actions sampled across 162 trials; 35,802 finite vertex checks.
* Khronos glTF Validator 2.0.0-dev.3.10 with no diagnostic truncation:
  **0 errors, 1,193 warnings** for M2, compared with 0 errors and 4,160
  warnings for donor. Eight inherited non-root skin-node warnings in each;
  remaining 1,185 vs 4,152 are unused joint indices with zero weight.
  Skin hierarchy and original weight rows were preserved, not sanitized.
* Actual render inspection: the full silhouette and the 12 frontal expression
  poses remain recognizable. The side view shows a more angular earlobe,
  chin and hand. Bare-hair peaks and brow tips are harder, with thin seams
  visible between locks in enlargement. The strong side laugh silhouette
  still inherits a sharp mouth edge. Use for medium/wide review, not
  close-ups. No guarantee of collision-free arbitrary pose combinations.
  Keep this candidate separate pending hardware, gait and close-up signoff.
