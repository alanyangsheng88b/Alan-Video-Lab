## Why
PR #5 restores real content in a staged release but joins several views, not a shared application model. Navigation should select tools in one project, and routing decisions must not follow provider credentials or silently upload assets.

## What Changes
- Add first-party module discovery and native professional navigation alongside the existing beginner flow.
- Version the editor's interchange document without changing the SceneIR or editable timeline. Expose asset references, deterministic local re-linking, and read-only project inspection.
- Separate manual, Local and Cloud from AI providers. Introduce an independently testable worker contract, status and explicit no-fallback policy.
- Preserve V11.3 identity and existing authoring. Archive research; do not extend neural reconstruction or 3DGS in this change.

## Capabilities
### New Capabilities
- `project-document`: Versioned editor interchange with content-addressed move/reopen.

### Modified Capabilities
- None.

## Impact
Existing working projects and owner assets stay intact. Keep original runtime, undo, SceneIR and offline export. Deploy on a separate private preview only; no main, official environment or DNS writes.
