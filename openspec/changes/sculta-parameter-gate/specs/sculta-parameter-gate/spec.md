## ADDED Requirements

### Requirement: Deterministic bounded CAD generation
The editor SHALL reconstruct a named model from an allowlisted template and finite measurements in millimetres, rejecting extra instructions.

#### Scenario: Five-hole plate
- **WHEN** the default flange is compiled
- **THEN** the result has a 40 by 20 by 4 mm plate with four mounting holes and one central through-hole

#### Scenario: Untrusted input
- **WHEN** an unexpected field, invalid dimension, or arbitrary source edit is supplied
- **THEN** the request fails without changing the active model or history

### Requirement: Scoped proposal and revision checks
A CAD modification SHALL require an explicit acceptance matching the current revision and intended target.

#### Scenario: Reject or replace an obsolete proposal
- **WHEN** a proposal is rejected or superseded
- **THEN** it cannot later replace the active model

#### Scenario: Replay a saved request
- **WHEN** the model is undone or redone
- **THEN** its deterministically recompiled source is restored with a fresh revision, invalidating previous requests
