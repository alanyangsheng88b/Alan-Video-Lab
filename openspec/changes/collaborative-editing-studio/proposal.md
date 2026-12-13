## Why

The browser editor already saves a structured project, but screenshot-only review gives collaborators neither a reliable edit target nor a way to approve a bounded change. Alpha 17 makes an editor-side mark the start of a verifiable edit, and provides an editable review example without transferring assets through chat.

## What Changes

- Use one editor state for human edits and validated structured proposals.
- Capture frame, time range, track, target entity and normalized viewport geometry with editable feedback.
- Review before and after, accept or reject, and retain shared undo/redo.
- Expose a portable ChatGPT request/response format and reserve a programmatic adapter boundary for later MCP.
- Add a beginner and professional flow and an owner-only preview with an editable narrated example and the current Alan expression rig.

## Capabilities

### New Capabilities

- `collaborative-editing`: Capture feedback, build scoped proposals and review their effects.

### Modified Capabilities

None. Existing project/asset behavior remains compatible.

## Impact

Browser editor state, viewport interaction, timeline controls, review UI and preview packaging. No production rollout or publication of private media to the public repository.
