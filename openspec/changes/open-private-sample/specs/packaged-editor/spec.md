## ADDED Requirements

### Requirement: Restore a verified editable sample without replacing a document
The packaged editor SHALL hydrate its editable timeline, character and two audio stems at the root only when explicitly staged, use an isolated save key, and retain a visible way to the normal document.

#### Scenario: Open or resume sample
- **WHEN** a viewer opens the staged root and presses Play
- **THEN** the editor loads the real actor, captions, audio stems and scientific objects and plays from the timeline without manual import
- **AND** edits persist on reload and never replace the normal document

#### Scenario: Missing or altered private asset
- **WHEN** a staged asset is unavailable or fails identity checks
- **THEN** boot stops before replacing any document and offers retry or the normal workspace

#### Scenario: Ordinary build
- **WHEN** the page has no packaging marker
- **THEN** it requests no bundled private data and uses the existing document key
