## 1. Engine
- [x] 1.1 Capture failures with the current driver and independent controls.
- [x] 1.2 Add measured preset support, sparse local-time keys, validation and extraction.
- [x] 1.3 Apply the mixer and verify speech, one-sided, eye-closure and jaw limits.
- [x] 1.4 Test the original asset, optional rigs and application persistence.
- [ ] 1.5 Check exact-head CI and integrated UI, device and visual acceptance before release.

## Verification
- Base [927b3ae](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/927b3aec8bf890a6443b8dee49d790d72bbdf26b). Initial 4/4 red: full eyelid closure and oral sum failed; two cases lacked the authoring API. Green: 109/109 Node using `node --import tsx --test tests/core.test.ts tests/scene-ir.test.mjs tests/alan-asset.test.mjs` (direct runner because local tsx CLI IPC was blocked), typecheck, build and strict OpenSpec 22/22. [Exact-head CI](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Falpha16-expression-engine) is separate.
- Cloud Chromium software rendering: 4/4 focused application cases passed, including record and restore of two different manual mouth curves, measured speech pause, preset undo and model seek. No claim of a physical iPhone, Mac or capture device.
- Local, non-distributed GLB probes with texture references omitted only in-memory: original 0 ARKit, 6 surface visemes and symmetric smile; 2 selectable poses incl neutral. V6 BrowLift: 6 ARKit, 8 poses incl neutral. V7 DraftA: 14 ARKit, 6 visemes and 4 directions of mesh gaze; 24/24 controls probed separately at 0/1/0.5/0. Eleven distinct combinations available incl neutral, seven reduced, anger disabled without downward brows. These are exploratory assets, not bundled defaults or evidence of facial topology quality.
- 2,500 mixed V7 DraftA poses on an already-bound rig: maximum eyelid and oral budgets ≤1 plus numerical tolerance. A local pure-driver run measured P50 0.012 ms and P95 0.0195 ms, excluding pose, mesh upload, drawing, recording and GPU work. Not an FPS estimate.

## Silent pose follow-up
- [x] Guard the separate oral accent curves against absent jaw bindings, manual controls, narration and imported capture; retain key removal and take extraction. Focused test failed on missing AA then passed 7/7.
- [x] Verify the later private V7 DraftC candidate, SHA-256 afb88a94d58d2e1347281fbe5c759108768924e2c0cb746c646d1917355f24d3. Local Three.js probe: 16 actual ARKit channels including the added downward brows, six visemes and four mesh-gaze directions exercised independently. Twelve distinct supported combinations including neutral, seven reduced. No hardware or production claim.
