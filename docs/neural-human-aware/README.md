# V3.2: independent human-part candidates

This change is a release of isolated, inspectable experiments, **not** a
replacement for the editable V2.5 character or the V3.0/V3.1 defaults.
A visible geometric change, independent finger test, or successful 3D export
does not establish identity, anatomy, or natural animation quality.

## An actually working private two-view path

Chromium 158 on the Dot's Linux CPU uploaded two independently rendered
views of one test mannequin, using the owner-authenticated API and opt-in
dual-view consent. The worker ran the real pinned TripoSR neural checkpoint
for the front image and sampled each supplied texture view with an independent
depth/occlusion mask. In the exported asset a rear red patch appears once the
rear photo is supplied; vertex positions, normals, UVs and indices are exactly
the same as the single-image control. Tests: [browser](native-paired.json),
[single-photo control](native-front-only.json), [geometry check](paired-check.json).
No upload is sent to external inference services. Browser dimensions were
emulated, not tested on Mac/iPhone hardware.

The two native smoke times were 33.145 s for paired and 40.552 s for single
runs, different process starts/host load and **not** a speed claim. The preview
gallery does not run a Worker; see [private Docker/Worker setup](../../server/character-reconstruction/README.md).
Final GitHub image smoke builds and imports dependencies without downloading
weights; this trained checkpoint was evaluated in the native Worker, not in that
container. No paid API, GPU, or Mac inference used.

## Explicit gates
- Keep source geometry and before/after available. A collar, glasses line, or
  painted nose is not independent 3D anatomy.
- Source-only colors are not proof of PBR or true reflectance. Compare matched
  lights; changing relighting parameters does not add unseen geometry.
- Skinning accuracy is evaluated on the real exported mesh after reload; the
  V2.5 rig's controls do not by themselves recreate a new actor.
- Faces, inferred hands and materials remain independent candidates; no claim
  of 52 validated expressions, production-ready cloth, learned 3DGS, or 4DGS.

## Evidence and numeric boundaries
- [Face candidate](face.json): true local depth changes with texture retained.
  Independent white-model rendering still showed a hard line across the cheeks
  and a wedge-shaped nose in profile. No automatic production promotion.
- [Hand study](hands.json): inferred an independently weighted topology on
  one source that shows mitt-like hands. Across 81 time samples, the tested
  closed/curl/point sequence had no nonadjacent surface triangle crossings in
  the hand check and no cuff displacement. Object-contact, anatomy and
  different hidden hand poses remain unknown.
- [Regional motion](region-motion.json): manually supplied forward-bend
  hypothesis, constrained skin weights and two portable clips. On this case
  native Blender vs GLB worst displacement in wave improved .04978→.01432
  in source-model units. Matched-frame LBS torso-strain P95 improved .7797→.0505. LBS/DQ comparison is separate; DQ can reduce elbow
  distortion but changed shoulder behavior and is not a glTF promise.
- [Materials](material.json): under one fixed lamp, visible-region RGB error
  improved 35.043→32.593 on a 0–255 scale; the unlit result was unchanged.
  Eyewear cleanup reduced duplicate painted rails on the tested illustration.
  This material estimate does not separate arbitrary lighting from surface
  reflectance and is not general color accuracy.

Latest independent Blender blind check: both new pictures were rejected as
Shoulder not resolved by the regional arm fitting at the tested controls.
No pose/rig output was substituted, and this is not an arbitrary-user auto rig.
