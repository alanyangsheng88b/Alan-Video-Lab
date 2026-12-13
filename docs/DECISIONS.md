# Technical decisions
## ADR-001 — GitHub-native development (accepted project direction, 2026-12-12)
GitHub stores specs, state, code and evidence links. ChatGPT reads them explicitly and writes via connected tools. Actions executes tests. Local application options are not removed. This trades immediate shell execution for portability and auditable commits.
## ADR-002 — Pin upstream tooling
OpenSpec CLI @fission-ai/openspec@2.4.0 (MIT; Node >=22.20.0); Superpowers v7.1.0 (MIT). Both were the latest release tags returned by GitHub on 2026-12-12. Use project-authored adaptations, not copied skill implementations; no claim of installed native ChatGPT plugin. Upgrade only through reviewed change and CI.
## ADR-003 — Non-destructive bootstrap
Fast-forward rebuild ref when no unique commits exist; preserve main and historical refs. Use draft PR and explicit merge authorization; no auto-merge. Framework docs do not change application version.
## ADR-004 — Evidence and limitations
Exact-SHA Actions evidence is required; skipped/failed/not-run tests cannot be counted as passing. Production deployment requires exact SHA and live site acceptance, independent of CI success. Branch protection is a separate admin configuration, not implied by YAML.
## ADR-005 — Seekable presenter continuity (2026-12-12)
Use the outgoing limit on the original motion take, not a synthetic one-frame clip or a cache of the last rendered pose. This retains gesture and stance context and keeps random-access export deterministic. The local wrist and wave path adjustments do not change the rig or authoring schema.
## ADR-006 — Measured presenter face compatibility (2026-12-12)
Bind only finite nonzero position targets. A file using the 52 ARKit names may drive a subset on a compatible model. Keep imported geometry local to the session, store validated keyed weights in Scene IR, and never equate a shape count or a caption-based estimate with an anatomical rig or audio alignment.

## ADR-007 — Audition and timeline share the same Scene IR (2026-12-13)
The three-step screen renders ordinary editable scene and actor data. Motion settings contribute to takes and curves, not to screenshot selection. A staged edit reserves both tracks, checks revision and playhead, then inserts in one transaction. Scenery and AI remain bounded; local custom images are decoded in-browser and never handed to the CAD service.
