# Production cinematic and scientific regression
Production passes V10 portrait material treatment through the main playback, composite preview and export render path. Existing material clones and ID passes are kept separate. The new CAD key shadow controls use world bounds and deliberately exclude small intersecting eye/lip internals from key casting.
## V10 matched portrait check
Linux cloud Chromium 158 / ANGLE SwiftShader; private V10 actor, same 640×360 camera, matching time 2.5 seconds, baseline `8b69e28` versus candidate implementation. The close view had 41,900 changed pixels and the wide view 11,144, with a bit-identical ID image. Wide data was the same 90 draws, 66,630 triangles and 39 textures. The program count sample was 32 before and 25 after in the measured sequence. No browser or GPU errors. These are scene and pixel measurements, not FPS, VRAM totals, physical device results or a subjective quality score.
## Historical CAD shot guard
Direct historical source checkout `f4b062604df6879440979bcb1733da9a1808df6e`, same five-shot MOSFET V10 base science track and Three.js hybrid scene in each; character, narration and captions excluded to isolate geometry, cut and lighting. At frames 0, 54, 232, 451, 592 and 772:
- Complete scene and camera state, six part dimensions, four visible bond wires, visible-edge detail and pick-ID bytes matched.
- Matched draw calls/triangles: 63/6,342 in five frames and 39/3,272 in the cut.
- 640×360 RGB absolute mean difference 0.00204–0.00587 in 8-bit color space; PSNR 61.86–73.54 dB. Cross-section and exploded silhouette remained visually intact. No GPU/page errors.
This six-frame scenario guards against reintroducing the observed CAD visual regressions. It is not a claim of outperforming every historical model, device or shot.
