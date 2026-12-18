## Why
A film shipped as JSON, two WAVs and a private character currently takes four imports and another model import after every page reload. The owner wants the actual editable example at the private preview root, not a download or movie player.

## What Changes
- Opt a separately staged private build into a verified starter timeline, actor and two audio tracks. Never commit private media, change the ordinary build, authorize a deployment, or use a TTS/network provider at runtime.
- Isolate the example's local edit history from the previous saved project. Keep a visible route to that project. Bind sound playback to a user gesture.

## Capabilities
### New Capabilities
- `packaged-editor`: authenticated-host sample bootstrap and autosave isolation.

## Impact
Small editor integration, optional IndexedDB key, separate local packaging utility and focused regression tests. The host, not the static packager, must restrict access.
