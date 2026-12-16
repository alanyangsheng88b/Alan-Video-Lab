## Why
A common Git ancestor does not prove deployed features. The motion preview dropped the private V11.3 staging layer, omitted both character builds, and hid common actions.
## What Changes
- Restore normal character package import, and expose existing character and CAD tools from the media shelf.
- Build legacy character, motion capture/cloth, and reconstruction surfaces with the same editor release.
- Retain one editor timeline. Separate experimental reconstruction runtime from local creation and fail closed without a trusted CPU worker.
## Capabilities
### New Capabilities
- `unified-studio`: built routes, private model opt-in, and common editor access.
### Modified Capabilities
- None.
## Impact
Private preview and optional independent builds only; no production, DNS, provider or main changes.
