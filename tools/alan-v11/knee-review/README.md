# Alan G4 knee wall study (not a released fix)

**Never enable in the product by default.** The approved owner GLBs, their checksums, the production model catalogue, exported videos, and the deployed workspaces are unchanged. This development harness opens already-authorized G4 files via the existing SHA-pinned SDK; it does not contain/down­load GLBs, credentials, source textures, or owner screenshots. It serves only a local test folder on an ephemeral loopback port.

## Finding

The true G4 root atlas has 48 triangles (33 welded vertices) per leg island. All three display tiers retain the very same two inherited leg islands. Lower and upper edge rings sit at roughly 92–101 mm and 263–279 mm in the metre-space bind pose. The 216.69 mm knee joint lies between those rings with **no intermediate knee geometry**. The shorts main shell has 436 triangles, 220 vertices welded at 10 µm, and no open welded edges. In the authored `press` pose, the garment is not literally torn; the existing thigh-to-ankle skin strip cuts across the bent limb and exposes dark cuff interiors. This also occurs before XPBD is applied.

## Experimental change

On the two matching G4 skin chart islands only, replace 64 long, knee-spanning triangles with 1,216 indexed triangles. Interpolate actual atlas UVs barycentrically within each original face, retain the original upper closure and cuff attachment, and blend through the verified leg and upper-leg rigid transforms around the real knee. Do not change the skeleton, bind hierarchy, surface asset bytes, original state, original materials, garment geometry, or LOD state. The original GPU topology is used again when the view is toggled off. No caps, patches textured as skin, or 2D slideshow hide the opening.

The leading skin vertex of the inspected knee band at the *same authored frame* (104.94° knee bend, press frame 48) moves forward in world Z from 12.49 to 62.69 mm on the left and 11.75 to 61.91 mm on the right; knee center is at 44.62 mm for each side. These are geometric sample coordinates, not penetration or cloth accuracy numbers. In Chromium 158 software WebGL, 18 owner-only Medium renders (nine matched baseline/candidate pairs) showed clearly improved front/quarter/side cuffs and a similar rear near the cuffs. The fabric rims still appear cornered and the upper dark folded strip is visible. No real hardware or XPBD/garment export improvement is claimed.

### Negative acceptance

The candidate's post-deformation wall **self-intersects** at non-adjacent triangles: 133 proper crossings at frames 24 and 72 and 92 at frames 36, 48 and 60, reproduced on all three tiers. This calibrated check excludes coplanar overlaps/tangencies and shared-vertex neighbors; it is not a complete cloth-vs-skin collision test. The candidate **fails production visual/topology acceptance**, despite the clearer silhouette. Do not replace the approved model or hide the negative result. Next iteration needs a continuous knee centerline with curvature-limited inside tissue compression/weight correction, followed by a separate cloth contact, export/re-open, and real movement sweep. Coat/waist coverage and material fidelity remain outside this result.

Other completed checks across all real tiers: 64 expected welded knee-patch boundaries (four unchanged 16-edge rings), no non-manifold edges or repeated-corner faces in the experimental wall, exact seam endpoint displacement 0, no source-UV triangle violations, max UV float32 interpolation error 2.98×10⁻⁸, actual source SHA unchanged, deliberately corrupted bytes rejected, 65 named bones and evaluated rig/project state unchanged across 27 frame samples. These checks do not cancel the crossing failure.

## Reproduce locally

Use the original authorized SDK catalogue folder as input: exact `manifest.json` and same digest-named model files. Never add the input, report, images, or browser build to GitHub. Node dependencies come from this repository's pinned lockfile.

```sh
node tools/alan-v11/knee-review/check.mjs /private/local/catalog /private/qa/g4-knee-report.json
ALAN_CHROMIUM=/path/to/cpu-chromium node tools/alan-v11/knee-review/browser.mjs /private/local/catalog /private/qa/g4-medium-render medium
```

The browser run uses the existing G4 SDK and native stage lighting/cameras, blocked outbound page requests, no accounts/AI/GPU calls, and an output path that must not already exist. With `ALAN_CHROMIUM` omitted it uses Playwright's installed Chromium. The experimental code does not enter the website production bundle or any existing runtime route.
