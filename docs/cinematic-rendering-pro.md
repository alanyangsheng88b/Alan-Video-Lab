# Cinematic Rendering & UI Pro

This isolated build follows the desktop and phone design references using editor controls and live Three.js geometry. No design image, private V8, soundtrack or voice assets may be committed to this repository or made publicly downloadable. The owner-only package assembles the existing authorized model and audio with a new editable lesson.

A design target is not a screenshot implementation. Change the set, view, transform or mark to see actual scene state update, and use the same history for human edits and reviewed structured edits. The camera, labels and screen-space rendering are distinct from the measured Sculta/OCCT source. Internal package visualizations are illustrative, not supplier layout or manufacturing data.

The comparison starts from the exact Hybrid source `5f9a0e86e31353a3751cbeae6196276d6f89953e`. [Historical controlled results](qa/hybrid-history.md) show that earlier frames under identical assets, cameras and conditions matched; changes here should be judged against the same authored subject and view. Unknown device performance and unmeasured morph channels remain unknown.

## Rendering path

| Tier | Key shadow (desktop) | Depth samples | Intended use |
| --- | ---: | ---: | --- |
| 性能 | 0 | 0 | Responsive block-out and slower hardware |
| 均衡 | 1024 | 8 | Default live preview when available |
| 高清 | 1536 | 12 | Inspect surfaces and transitions |
| 电影级 | 2048 | 16 | Inspect final image; used for strict final frames |

The renderer uses actual Three.js WebGL2 with a procedural lighting environment, filtered reflections, physical material properties, depth-aware defocus/AO, and reduced-resolution bloom. Supported formats and sampling budgets are negotiated with the graphics driver; not every system provides the same multisampling. WebGPU is a bounded capability probe only, not a new production/export renderer. No remote HDRI texture, licence-bearing studio photograph, or screenshot of the visual reference is copied into the app. The procedural emissive elements are part of the editable set; they do not pretend to be a full planar reflection or physically traced illumination.

Quality settings are viewing budgets and do not change the project revision or export dimensions. Adaptive estimates are gathered during visible playback and deliberately require multiple samples. Actual speed depends on hardware and resolution. Cloud software picks, canvas pixels and frame timing are measurements in that environment only.

## Scene authoring and collaboration

The packaged lesson opens with five separate rendered scenes, five V8 actor segments, five subtitles and two independently editable tracks. The lab and studio are ordinary structured objects with stable IDs; projects and undo keep geometry, audio and CAD source separate. Switch the **场景模板** in an editable science shot, not in the actor-only overlay. A template change cannot silently delete props referenced elsewhere in the project.

For a material property or shot light, annotate the existing object or lighting scope, describe the intended change and review the native before/after result before accepting. Lighting/material operations are bounded to the target and require full clip scope when the channel is not keyframeable. This is not unattended edit execution or a new LLM provider; the compatible review bridge remains available. CAD measurement stays on the authoritative source mesh, while packaging details and the inset lab are educational visualizations.

V8 retains 65 bones, 25 verified bindings and six real viseme channels. Skin shading and pose work do not equal full subsurface light transport, new mesh topology or 52 completed ARKit shapes. Do not conflate available bindings with the number driven at a specific frame. Owner spot-checks and physical Apple devices are still separate from software QA.

## Measured draft regression gates

- **Real four-mode render, identical authored view:** controlled public TO-220 at 8 s in cloud Chromium 158/SwiftShader. Four distinct display hashes, stable repeated balanced/final images, and no change to the 3,110 desktop triangles across tiers. Draw calls were 22/26/26/26; final allocated 4x multisampling where supported. Phone-size browser emulation used 640×360 and 1,498 triangles; this is not physical hardware or a performance improvement claim.
- **Approved rig, same 30-second timing and PCM:** 900 30 Hz intervals plus shot endpoints on the owner-only V8. Peak adjacent joint delta was 7.43% → 5.91% of presenter height per frame; minimum adjacent palm-normal dot was 0.95145 → 0.98298. Feet remained anchored to the same tolerance, and the compared mouth/viseme streams were unchanged. These are controlled continuity checks, not a guarantee of naturalness.
- **Native editor:** actual set frames are rendered, and an animated scope trace changes only its scoped pixels in controlled Chromium. The material and key-light A/B checks use the native monitor and approved state, not a generated comparison image. Public evidence and reproduction are in [the QA guide](qa/cinematic-comparison.md).
