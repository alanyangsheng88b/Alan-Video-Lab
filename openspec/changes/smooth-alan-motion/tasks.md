## 1. Reproduce
- [x] 1.1 Verify the baseline ref and inspect `src/motion-controller.mjs` and `src/presenter.js`.
- [x] 1.2 Reproduce jumps on the original skin in `naturalPerformanceScene()` at 60 fps.
- [x] 1.3 Add regression coverage in `tests/scene-ir.test.mjs`, `tests/alan-asset.test.mjs` and `tests/editor.spec.ts`.

## 2. Implement and verify
- [x] 2.1 Fix action sampling, outgoing pose and attention, and automatic wrist orientation.
- [x] 2.2 Verify the original rig and inspect the actual editor demo; run unit, typecheck and build.
- [ ] 2.3 Check exact-SHA GitHub Actions, including browser evidence and strict specification validation.
- [ ] 2.4 Review on target devices and obtain owner approval before merge.
