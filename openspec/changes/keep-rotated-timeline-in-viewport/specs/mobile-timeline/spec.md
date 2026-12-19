## ADDED Requirements
### Requirement: Folded landscape timeline remains reachable
The folded Claude timeline SHALL keep the visible lane scroller within the short-landscape viewport without hiding, reordering, or replacing tracks, timeline tools, or the picture and playback strip.

#### Scenario: Rotate after authoring a science project
- **WHEN** a creator rotates the phone from portrait to landscape, returns from the storyboard and uses Undo
- **THEN** the lane viewport SHALL fit with the contextual toolbar open
- **AND** the creator SHALL be able to reach the bottom track by scrolling the lane area without scrolling the entire document
- **AND** the same editing and save/reopen behavior SHALL remain available when rotated back to portrait.
