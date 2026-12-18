## 1. Preparation
- [x] 1.1 Inspect active Alpha 17 scene, CAD, timeline and preview boundaries. Confirm provider and UI contract.
- [x] 1.2 Reproduce missing registration on the unmodified build.
## 2. Integration
- [x] 2.1 Add bounded source/mesh validation and editable part mapping.
- [x] 2.2 Author deterministic assembled, exploded, section and teaching sequences.
- [x] 2.3 Connect detached preview and history-safe insertion in the live editor.
- [x] 2.4 Exercise generated fixtures, rejection paths, timeline and project restoration; record verified limits.

## Verification notes
- RED: the unmodified editor lacked alanScultaScene.insert. A second regression fed the original 3.2 mm tab GLB with a canonical 3.8 mm-hole request: checking hashes and outside bounds alone accepted it.
- GREEN: validate closed, consistently wound triangle topology and through-hole centre/diameter against the actual mid-plane contour, rejecting that mismatch. This is a sanity gate for these two recipes, not a proof of arbitrary CAD correctness.
- 6/6 local Playwright checks (3 Chromium, 3 touch-enabled WebKit): detached previews, named meshes, history and native material edit, split/reload preserving source-time sections, actual capped mesh sections for both templates, and no insertion on corrupt/stale/locked/cancelled requests.
- Independent Sculta 0.4.6 CLI: 18 template/mode combinations over five GLBs; 12 more dimension/diameter variations at 9:16, including 2, 2.653, 3.141, 3.5, 3.884 and 4 mm bores. This is a bounded sample, not every allowed parameter combination.
- Feature checkout with coordinated model and example dependencies: build, typecheck, 130 original unit tests, and 31 strict OpenSpec entries passed. No physical Mac/iPhone, manufacturing validation or production deployment claimed here.
