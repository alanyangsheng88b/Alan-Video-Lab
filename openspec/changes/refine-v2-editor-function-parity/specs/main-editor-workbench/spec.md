## ADDED Requirements

### Requirement: Primary navigation and timeline space
The Claude main editor SHALL keep primary workbench targets at least 40 CSS px on desktop and retain existing touch affordances, and SHALL display the nine unexpanded timeline rows fully at 1440×900 in compact density without creating another physical track.

#### Scenario: Character workbench route stays operable
- **WHEN** a user opens the compact main editor at 1366×768
- **THEN** the character entry has the existing 40 px hit area and both entering and returning use the same project

#### Scenario: Compact timeline rows
- **WHEN** the reference-sized editor displays its initial compact timeline
- **THEN** all nine displayed rows are within the scroll viewport and the saved physical tracks remain eight

### Requirement: Native local media presentation
The main editor SHALL show locally available decoded media where available, support name and media-type filtering, and reuse the existing native asset/undo operations.

#### Scenario: A filter does not edit a project
- **WHEN** a creator filters local media and adds a matching clip
- **THEN** the native timeline receives only the selected clip and an undo removes that clip without changing the filter
