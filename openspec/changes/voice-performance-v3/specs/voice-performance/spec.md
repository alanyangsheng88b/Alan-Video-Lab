## ADDED Requirements
### Requirement: Word Timing Provenance
The editor SHALL require an alignment receipt matching the exact canonical narration audio and SHALL label the derived mouth motion as estimated, not phoneme alignment.
#### Scenario: Receipt for different audio
- **WHEN** the selected recording hash differs from the receipt
- **THEN** the editor refuses to apply changes.
### Requirement: Bounded Performance Edit
The editor SHALL apply an explicit performance edit in the existing undo system without rewriting body cues outside the edit or bypassing track locks.
#### Scenario: A locked actor
- **WHEN** the user stages an edit that changes the locked actor
- **THEN** no project state is modified.
#### Scenario: Author a left-hand accent
- **WHEN** the edit is eligible for a local left-hand accent
- **THEN** it contributes only during its finite interval without overwriting right-hand control fields.
