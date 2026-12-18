# V3.0 independent input and comparison protocol

## Input and freeze gate

- Development: 20 original synthetic SVG figures rasterized to PNG. D01 and D02 were chosen for development smoke before any output. Their original opaque PNGs are the end-to-end controls; D02's separately named alpha variant is an author-segmented control, not an alternate source for an opaque run. Compare identical file bytes and input SHA-256. Record preprocessing separately.
- Holdout: 10 original illustrations sealed separately. Before freeze share only count, source type and sealed-manifest SHA-256, not images or labels. Log engine/weights/configuration hashes, executable command, presets and fallback policy before selecting a representative subset or revealing any holdout. Retire any leaked/tuned case from the evaluation rather than quietly treating it as held-out.
- This is a case split from one authored-art generator, not a held-out generator or a real-person dataset. Neither photographs nor photo-realism claims; the test does not measure person identity. Permission protection and operational separation are not adversarial secrecy on a shared same-owner computer.
- Mark attempted cases success, unsupported, error, or not run, preserving reason and stage. Never call the prepared corpus or one/two smoke reconstructions a 20/10 inference benchmark. Any fallback must be explicit, not counted as a real neural result.

## Fair measurement

1. Use the same input file. Do not give one engine manual outfit corrections not available to the other. Record prompts, parameters, preprocessing (including removed background and masks), mode actually executed, elapsed time and peak memory/hardware when measured.
2. Compare renderings of the actual exports under neutral shared lighting. Use documented model axes and fixed, explicit camera rules. No frame cherry-picking, angle search or per-axis scaling to maximize a score. If camera or pose differs report that fact, and report full-outline overlap as joint pose + visible shape, never anatomy-only. A silhouette normalized by the foreground bounds needs its estimated transform recorded. A pose-independent comparison needs a fixed ROI or matched output pose.
3. Show the observed input view and additional renders for geometry consistency/holes. Unseen sides and backs are not match evidence. Keep clipping/occluded regions out of objective masks, and distinguish observed themes from guessed closures, seams or back details. Compare apparent left/right unambiguously with mirror handling. Do not count blank, near-empty or nontransparent beauty images as silhouette masks.
4. Audit SHA-256 of both source and returned bytes, topology, materials, URI references and actual changed geometry across subjects. A real static mesh is not automatically rigged or animatable. Verify bones, facial controls and action behavior only when they are explicitly claimed. A short smoke success in a lab is not a ready user-facing preview.
5. Use score-masks.py for a ground-truth source alpha mask and an actual transparent render. Fixed alignment is preferred; upright-bbox is one uniform scaling and translation rule, not unseen/metric reconstruction. Whole-body overlap is separate from per-clothing category, accessory and visual artifacts.

## Rubric (case-wise 0, 1, 2 or N/A, not an identity average)

| Measure | 2 | 1 | 0 | N/A / separate evidence |
|---|---|---|---|---|
| Observable shape | same-view head/body outline and proportions match | broad silhouette but notable localized mismatch or simplification | wrong/generic silhouette, not the uploaded subject | separate mask IoU/Dice; no comparable pose/angle is not an anatomy score |
| Outfit geometry | visible top/bottom categories plus sleeve, hem and coarse layering agree | broad category, but approximate edge/topology/layers | wrong or missing major garment, or clothing existing only as flat paint | score top/bottom separately; cropped/occluded parts N/A |
| Color/pattern | visible regional colors and any authored pattern appear consistent | mostly visible colors; missing/misplaced details | major color swaps or hallucinated print | compare like lighting and separately from geometry |
| Accessories | correct visible accessory, approximate shape and location; no invented object | partial/material or offset approximation | missing/invented object, incorrect placement/side | unseen pieces N/A; known no-accessory case testable |
| Artifacts/hallucinations | no major nonmanifold-looking gaps, floats, repeated defaults or pasted-only parts | localized visible artifact; not mistaken for observed facts | major missing or invented geometry | unseen surfaces may be approximated only when labeled; never matched truth |
| Asset integrity | parses, responds as claimed, and independently validated input→output trace | valid static mesh; rig/face/anim scope explicitly limited | corrupted artifact or unsupported claimed controls | static-only implementation receives N/A for animation, not fake bones or failure |

Report raw rows and valid counts, not a universal percentage. Include first-photo same-input renderings, failures, skipped cases, time and memory when obtained from the same execution scope, source and exported SHAs, and what **cannot** be verified. Source-derived example assets stay local except approved named synthetic release artifacts. Nothing here evaluates real-person identity, production performance, complete garment fidelity, or 4D motion.
