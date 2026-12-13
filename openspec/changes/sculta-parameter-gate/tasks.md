## 1. Strict compiler and edit API
- [x] 1.1 Reproduce missing strict input, geometry, scoped revision and review behaviors.
- [x] 1.2 Implement named solids and tests for mm conversion and canonical output.
- [x] 1.3 Verify scope rejection, undo/redo, stale versions and source round-trip.
- [x] 1.4 Check real Sculta CLI outputs and keep end-to-end browser review in the integration gate.

## Evidence
- Before implementation: focused test failed with ERR_MODULE_NOT_FOUND for src/sculta-model.mjs.
- After implementation: node --test tests/sculta-model.test.mjs tests/sculta-mosfet.test.mjs tests/edit-commands.test.mjs passed 21/21, including 9 compiler/review tests. OpenSpec strict passed 31/31 at this worktree.
- Actual isolated sculta-3d@0.4.6 CLI, eval --strict --scene --json: all 32 min/max flange parameter combinations plus the default (33/33) produced watertight genus-five plates with the requested dimensions, zero boundary/nonmanifold edges, and no warnings. Default MOSFET returned six watertight named solids and a genus-one mounting tab.
- Geometry is illustrative, not a package drawing. Parameter review does not assert provider success, insert a scene or control an external device. Real hosted service, browser integration and release status are tracked separately.
