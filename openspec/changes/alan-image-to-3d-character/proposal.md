# Change: Owner-local image-to-character fitting

## Why
A private input image should yield an editable rigged character without uploading source pixels or relying on a GPU provider.

## What Changes
- Add an image workspace to the existing character studio, using a self-hosted vision path and an approved G4-derived CPU provider.
- Preserve G4 and existing project entry points; carry fitting observations and explicitly inferred dimensions in a separate receipt.
- Export a locally generated animation-bearing GLB and verify independent Blender and Three.js import.

## Impact
- Affected specs: alan-image-avatar
- Affected code: Character Studio, vision worker, Blender QA
- Original held-out photographs, external GPU providers, photo-identity topology, and general multi-actor pipeline are outside this initial increment.
