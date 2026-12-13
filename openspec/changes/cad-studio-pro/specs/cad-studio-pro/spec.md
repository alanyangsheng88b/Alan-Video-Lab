## ADDED Requirements

### Requirement: Generate a bounded real constructive recipe
The editor SHALL validate structured geometry and preserve named part identities and units through generation.

#### Scenario: Scientific construction without a fixed template
- **WHEN** a supported sketch, extrusion, revolution or boolean is submitted after review
- **THEN** the actual engine returns verified geometry or a clear error without applying invalid data

### Requirement: Apply scoped scientific model edits
The editor SHALL preserve unrelated clips and support reviewed edits, time selection and undo.

#### Scenario: Keep narration and actor while editing CAD
- **WHEN** a reviewer accepts an in-scope change to a device part
- **THEN** the targeted model changes, other tracks retain their state and the edit can be undone

### Requirement: Offer an editable narrated lesson
The new private preview SHALL include a playable and editable scientific lesson without requiring the user to import assets.

#### Scenario: Open the default preview and press Play
- **WHEN** an authorized owner opens the preview and starts playback
- **THEN** the model, labeled section or explosion, captions, voice and actor are synchronized on an editable timeline
