# Alan V11 Character Studio · development checkpoint

Independent branch: `feature/alan-v11-character-studio`. The native editor baseline is `a19ac1f087b9511ae9eb1cc6708c76a0d78e88d0`. The formal site, main, and historical previews are not release targets for this work.

## Implemented for engineering review

- Actor Studio inside the existing editor at `?studio=character`. Same scene/animation/export path, with isolated audition and an editable timeline insertion. Model/wardrobe/face/pose/motion/render panels use actual Three.js viewport frames and capability-aware controls.
- The preserved 65-joint presenter can manage supported garment groups independently. The original mesh is retained, and covered parts have fitted replacements rather than exposing the absent mesh underneath. Treat reversal tests separately from visual clothing/body collision analysis.
- 60 pose studies and 30 motion scores are compiled to existing Scene IR. These are authored procedures, not 90 motion-capture assets or 90 visually accepted examples. The V11-qualified facial path refines the 12 core presets, staggering brow, eye/cheek and mouth timing while keeping existing audio/manual controls.
- Public-atlas facial geometry refit on actual skinned geometry. The publicly checked-in source is a development fixture, not the private V10: its base mesh has 9,796 vertices and 10,308 triangles. The old 1K and 2K preview assets are texture variants of the same mesh.
- Distinct-tier audit, digest-checked loading and bounded auto-tier policy. No true High or Ultra release tier is claimed by a passing fixture test.
- Qualified-model WebGL skin/eye/cloth lighting, and shader unit/swatch tests; a shader swatch is not a V11 portrait or physical subsurface-scattering validation.

## Still required before release

Recover the approved private source; author and visually accept the orbital, lip/oral, hair, apparel, and finger-fit revisions at each required camera angle. Compare all twelve expressions against the reference and validate geometry/contact during speech, walking, grasp and extreme deformation. Compare actual asset tiers and verify render/export from the same timeline, including one real Mac and one real iPhone. Classify headless Chromium/WebKit and software-WebGL measurements separately; do not infer physical FPS, memory, camera or battery from them. No WebGPU route is being claimed. The user-provided character sheet and restricted assets are not in this public branch.

## Delegation

Six parallel GPT-6.3 Astra workers under the available slot limit. Head geometry/topology/eyes-mouth used the `persistent` reasoning setting; wardrobe/hair/rig, expression/motion, material/render, UI/integration, and QA each used `ultra`. These settings are alternatives, not simultaneous. Root integrated, maintained evidence boundaries and controlled release.
