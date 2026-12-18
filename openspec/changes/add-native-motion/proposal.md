## Why

The V2.4 motion experiments validate four visual styles, but encoded sample videos cannot be edited or used to extend Video Lab. The native editor needs editable layers on its existing clock, with offline operation and a portable CPU rendering path.

## What Changes

- Add a versioned declarative `motion` extension to SceneIR v2 and an inline editor on the existing motion lane.
- Make the four styles available in landscape and portrait, and add an in-repository Three.js + native animation example.
- Share a deterministic Canvas layout and audio cue evaluator between preview, browser export and the standalone CPU renderer.
- Build and run without a Dot or ChatGPT account. Preserve the existing 3D, captions, normal audio/video and AI-provider workflows.
- Keep hosted SaaS connections, production changes, DNS and optional external renderer adapters outside the first release.

## Impact

Existing v1/v2 project blobs continue to load unchanged. Only new projects containing motion require this revision. The dedicated Node service accepts the portable 2D subset, not external media or a 3D scene; mixed work uses the normal browser or local frame renderer instead.
