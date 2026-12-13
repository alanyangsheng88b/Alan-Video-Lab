## Why

Alpha 17 can import CAD but does not generate reproducible CAD parts from reviewed parameter edits. The Sculta Scientific CAD studio adds a bridge from a named scientific design to real exported geometry without replacing CAD import, animation or the operator's current work.

## What Changes

- Accept bounded, typed CAD operations and a Chinese guided modeling flow; review exact dimensional changes before applying.
- Integrate pinned Sculta CLI as an external executable and offer independently runnable modeling jobs outside the browser.
- Provide a self-contained editable TO-220-style teaching example, preserve OCCT/Three.js, and surface engine identity, hashes and dimensional units.
- Keep unverified file formats and provider connections explicitly unavailable rather than simulating success.

## Capabilities

### New Capabilities

- `sculta-scientific-cad`: Deterministic modeling, review and export to the existing laboratory workflows.

### Modified Capabilities

None.

## Impact

Independent development branch and owner-only preview; no changes to Alpha 17 preview, main, or production. Public repository may contain original synthetic fixture inputs and outputs, not private project assets, secrets, or Sculta executable code.
