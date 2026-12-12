## ADDED Requirements

### Requirement: Reviewable local science film
The guide SHALL convert a supported Chinese topic and duration into an editable shot list without changing the current project or contacting an online provider.

#### Scenario: Review and revise
- **WHEN** a creator asks for a twelve-second GaN explanation and edits a draft line
- **THEN** the corresponding caption and estimated presenter mouth keys use the new line without changing the shot length

#### Scenario: Invalid or cancelled draft
- **WHEN** a draft is cancelled, unsupported, empty or longer than the remaining export duration
- **THEN** no new clips are committed

### Requirement: Real timeline and export
The guide SHALL append one undoable set of science, character and caption clips, and SHALL create a voice clip only for an explicitly supplied usable recording.

#### Scenario: No recording
- **WHEN** the creator accepts a script without audio
- **THEN** the first clip starts at zero on an empty timeline, no voice track is fabricated, and playback and export use the real project

#### Scenario: Recorded narration
- **WHEN** the creator supplies a local recording within the film length
- **THEN** the voice clip starts alongside the generated sequence and survives saving and reopening the local project
