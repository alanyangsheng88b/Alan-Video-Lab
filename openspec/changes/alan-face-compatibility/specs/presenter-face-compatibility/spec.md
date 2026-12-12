## ADDED Requirements

### Requirement: Honest coverage and deterministic expression playback
The editor SHALL report distinct, nonzero ARKit position morphs on the active model separately from runtime mouth shapes and eye meshes.

#### Scenario: Default presenter
- **WHEN** the original model is displayed
- **THEN** the editor reports zero of 52 ARKit shapes and its separate surface mouth support

#### Scenario: Imported shapes
- **WHEN** the user loads validated local face weight keyframes and seeks or trims a clip
- **THEN** compatible shapes interpolate consistently, absent names are not presented as driven, and unkeyed controls remain active

#### Scenario: Legacy eye labels
- **WHEN** performing a left wink on the validated legacy head follower
- **THEN** the eye on the actor's own left closes, regardless of camera direction

### Requirement: Mandarin cue silence
The presenter SHALL return to rest during gaps between timestamped utterances.

#### Scenario: Pause between words
- **WHEN** a local timing file has non-contiguous word intervals
- **THEN** all six mouth weights are zero throughout the gap

### Requirement: Visual editing panel
The editor SHALL expose a separate face editor with real actor previews, capability-dependent controls and undoable local keyframes.

#### Scenario: No authored eyelids
- **WHEN** editing the default presenter
- **THEN** the user can key an actual smile and undo it, but unavailable eyelid sliders remain disabled
