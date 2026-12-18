# Tasks
- [x] Reproduce missing workspaces on the default distribution.
- [x] Join the existing runtime bundles and keep standalone builds intact.
- [x] Verify local illustration generation, missing-resource behavior, deployment entrypoints and return paths.

Original 7079957: no /avatar/, /character-studio/ or /reconstruction/ entry document and the distribution checker failed with ENOENT. After integration the clean release check and independent character build passed. Local Chromium (software WebGL) opened the unavailable worker, continued to local image generation, decoded the synthetic 480 × 825 image, generated a certified in-browser geometric model, showed the comparison, rejected an HTML fallback instead of a private manifest and returned to the editor without POSTs. No real server, private G4 render or physical phone is inferred from this test.
