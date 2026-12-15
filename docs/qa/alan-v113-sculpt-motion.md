# Alan V11.3 sculpt and motion review

## Baseline and authorization boundary
- Exact V11.2 branch baseline: `f35c2fbdec59e297f1554ad2a8165938d726ceb8`.
- V11.2 owner release version 2 is retained as rollback. Medium/Low/close-up bytes were downloaded from that owner's protected sample manifest and each checked by size and SHA-256 before use. The reference sheet, video project and binary models stay outside public GitHub.
- Existing `main`, production and unrelated previews are not part of this change.
- In the native character studio, V11.2/V11.3 comparison shares camera, pose time, light rig and active draft. The original reference control is labeled and separate from rendered assets. A V11.3 sample may read a V11.2 autosave as a starting point without writing to its old slot.

## Findings that were reproduced
- Short hair: old separate broad lofts formed rounded petal/plate shapes across the ridge and through the rear profile instead of a tapering layered sweep. Capture the rear as well as the front; the cap, making fine hair hard to see, is not a valid only view.
- Skin: on exact V11.2 Medium, the cheek texture and nearby sample were essentially the same sRGB values and no vertex COLOR_0 was present. Three local shader tints accumulated. In the matched material-only test on the native face pass, unlit red contrast fell from +12.1 to +1.7 sRGB code levels and beauty draw from +16.1 to +5.3; the unmarked V11.2 checks remained pixel-identical. Independent same-lens 15×15 samples measured cheek-to-neighbor CIELAB a* differences 6.75→1.50 and 8.95→2.84, with forehead 9.18→9.22 and T-shirt 1.62→1.62. These local render samples are not a whole-model color score or hardware calibration.
- Walk: some heel vertices originally carried about 21% lower-leg and 2% upper-leg weight. A foot-bone lock could not keep that visible sole still; root travel and upper-body motion were also not synchronized. Assess the skinned sole, not just the ankle or IK target.
- Cap: patchy sport-cap imports came from regenerated normals after topology/material splitting. Authored seams/edge and metal buckle are a separate GLB part, with original skeleton and all five costume slots retained; hide that detail when its intended cap is removed or replaced.
- The old full CI ended after 172/200 browser checks within the 25-minute budget; no failure was reported before termination, but it was not green. Budget increased, no assertions or browser coverage removed.

## Scope and acceptance
Don't treat triangle counts, formal projection checks, a still image or a shader-only preview as visual acceptance. Approve separately: shape matching; real browser controls; sufficient on/off cap clearance; foot contacts in motion; and hardware results. The highest candidate is still not an approved Ultra master.

## Implementation record
- GPT-6.3 Astra, persistent: groom/brow authoring; independent walk and footwear contact.
- GPT-6.3 Astra, Ultra effort: facial geometry/face behavior; skin/PBR; cap/wardrobe; adaptive preview raster; independent visual and action QA. These are separate settings, not a claim of two efforts enabled simultaneously.
- A second editor GL context initially caused the shared cloud Chrome target to crash under concurrent workload. V11.3 private character review now suspends and releases the covered main renderer after any in-flight draw, then marks the unchanged timeline for a redraw on close. No project state is discarded.
- The final inspection mode has bounded extra samples only for paused mobile close-ups, with its raster budget separately checked from interactive playback. Real iPhone performance remains unknown.
- Rebuild each private tier separately using `python3 -B tools/alan-v11/assemble_v113.py --owner-only INPUT.glb OUTPUT.glb --sha256 EXACT_INPUT_SHA`. This composes face shape, actual embedded groom/brows, local sole weighting, removable cap detail, and the aligned lid material. It does not publish anything.

### Final G4 owner bundle
The three files share the same verified skeleton signature, morph coverage and independent compatible geometry: Low 91,858 triangles / 8,181,992 bytes; Medium 158,320 / 12,003,932 bytes; close-up candidate 248,722 / 16,524,084 bytes. Texture dimensions and a larger mesh are not an approval for cinematic Ultra. The actual groom embeds tapered cocoa locks, directional groove normals, independently moving eyebrow fibers, cap compression, and a covered short-hair underlayer. Remaining close-up limitations: some front root scallops, slightly too thick fan groups, and a hidden open underside on the scalp lining.

The 4-view motion evidence uses G3 Medium with the cap on. G4 changes only the hidden `Alan_V113_SweptLocks` mesh; the other 28 mesh groups (including their indices, skeletal weights and sparse fields) and bind matrices are unchanged. On a height-2.8 scene at 60 samples/s, visibly planted sole peak horizontal speed is 0.000257 scene units/s (old reference 0.068048), lowest measured penetration ~0.00000127 (old reference 0.003619), and cycle-cut root-relative joint delta 0.00338 (old reference 0.26607). Data are checks in scene coordinates, not SI, real render FPS, a physical floor sensor or a claim that all turns and grasp actions are ready.

Extreme side laughter still can show a dark region below the upper lip and a sharp edge. Whole-body clothing drape and true cinematic Ultra remain open. The private build keeps the genuine V11.2 rollback; production and main are untouched.
