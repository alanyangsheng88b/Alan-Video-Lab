## Context

The existing four-by-nine crown uses independent tapered ellipses, starts high above the forehead, and lacks strand-aligned detail. Statically adding more subdivisions cannot remedy that silhouette.

## Goals / Non-Goals

Restore a brushed-up front, swept temples and short nape. Preserve 65-joint skinning and all existing expression fields. Do not change unmarked assets or call a candidate an accepted Ultra master.

## Decisions

Use the welded rest scalp to fit curved guides, sample the same layered master at different ring budgets, recess longitudinal channels, bake a tangent-space relief texture and carry directional highlights in the GLB. Separate fine brow hairs inherit the original per-side morph deltas. Default capped shape compresses the crown inside the head for generic viewers; in-app, cull that mesh entirely and reveal it on cap removal. Never dispose a GLB-owned variant with transient wardrobe resources.

## Risks / Trade-offs

Review root/tip falloff and silhouettes in a real rendering. Extra geometry and anisotropy require GLB byte, bounds, control and reconstruction checks. A reference-only comparison is not a motion or hardware acceptance test.
