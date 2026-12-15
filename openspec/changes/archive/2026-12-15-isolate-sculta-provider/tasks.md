## 1. Provider
- [x] 1.1 Probe the pinned release and record unsupported behavior.
- [x] 1.2 Implement bounded CLI and authenticated service against the shared recipe.
- [x] 1.3 Verify generated geometry, failure handling, cancellation and local/service parity.
- [x] 1.4 Document setup, deployment restrictions and verification.

## Evidence
Before implementation Node reported ERR_MODULE_NOT_FOUND for the missing provider. With the shared model and locked engine on Linux Node 24.24.0, all six adapter checks passed: typed requests, actual native exports for both models, bounded decoding, slot/cancellation/timeout recovery, authenticated loopback-to-CLI byte parity and safe drawing rejection. One additional OCCT round-trip test passed (three STEP files; measured 40×20×4, 10×4×28 and 10×4×30 mm). The five-hole plate is genus 5. The sample transistor has six named GLB nodes. STL is unitless and does not preserve names; OCCT may return a single flange mesh as sculta_part. CPU and total memory isolation remain operator responsibilities. No physical Mac, external deployment or manufacturing claim is implied.
