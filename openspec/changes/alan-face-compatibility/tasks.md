## 1. Audit
- [x] 1.1 Check original mesh, runtime fallback and local model variants without publishing private assets.
- [x] 1.2 Reproduce reversed legacy eyelids and Mandarin speech leakage.

## 2. Implement and verify
- [x] 2.1 Add validated shape weights, compatibility report, side-aware blink, cue boundaries and editor import.
- [x] 2.2 Verify sampled mesh positions, seeking, trimming, malformed input and editor behavior in Chromium.
- [ ] 2.3 Confirm exact-SHA CI and review on target devices before merge.

## 3. Face studio
- [x] 3.1 Expose model-dependent controls and real-frame thumbnail in an independent editing panel.
- [x] 3.2 Verify keyframe insertion, undo, navigation and silent cue regression; compare legacy lid materials in isolation.
