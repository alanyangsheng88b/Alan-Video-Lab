## Why

Deleting the final clip in a named project looks complete before the 600-ms autosave has started. A quick refresh can resurrect a previously saved clip when no new save has been acknowledged.

## What Changes

- Immediately queue native IndexedDB persistence for an intentional final clip deletion in a hydrated named or plain local project.
- Expose pending, committed and failed states truthfully; guard a user-initiated leave while the deletion is uncommitted.
- Compare the current stored revision in the transaction so this guarded write cannot replace a newer save from another page.
- Keep separate example and portable projects, ordinary debounce, media, Undo/Redo and explicit Save behavior intact.

## Capabilities

### New Capabilities

- `named-project-final-delete`: distinguish the working edit from durable deletion, preserve exact project scope and reject stale writes.

### Modified Capabilities

None.

## Impact

Local editor save status and a narrow conditional IndexedDB write. No remote service, portable schema or private workspace override. No promise that forced process termination can complete asynchronously.
