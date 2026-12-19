## Why

At the exact PR #25 head, a Chromium runtime missing its SwiftShader libraries cannot create a WebGL2 context; the actual preview remains blank. The same browser executable renders colored pixels when its vendor-supplied software renderer is installed. The editor's failure notice is too far from the blank preview and its retry control is buried in advanced tools.

## What Changes

- Confirm a committed frame with genuine canvas pixels, in addition to the existing marker.
- Show a concise, actionable inline error and reuse the existing preview-only recovery path.
- Preserve scene resolution, editing controls, project data, export and the existing mobile timeline fix.

## Capabilities

### New Capabilities

- `video-editor-first-frame`: distinguish a genuine first frame from an unavailable renderer, make recovery discoverable.

### Modified Capabilities

None.

## Impact

Editor preview, Playwright, and local browser setup guidance. No renderer swap, deadline increase, project format changes, new services or production release.
