## ADDED Requirements

### Requirement: Versioned project interchange
The editor SHALL read its existing unmarked documents and SHALL label new exports without changing their editable scene or track payloads.

#### Scenario: Read a legacy document
- **WHEN** a user opens a valid pre-V2 project
- **THEN** its timeline, track locks, frame rate and view aspect remain available in the common editor.

#### Scenario: Unsupported version
- **WHEN** a user opens a project whose schema is newer or unsupported
- **THEN** the editor refuses the import before modifying the current project.

### Requirement: Local asset relinking
The editor SHALL describe portable audio and image/video references by the original asset key, size, type and content hash, without transmitting file bytes.

#### Scenario: Restore a portable project
- **WHEN** a media file with the expected SHA-256 and size is explicitly selected
- **THEN** all clips sharing that original asset key read the same relinked local file.

#### Scenario: Same filename, different content
- **WHEN** a selected file has the same filename but a different digest
- **THEN** it does not overwrite or relink the expected asset.
