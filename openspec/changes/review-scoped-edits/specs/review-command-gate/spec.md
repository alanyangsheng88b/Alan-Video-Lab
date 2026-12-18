## ADDED Requirements

### Requirement: Scoped review transactions
The editor SHALL validate every command against a live annotation, project revision and closed action vocabulary before recording an edit.

#### Scenario: Accepted request
- **WHEN** a user accepts a valid proposal for an editable target
- **THEN** it commits once through native history, keeps neighboring frame samples unchanged and supports undo

#### Scenario: Conflicting context
- **WHEN** a target, annotation, project revision or track lock changes during review
- **THEN** the pending proposal cannot commit

#### Scenario: Non-mutating refusal
- **WHEN** a request is rejected, invalid or out of scope
- **THEN** no command modifies the project or its undo history

#### Scenario: Splitting would detach another live mark
- **WHEN** a flat-field edit or trim would move an existing valid mark outside its referenced clip
- **THEN** the editor rejects the proposal, preserving all target IDs and timeline data
