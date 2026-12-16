## Context
7079957 descends from the named branches. Its normal Vite entry builds the editor only and no private model staging.
## Goals / Non-Goals
Recover deployed functions without replacing SceneIR or mislabeling the public fallback, a close-up candidate, or an unavailable reconstruction backend.
## Decisions
- Keep the existing editor; open auxiliary tools alongside it rather than replacing the active timeline/selection.
- Keep asset-only private staging distinct from the optional example project. The no-assets override is explicit.
- Use same-origin, integrity-checked assets. Public artifacts may contain only tracked/approved public files. A standalone deploy must explicitly configure its private assets and existing server adapters.
## Risks / Trade-offs
- Private previews do not provide a neural inference host. Missing Worker must disable upload.
- Studios have distinct formats; a verified character package loads its source actor, not an automatic transfer of all authored animation.
