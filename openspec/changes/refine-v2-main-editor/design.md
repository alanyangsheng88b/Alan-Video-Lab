## Context
Design ancestor a01a5285, product baseline 2ab6c05. Compare with exact-head CI 50429356766. Main, official site and design handoff remain immutable.
## Goals / Non-Goals
Implement the shell and validate its native editing flow. Do not bring mock HTML logic into the product, ship private media, or change input formats or renderer layering.
## Decisions
- Scope CSS to the main Alpha 3 page. Keep `editorStyle=legacy` as a presentation escape hatch. Store density separately from project data.
- Keep the native asset/drop handlers, monitor canvas, inspector model, workspace guards, project dimensions and transport.
- Display track ordering independently of IDs; Alan runs in the 3D depth buffer and background follows the scene.
- Keep real navigation on compact screens and use existing drawer controls; existing key registry remains authoritative.
## Risks / Trade-offs
Keep legacy selectors and track identity. Verify 4 project aspects, local image/audio preview and no write on density changes. Reproduce legacy regressions separately from the new design.
