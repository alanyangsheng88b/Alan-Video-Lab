## Context
The bundled mesh only supplies calibrated mouth deltas. Local models can provide other moving targets. File names alone cannot establish support.

## Goals / Non-Goals
Make available controls discoverable and show unsupported poses honestly. No invented mesh motion, additional render loop, remote upload, or silent replacement of imported curves.

## Decisions
The runtime resolver remains the authority for support, labels, writes and sampling. Keep the existing four expression components and add independent channels without duplicating sliders. Use one validated scene update for a preset and the union of editable curve times for navigation/removal. Keep the original crop canvas and existing undo stack.

## Risks / Trade-offs
Some displayed presets will be unavailable on the default asset. Explicit labels and keyboard-accessible explanations distinguish missing data from paused/locked editing. Rebuild controls only when model bindings or imported track ownership change.
