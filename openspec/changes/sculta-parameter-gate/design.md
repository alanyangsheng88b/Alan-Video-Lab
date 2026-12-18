## Context
Sculta is an independently deployed engine. Its trusted input is derived from allowlisted templates and finite numeric values. All model IDs and material names are authored constants.

## Goals / Non-Goals
Support editable dimensions, bounded CSG, semantic part IDs, isolated before/after data and stale revision checks. Do not evaluate arbitrary DSL, trust user-provided primitives, or claim production-grade device geometry.

## Decisions
Use right-handed Y-up millimetres for the preview model. Convert to Sculta Z-up at the compiler and rely on GLB export to convert to metres and Y-up. A source edit is a checked numeric declaration change to the current canonical script. Recompile the geometry, never evaluate pasted instructions. Revisions change even on rollback and redo. Scene insertion must still use native timeline transactions; a CAD draft does not mutate clips.

## Risks / Trade-offs
The source editor intentionally cannot add arbitrary features. Dimensions shared across parts may affect multiple solids; surface the complete affected-parts list and require explicit review. Strict kernel acceptance and deployment credentials belong to the external provider.
