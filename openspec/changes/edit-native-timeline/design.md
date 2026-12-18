## Context
The editor already owns a timeline and undo stack. Previews, structured operations and manual controls must observe the same project.

## Decisions
- Use the existing scale and eight lanes. Dragging a ruler or navigating with arrows is not an edit.
- A clip button carries its real identity. Clicking the selected clip places the head on the nearest contained frame. A drop selects the moved clip, and trims select their actual subject.
- Show unlocked and valid actions, do not silently split at a nearby clip, and pause transport when editing. Keep minimum cut and trim rules.
- Include cursor and selection in memory-only history. Keep shared feedback tied to its source clip if moved or split without widening its requested frame range. Do not duplicate feedback or shift later clips.

## Risks and rollback
Preserve composition input, recording, dialog shortcuts, no-op gestures and end-of-video behavior. A mark spanning a cut remains out of scope; never guess which half to edit. Reverting the feature does not require a project migration.
