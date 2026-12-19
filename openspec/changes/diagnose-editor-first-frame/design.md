## Context

Baseline: candidate PR #25 `7d73b78f5766e6c30cd9143aee69f8cc55d1f690`. Existing product/visual anchors: VIS-01 / UI-ED-03, UI-ED-07 (preview and state), and UI-ED-09 (preserve mobile). Experiment constraints: no longer timeouts, fake readiness, missing prerequisites styled as success, or renderer-quality changes.

## Goals / Non-Goals

- Goals: clear preview-local failure, a real user retry, real committed canvas pixels, baseline screenshots and independent standard-browser comparison.
- Non-goals: new software fallback, altered export path, redesign, deferred first-frame deadline, real-device coverage claims.

## Decisions

- Keep the renderer and publication code alone. Display an error next to the frame after a catch. Use a status/live text and native button. Reuse one recovery function for both retry entries. Keep the failure until the next genuine successful preview paint clears it, so a click cannot appear to restore the scene on its own.
- The normal readiness case must retain the current 5-second marker check and separately require opaque, varied RGB pixels. A diagnostic failure test denies WebGL2 creation, verifies no first frame, then permits the native context and presses the actual inline control.
- Use official package extraction for the optional local Chromium comparison, including its SwiftShader libraries; normal CI uses Playwright's installed Chromium/WebKit. Same executable hash and flags in local A/B. Record incomplete setup as a real unavailable renderer, not a successful appearance or a product render defect on functioning WebGL.
