## Context

The previous cinematic preview already has the native Three.js renderer, real skinned Alan clips, phase/foot contacts, fast and cinematic rendering, and separate visual / actor tracks. Reuse these instead of shipping image-based action tiles.

## Goals / Non-Goals

- Guide a new user from a visual choice to a reversible, editable scene and actor pair.
- Preserve current footage, CAD state and timing when adding a pair. No source for the main/production release is changed.
- Augment deterministic authored motion. Do not imply new motion capture, model topology or physics not implemented in the editor.

## Decisions

1. Use a responsive workbench inside the existing editor. At compact portrait sizes users visit each step without scaling down desktop text.
2. Share authored Scene IR between preview and final timeline. UI transport and orbit are transient. The action list exposes real actor frames, not stock pictures.
3. Validate fixed schema commands and show destination and duration before/after commit. Match revision, playhead and tracks; use one editor history transaction to place both pieces in the first unoccupied scene/actor span.
4. Carry authorized examples and actor assets only in the private build. Use original built-in editable scenes; backgrounds selected from disk are decoded and capped locally.

## Risks / Trade-offs

- Portrait layout and live WebGL have varying device performance; limit thumbnail work independently from the primary preview.
- A new pair may start after the playhead, not overwrite an existing scene; communicate its actual position.
- No generalized unattended or network-wide editing capability is introduced.
