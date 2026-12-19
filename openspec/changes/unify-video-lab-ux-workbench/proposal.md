## Why
Restore discoverable project, timeline and native workspaces without migrating existing project media or rebuilding mature engines.
## What Changes
- Independent project overview and explicit Studio entry.
- Seven semantic timeline categories over existing persisted tracks; clip, lane header and empty space context operations.
- Restore native scene thumbnails, selected-shot edits and the original motion library.
## Impact
- Affected code: entry routing, project overview, semantic timeline, native scene and motion workspace.
- Compatibility: old URLs, original SceneIR and editor serialization, legacy track IDs, NLA, old assets.
- Protected: main, PR #19, production, old preview. No private materials are added to the repository.
