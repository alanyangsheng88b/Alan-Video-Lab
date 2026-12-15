# Alan Character Studio V1 · Verification
Baseline: V11.3 G4 `535d8ceb3a75718804ed7188b52fd8910f8d4dee`. Public results below disclose hashes and aggregate facts only. Private model binaries were not committed.

## Implementation and agent configuration
All eight assignments used **GPT-6.3 Astra**. Continuous and Ultra are separate settings, not a combined mode.

| Assignment | Reasoning effort | Work |
|---|---|---|
| Asset specification | Ultra | Pin manifest, canonical model digests, rig/morph inventory, guard transport and verify real asset bytes. |
| Runtime/rig/SDK | Persistent | Reuse V11.3 actor solver with independent host state, lifecycle and Three.js scene attachment; optional explicit IK reprojection. |
| Character core | Ultra | State, catalogues, presets, keyframes and editor-agnostic types. |
| Studio UI | Ultra | Three-step UI, separate functional workspaces, scene lighting and camera, local projects, controls and export. |
| Export/interchange | Ultra | Complete and skeleton-only GLB; bake, read back, test against real source. |
| Cross-app examples | Ultra | Timeline and native SceneIR interchange, hand animation on Web Audio clock, simulated device state. |
| Independent browser QA | Persistent | Real WebGL and interaction checks, separate from implementation. |
| LOD/performance | Ultra | Exact asset profiling, lifecycle review and measurements with scope labels. |

## Tests performed before browser phase
- Native Video Lab: 333 local tests pass; production application unchanged. Original V11.3 CI for the baseline completed successfully. Standalone delivery CI is separate.
- All four SHA-locked actual source GLBs (including the V11.2 comparison) have the same 65-joint bind hierarchy, 52 standard facial channels and deterministic loaded scale. Character runtime evaluated 60 poses and 30 actions; shared consumers and aborted LOD loads were tested through the actual parser with local CPU image decoding.
- The 4-second, 30 fps private `greet` release was independently reloaded using Three.js GLTFLoader and AnimationMixer. The full asset has 65 joints, 52 standard shape channels and one baked clip; the separate GLB has one clip, 65 named animated joint targets and no skin or mesh, by design. Both files passed Khronos glTF Validator 2.0.0-dev.3.10 with no errors or warnings. This does not imply generic morph retargeting from a meshless clip.
- SDK pack contains code and type declarations only and was installed in a temporary project outside Video Lab to verify independent ESM and TypeScript use. The actor bundle references only Three.js as a third-party runtime peer.
- The AirHarp and IoT sites were not changed. The standalone demonstrations use a Web Audio sequence and a simulated temperature source respectively, not a real musician's recording or IoT connection.
- Neither Mac nor iPhone physical hardware was used. Viewport emulation and cloud render data are labeled separately. The 91,858-triangle Low model is the lightest exact G4 asset, not a newly optimized mobile mesh. The highest tier remains a close-up candidate.

## Reproduce
```sh
npm ci
npm run typecheck
find packages apps -name '*.test.mjs' -print0 | sort -z | xargs -0 node --test
npm run character:build
bash tools/character-studio/test-sdk-package.sh
```
Additional operator-only checks require legitimately accessible models and do not substitute public placeholders. See the Assets specification and [installation and API](../alan-character-sdk.md).

## Cloud browser: real WebGL and exact files
The managed preview browser routed the Site but had its WebGL adapter disabled. An independent Chromium 158 + ANGLE/SwiftShader process rendered the exact bundles and four approved GLBs in WebGL 2. Playwright fulfilled only same-origin routes from the exact staged files; this is real browser rendering, but the timings are **not** CDN timings or device/GPU benchmarks. The mounted fixture measured a 2.49 s first Medium draw for the isolated view and a 5.22 s first draw for the complete desktop workbench in one run. Reported timing depends heavily on software rendering, asset decode and test load.

The fixture verified twelve distinct actual morph vectors, all five wardrobe swaps and hides, state across three G4 tiers and the V11.2 comparison, looping and stopping, then independently reloaded the exported full GLB and a skeleton-only clip. The tested full GLB had 157 Three.js tracks, the motion-only had 133, and the maximum sampled transform/shape error was 1.411e-7. Corrupt payloads were rejected. After all actors and test renders were released, Three.js reported zero registered geometries and textures; this is not a device VRAM counter. Exact CPU decode and allocation estimates are in [asset performance](alan-character-studio-asset-performance.md).

The Studio itself rendered twelve distinct WebGL thumbnail images. The browser switched to V11.2 and back, then tested the three G4 tiers and all five wardrobe buttons with undo/redo. The two files downloaded by the interface used the edited cap-off walk, laugh expression and a 1.2 s keyframe, not the packaged greet sample. An independent GLTFLoader + Khronos check found no warnings or errors; the independently downloaded motion-only clip matched all 65 animated joint matrices over 120 comparison times when played on the accompanying rig. 
