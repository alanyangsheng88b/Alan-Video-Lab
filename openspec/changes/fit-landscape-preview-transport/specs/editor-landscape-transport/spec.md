## ADDED Requirements

### Requirement: First-screen folded landscape transport

The active Claude editing workbench SHALL keep its original playback and seek controls fully hittable above the bottom edge of the first folded landscape view, without requiring scrolling or overlapping the film.

#### Scenario: User controls the native scene preview

- **WHEN** an editable project with two distinguishable scenes is opened in folded mobile landscape and the user taps Play, Pause and an interior Seek position
- **THEN** the live canvas advances, holds the paused frame and paints a different real scene at the new playhead without pre-scrolling

#### Scenario: Existing timeline and other layouts remain intact

- **WHEN** the user taps the native timeline subtitle command or switches out of folded landscape
- **THEN** the timeline tracks, editing state and other layout modes are not changed by the landscape transport adjustment
