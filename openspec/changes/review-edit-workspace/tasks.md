## 1. Verify
- [x] 1.1 Capture missing guided review entry on the Alpha 16 baseline.
## 2. Implement
- [x] 2.1 Add explicit beginner and professional paths using real controls.
- [x] 2.2 Add accessible target review, local rules, portable scoped brief, manual reply validation, diff, adjust, reject and accept.
- [x] 2.3 Guard asynchronous comparison against replacement and expose native operation history/rollback.
## 3. Validate
- [x] 3.1 Exercise desktop and mobile behavior; distinguish controlled-adapter tests from integrated runs.

## Verification
- Alpha 16 baseline: the new beginner mode test failed in both engines. The existing simple toggle had no guided actions. In the first implementation the compact menu stayed open after switching modes because it replaced the original button labels. Resolve the actual button from the event path instead.
- The final guided-mode regression passed in Chromium and WebKit at CSS widths 320, 390, 820, 1440, with the same subtitle and one-second playhead across switches. Typecheck, production build and strict OpenSpec passed.
- A temporary integrated browser build used the real command service and mark editor, not a mock API. Both Chromium and WebKit passed: import subtitle, draw a box, send to review, reject a local rule, verify an invalid JSON error, submit a test structured reply, adjust and resubmit, accept, inspect history, roll back and return to the target. Minimum button hit area 44 × 44, no horizontal overflow at all four widths. The structured reply was fixture data; this check did not invoke an AI provider. Physical iOS and the optional A/B renderer require separate verification.
