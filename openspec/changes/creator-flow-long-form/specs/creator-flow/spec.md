## ADDED Requirements

### Requirement: Long-form browser delivery
The editor SHALL export, storyboard and insert within a shared 10-minute project limit and SHALL reject longer projects with a clear message.

#### Scenario: Film longer than one minute
- **WHEN** a user exports a 75-second project
- **THEN** a playable file of that duration is produced

#### Scenario: Over the limit
- **WHEN** a project is longer than 10 minutes
- **THEN** export is refused before encoding and the project is unchanged

### Requirement: Source sound parity
Newly added footage SHALL retain its own sound, and preview and export SHALL derive level and fades from the same rule.

#### Scenario: Imported footage
- **WHEN** a user adds footage with sound and exports
- **THEN** the exported audio track contains that sound at the clip level and fades

#### Scenario: Existing project
- **WHEN** a project saved before this change contains footage
- **THEN** that footage stays silent until the user enables its sound

### Requirement: Fades survive cutting
Splitting a clip SHALL keep its fade-in on the first part and its fade-out on the last part only.

#### Scenario: Split a faded clip
- **WHEN** a clip with both fades is split
- **THEN** no fade appears at the cut

### Requirement: Visible playhead
The timeline SHALL keep the playhead visible during playback unless the user scrolls away.

#### Scenario: Head reaches the edge
- **WHEN** playback carries the playhead past the right edge
- **THEN** the timeline pages forward

#### Scenario: Manual scroll
- **WHEN** the user scrolls elsewhere during playback
- **THEN** the timeline stays where the user put it

### Requirement: Keyboard editing
The editor SHALL provide undoable copy, paste and same-track ripple delete, edit-point navigation, save, and an in-app shortcut reference, without intercepting text fields or dialogs.

#### Scenario: Ripple delete
- **WHEN** a user ripple-deletes a clip
- **THEN** later clips on that track close the gap, other tracks do not move, and one undo restores everything

### Requirement: Browsable electronics library
The Electronics workspace SHALL list the shipped components and principle animations with real thumbnails, search and categories.

#### Scenario: Insert a component
- **WHEN** a user chooses a component
- **THEN** its verified 3D scene is added as one editable clip in the first free interval at or after the playhead
