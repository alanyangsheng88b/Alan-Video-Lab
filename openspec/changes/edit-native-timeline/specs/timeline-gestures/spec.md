## ADDED Requirements

### Requirement: Explicit native edit target
The native timeline SHALL expose the selected clip and permit a cut only at a valid interior time in the selected unlocked clip.

#### Scenario: A cut and its history
- **WHEN** a user splits a selected clip, undoes and redoes it
- **THEN** the right segment is selected after splitting, the original selection returns on undo, and redo selects the right segment
- **AND** the playhead and other clip positions are retained

### Requirement: Timeline navigation without mutation
Ruler drags and frame shortcuts SHALL seek and pause the original player without creating history or intercepting text entry.

#### Scenario: Touch or keyboard navigation
- **WHEN** the creator drags the time ruler or presses a frame key outside text controls
- **THEN** the playhead follows the project frame grid, and neighboring clips and the edit revision are unchanged

### Requirement: Keep relevant tracks in reach
The single workspace SHALL prioritize picture, Alan, subtitles, narration and music. It SHALL never hide a populated track.

#### Scenario: Reveal and collapse secondary lanes
- **WHEN** a creator opens all tracks, inserts a label and switches back to the common tracks
- **THEN** the label track remains visible alongside the five common tracks, without modifying project timing or deleting the other track nodes
