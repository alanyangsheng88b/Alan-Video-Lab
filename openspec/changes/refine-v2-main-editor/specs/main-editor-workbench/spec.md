## ADDED Requirements
### Requirement: Native editing presentation
The application SHALL offer compact and standard editing presentation without changing projects or replacing native workspaces.
#### Scenario: Preserve project state
- **WHEN** a creator changes density or viewport size
- **THEN** the same clips, aspect ratio, timebase, commands and undo history remain loaded.
#### Scenario: Keep native routes
- **WHEN** a creator opens the guide or a dedicated workbench from the main editor
- **THEN** the existing workbench receives the existing project and the creator can return to editing.
### Requirement: Timeline composition identity
The editor SHALL distinguish display order from render composition.
#### Scenario: Move a visible row
- **WHEN** a semantic track appears in a different row
- **THEN** its stored track ID, project order, editing history and render behavior are unchanged.
### Requirement: Honest preview assets
The editor SHALL use actual available local media for thumbnails and avoid depicting unavailable media as loaded.
#### Scenario: Preview unready media
- **WHEN** an imported asset has not decoded or cannot decode
- **THEN** its existing editing actions stay available and its thumbnail does not pretend to be a decoded frame.
