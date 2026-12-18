## 1. Establish the contract
- [x] 1.1 Inspect Alpha 15, the original rig, real V6 sparse bindings and the expression reference without publishing assets.
- [x] 1.2 Reproduce missing QA and add executable regressions for empty targets, duplicate names and shapes, side attribution, rig mismatch and local-only decoding.

## 2. Implement and verify
- [x] 2.1 Add the local audit command with geometry, runtime and mixed-pose evidence.
- [x] 2.2 Validate against the original and private candidates, retaining only derived evidence.
- [x] 2.3 Check automated tests, typecheck, build and OpenSpec; leave release acceptance to integration.

## Evidence

- RED: before implementation the new harness failed with ERR_MODULE_NOT_FOUND. GREEN: 109 tests passing (7 new) using the Node test runner with the tsx loader. The tsx CLI itself could not open its IPC pipe locally; no test was dropped. Production build, typecheck and strict OpenSpec validation passed. See docs/face-rig-audit.md for reproduction and interpretation.
- The shipped rig matched and had no embedded channels; the presenter generated six fallback visemes. Two optional private candidates (V6 and early V7 Draft A) both matched the reference skeleton. They had respectively 6 and 14 distinct moving standard fields and six embedded visemes each, with neither duplicate fields nor suspected scaled copies. Three zero placeholders per candidate did not increase coverage. SHA-256 digests before and after inspection matched.
- Separate local combination with the expression-engine workstream: 7 audit tests passed. Of twelve recipes including neutral, V6 enabled 8 and Draft A enabled 11 (no bilateral brow-down). Speech sweeps applied 48/48 and 66/66 requested pairings with maximum displacement fractions 0.014164941 and 0.015051003. This is a point-in-time draft result, not acceptance of a later model, merged version or collision safety. No private binary, source path, reference artwork, report or external URL is bundled.
