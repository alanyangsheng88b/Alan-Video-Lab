## Context
The editor uses one project with independent tracks for animated objects, presenter, captions and optional voice. Its empty monitor defaults to ten seconds; that placeholder must not precede a new film.

## Decisions
Keep a draft outside project history until the creator accepts. Rebuild speech and viseme estimates for changed lines, preserving the authored timing and gestures. Append at project end in one undoable operation; recheck locks, muted tracks, busy state and the 60-second browser export budget. Only an explicitly selected, locally readable recording creates a voice clip. Use existing project persistence, JSON and MP4 actions rather than alternate export logic.

## Risks and rollback
Template selection is not a live AI call. A recording is not a transcript alignment; browser export depends on codecs. Standalone JSON does not contain media bytes. Remove the guide hook and modules to revert; resulting clips remain editable.
