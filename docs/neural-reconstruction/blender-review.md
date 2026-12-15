# V3 Phase A · independent Blender check

## Scope

Dot Cloud, Blender 4.3.2 headless, CPU Cycles. Original synthetic source bytes
were matched across providers. TripoSR receives a separately reported real
U2NetP segmentation/crop from the same opaque PNG. V2.5 is the actual
independent procedural model created by its browser editor for that image,
not a hand-tuned surrogate or the prior Alan/G4 asset. Native comparison
normalizes displayed height (not underlying geometry) and uses the same
orthographic camera positions, common light, and sampling settings. The
learned source pose and the V2.5 bind stance are **not** pose matched.
No whole-person photograph, paid GPU, Apple device, hidden surface reference
or external publishing was used.

## Format and geometry

Stock Blender successfully reopened both saved native files without altering
the imported triangle and material records. Original worker GLBs were not
changed or replaced. Each file has a directly bound, nonconstant, packed
512x512 base-color PNG, with tested UVs; the decoded RGB byte SHA-256 matches
the worker's recorded neural texture SHA. No source photo has been embedded
in the native scene. A static PNG texture does not certify semantics.

| Study | TripoSR GLB digest prefix | Native render triangles | Geometric degenerates | Degenerate UV triangles | Connected components | Boundary / over-two-face edges |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| d01 · jacket / trousers / bag | b2d9b4659ca6 | 5,832 | 0 | 24 | 1 | 0 / 0 |
| d02 · blouse / skirt / eyewear | e2e18686152f | 6,416 | 0 | 17 | 1 | 0 / 0 |

Triangles/components above are measured in Blender. Component and edge
statistics use diagnostic positional welding to avoid counting GLB UV
seams as topology breaks; no vertices were welded in the actual asset.
Neither GLB includes a skin, animation, armature or morph channels.

## Independent visual review

- d01: the brick-red jacket, jade trousers, diagonal strap, and front pouch
  remain recognizable in the real shaded mesh; face details are smeared,
  hands are mitten-shaped, and the back extrapolates a strap/cloth pattern
  with no matching original view. Pouch/straps are not separate editable meshes.
- d02: purple blouse and green skirt survive and the frontal asymmetric
  silhouette is recognizable. The eyewear collapses into a broad painted
  band, facial details merge, and plaid becomes broken tonal blobs.
  The arm that appears near the hip in the frontal view visibly projects
  backwards in the quarter and side views. Frontal outline agreement is not
  sufficient to accept pose depth/contact.
- These are not evidence of visual identity, eyewear/cloth reconstruction,
  animation-quality facial topology, hidden surface truth, or a human test.

**Decision:** raw native import and texture checks pass; release-ready
appearance and rigging gate are not certified by these examples. Defer
retopology, skinning, face morphs, cloth, and deforming Gaussians until real
appearance superiority is established. Fitting a skeleton to the fused raw
shell would hide unresolved visual and pose-depth problems.

## Reproduce in the same environment

- `native-in neural INPUT.png OUTPUT.glb WORKER.json NATIVE_DIR` for an exact
  signed-off worker artifact; `native-in baseline` expects the browser receipt.
- `matched-views.py --source INPUT.png --neural NATIVE/inspection.json
  --baseline BASELINE/inspection.json --out PAIR_DIR` verifies digests,
  original source bytes and fixed camera settings before making a plate.
- `test-inspect-v3.py` generates a UV sphere as a contract fixture only. It
  was never used in V3 appearance review or labeled an inference result.
