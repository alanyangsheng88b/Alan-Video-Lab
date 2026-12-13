## Context

The baseline is Sculta preview revision fd02fdea4e9cfc1ee7401eb26af0af66e509fe7f with Alpha 17 integrated. Alpha 17 already has reviewed object, camera, face, audio and subtitle operations. CAD geometry needs separate limits and provenance before it enters that project state.

## Goals / Non-Goals

- Goals: named metric solids, real verified Sculta operations, a source-aware electronics library, an editable owner-only teaching lesson, and review/undo applying to both geometry and timeline.
- Non-goals: arbitrary user code, direct control of a user's Mac, mechanical certification or full electrical simulation, or unattended release to main/production.

## Decisions

1. Use bounded structured data for CAD, compile first-party commands only, and reject unsupported or invalid geometry. State the units and exact supported subset.
2. Keep the pinned engine behind a separate owner-authenticated service. The browser does not load its GPL binary. The browser passes only reviewed geometry data.
3. Retain authorized V8 and locally generated assets in a private deployment artifact, not in public GitHub. Keep project samples editable and include machine-verifiable provenance.
4. Preserve distinct user controls for model and animation editing. Share stable identifiers, revision checks and undo, rather than applying speculative changes.
5. Record CPU/browser/physical-device evidence separately. Use explicit accept/reject for assistant proposals.

## Risks / Trade-offs

Parametric edits are restricted to finite bounded forms; actual manufacturer geometries must carry an explicit source and unit declaration. The neutral public preview must not manufacture proprietary dimensions. A tessellated STEP/mesh round trip is evidence of engineering interoperability, not a manufacturing approval. The hosted frontend and geometry service can both require the owner's own session without needing the Mac.
