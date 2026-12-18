## ADDED Requirements

### Requirement: Discoverable face studio
The monitor SHALL provide a first-screen shortcut to the existing expression controls, timing editor and local model inputs.

#### Scenario: Find a tool and return
- **WHEN** the user opens the workspace, visits timing and files, then returns
- **THEN** native controls are visible, navigation targets are at least 44 CSS pixels in each dimension and focus returns to the shortcut

### Requirement: Honest audition
The face workspace SHALL use the project's real playback and distinguish energy-based pause detection from phoneme recognition.

#### Scenario: Audition an edit
- **WHEN** a user starts and stops playback in the face workspace and tries timing without a selected actor
- **THEN** the shared playhead advances, the main play state matches, and the actual error is shown without creating clips
