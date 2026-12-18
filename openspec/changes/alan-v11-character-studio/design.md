## Context

Software baseline is editor-flow-polish at a19ac1f087b9511ae9eb1cc6708c76a0d78e88d0, three commits ahead of the V10 facial editor. The public fallback is not the private V10 character. Original design: rounded cheeks, olive irises under full dark brows, swept short dark hair, black adjustable cap and tee, khaki shorts and brown shoes.

## Goals / Non-Goals

Preserve rigged project playback and editable state; measure actual model changes. Treat smooth lighting, mesh density, and *authored* topology as separate claims. Do not bypass preview privacy or degrade QA to make an asset appear ready.

## Decisions

- Keep one rig/pose/face interface per character across available LODs. Retain current tier until asynchronous replacement is loaded and proven compatible.
- Qualify wardrobe meshes by geometry and skin, not the presence of an approximate region of the atlas. Unavailable parts must not be offered as working removal.
- Gate facial comparisons on actual vertex deltas and render the twelve presets through the same camera and lighting. Include neutral and animated open/close comparisons from multiple angles.
- Prefer reversible scene-local render changes. Preserve WebGL behavior where WebGPU output or fallback is not proven.

## Risks / Trade-offs

Private V10 source may require recovery from the authorized owner-only archive. Public fixture runs can validate parsers and interfaces, not reference likeness or private-model art.
