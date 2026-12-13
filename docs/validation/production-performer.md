# Production studio · Alan V10 performance checks

Baseline: `8b69e28b5855edf133ccb1d60c47d7db8f3f9914`. No GLB, bind matrix, viseme curve, or recording changed. Values below are numerical CPU-side Three.js rig checks in Linux Node 24, **not** visual sign-off, subject evaluation, timing of audible phonemes, real-device testing, or GPU throughput.

## Reproduce

- Public tests: `node --test tests/motion-library-production.test.mjs`; included in the existing motion-library glob.
- Authorized V10 assets only: `node tests/production-performer.probe.mjs path/to/alan-v10.glb path/to/project-v10.json`. The probe verifies both SHA-256 hashes before decoding the GLB. The real 65-bone skin, recorded speech gates, six original viseme curves and moving gaze targets are evaluated at 30 fps. The probe writes neither the assets nor frame data.
- To compare against the baseline, run this same probe with the baseline presenter implementation, retaining the existing V10 project and GLB.

## Regression evidence

| Observation | Baseline | Candidate |
| --- | ---: | ---: |
| Free-walk planted shoe travel after root limit, 3.1–3.2 s (scene units) | 0.0359996 | <0.000001 |
| Planted foot world turn, 0.1–0.4 s (rad) | 0.11999 | <0.000001 |
| Swing target vertical speed just after release, 100 µs difference (scene units/s) | 0.69115 | 0.000782 |
| V10 five-shot sample: largest adjacent bone displacement / height, within shots | 0.059196 | 0.051241 |
| Minimum adjacent palm-normal dot product | 0.982958 | 0.987563 |
| Reachable hand target max error / height, holds | 0.002479 | 1.80e-8 or less |
| Reachable hand target max error / height, crossfades | 0.004243 | 3.91e-10 or less |
| Exact viseme weights on the 900-frame sample | 5400/5400 | 5400/5400 |

The pin comparison uses 23 samples (two holds per shot plus each transition midpoint). The expression and audio tracks are not retimed. Phrase gestures anticipate longer speech gates and release later at the fingers, without retriggering on gaps shorter than 180 ms. Explicit hand/foot targets are projected after the pose blend and before user-specified IK strength and bone tracks. The algorithm does not promise exact contact for unreachable goals or guarantee collision freedom.
