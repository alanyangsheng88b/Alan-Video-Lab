## Why

Editing Alan previously assumed users already knew the distinction between the scene draw layer, the separate actor track, and the recording tools. Provide a guided view in the existing editor rather than a disconnected demo.

## What Changes

- Add a three-step, keyboard-accessible Scene & Motion Library: visual scenery, actual Alan movement, and clip controls.
- Share a bounded structure with the human editor and AI so the preview and project use the same authored movement.
- Keep advanced model, CAD, recording and favorites workflows reachable and preserve every existing preview.

## Capabilities

### New Capabilities

- `scene-motion-library`: Guided scene and actor authoring with an atomic timeline insertion.

### Modified Capabilities

None. The existing editor and review interfaces remain compatible.

## Impact

Touches the editor UI, scene templates, procedural motion, first-party edit API, CI and owner-only preview packaging. No production changes or private binaries in the public repository.
