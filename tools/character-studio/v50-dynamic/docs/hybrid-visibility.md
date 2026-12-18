# Synthetic Hybrid visibility and CPU follow-up
Baseline commit: 9b78e2498784c622dc85d323c17ec7c37111d478. No change to the asset, vertex deformation, camera, animation, input privacy or V4.2.

- Project local covariance directly into screen axes rather than first allocating a complete world-space 3×3 covariance matrix. Tested against the original full matrix over 24 angles and non-rigid face deformations. Bounding conventions remain unchanged.
- Quantized light/material colors drive a bounded 192-entry cache of 32×32 radial sprites per canvas context. The full Gaussian-only view continues to represent the original synthetic binding. Mesh mode no longer projects unused Gaussians; the diagnostic checksum now measures the shared deformed surface, so the number itself is not comparable with previous releases.
- Hybrid uses a 4-pixel center depth map and subject silhouette stencil. A residual alpha capped at 0.50 of the configured opacity avoids bright accumulation at grazing angles. The depth map uses a tolerance of 0.04 world units and is not a per-pixel occlusion proof. Intrinsic faceting, geometric intersections, and any residual material-edge bleed can remain.
- Test: zero opacity in Hybrid produced exactly the pixels of Mesh; ordinary Hybrid altered displayed pixels and skipped occluded centers, so the new behavior is not a disabled effect.

## Measured
Same headless WebKit build, synthetic fixture, 470×510 software Canvas, 2 warm-up frames, 12 measured matched poses per mode, alternating baseline/candidate order. Times are CPU JS/Canvas command-submission, not scan-out, complete browser FPS or device measurements.

| Mode | Baseline p50 / p90 (ms) | Candidate p50 / p90 (ms) |
|---|---:|---:|
| Mesh | 113.5 / 122 | 24.5 / 29 |
| Bound Gaussian | 166 / 221 | 133 / 144 |
| Hybrid | 165 / 182 | 124.5 / 157 |

At the benchmark's last view the Hybrid depth test skipped 776 centers. In the companion 36-frame, 1200×612, 12fps A/B render both versions used the same geometry (8,032 faces). The visible improvement is primarily lower halo/patchiness; the asset remains an untrained procedural character, not a photorealistic result. Hybrid is still far from a 30fps budget. No real-character quality gate, licensed V11.3 clone, Video Lab import, real mobile device, or GPU backend was tested.

Benchmark reproduction: place baseline and candidate copies of the project in sibling `base/` and `next/` directories with their `web/` directories intact. Copy `tests/compare-benchmark.cjs` to their parent. Create `evidence/` beside them, set `PLAYWRIGHT_MODULE` to the Playwright package path and run `node compare-benchmark.cjs both` with the WebKit runtime available.
