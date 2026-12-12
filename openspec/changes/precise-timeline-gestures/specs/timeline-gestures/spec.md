## ADDED Requirements

### Requirement: Anchored clip movement
The timeline SHALL retain the grabbed point before snapping the clip start, and reject edits on locked or incompatible tracks.

#### Scenario: Drag from the middle
- **WHEN** a user drags a clip by 56 pixels from its midpoint at 28 pixels per second with snapping off
- **THEN** its start advances by 2 seconds irrespective of clip width
- **AND** one undo restores the original position

### Requirement: Frame-aware trimming
Trim preview and commit SHALL use the same project frame rate, preserve the opposite edge and source bounds, and push exactly one history entry for a changed gesture.

#### Scenario: Trim in a 60 fps project
- **WHEN** a user extends an edge by 4 pixels at 28 pixels per second
- **THEN** the duration increases by 9 frames at 60 fps

#### Scenario: No-op trim
- **WHEN** a user clicks a handle without moving it or cancels a drag
- **THEN** the lane DOM, undo history and redo branch remain intact

### Requirement: Synchronous playback feedback
Seeking SHALL immediately align all lane playheads with the chosen time while avoiding repeated writes of unchanged clock text.

#### Scenario: Repeated scrubbing
- **WHEN** successive identical seek values are received
- **THEN** the displayed time and all playheads stay synchronized without duplicate clock text replacement

### Requirement: Inclusive transport, exclusive media end
The editor SHALL hold the final exportable frame at the end of a non-empty project, without moving the transport off the project boundary or changing cut semantics.

#### Scenario: Seek to the end of a 30 second performance
- **WHEN** the user seeks to 30 s in a 60 fps Alan project
- **THEN** the preview samples frame 1799, the transport reads 30 s, and Play starts at zero
