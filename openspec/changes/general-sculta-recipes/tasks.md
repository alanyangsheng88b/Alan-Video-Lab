## 1. Finite CAD instructions
- [x] 1.1 Capture initial failure and verify the pinned engine's syntax.
- [x] 1.2 Add data bounds and deterministic source generation.
- [x] 1.3 Verify scoped JSON, explicit review and revisions.
- [x] 1.4 Preserve existing samples and verify real generated output.

Initial check: missing module before implementation. Focused model and recipe tests passed 11/11 with the companion electronics catalog. Sculta 0.4.6 --strict --scene confirmed two closed solids for the sample: plate genus 2, bushing genus 1. The independent local provider reproduced the sample with matching hashes in all five output formats. The original MOSFET and flange sources were unchanged.
