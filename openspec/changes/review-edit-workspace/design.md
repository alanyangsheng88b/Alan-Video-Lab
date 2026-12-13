## Context
The command service owns scope and revision validation, diffs, history and rollback. The marking surface owns the target, frame and normalized geometry.

## Goals / Non-Goals
Let users carry a revision-scoped request into ChatGPT and verify the returned JSON. Do not label local pattern matching as AI inference, execute assistant prose, or silently apply edits.

## Decisions
Use a native modal with stable controls and a local-only review state. Open it from a mark transfer event or assistant shortcut. Treat note text, pasted JSON, diagnostics and diff values as text. Invalidate pending approvals on draft changes or close. Render real comparison images only for a matching pending ID.

## Risks / Trade-offs
Clipboard permission may be unavailable; leave the exact text selectable. Small screens need reachable actions, explicit scrolling and safe-area padding. Keep the live timeline free of additional renderers or project mutations.
