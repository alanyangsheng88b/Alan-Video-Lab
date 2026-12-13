## ADDED Requirements

### Requirement: A proposal is not an edit
The UI SHALL show the exact target and validated change and require acceptance before a proposal modifies the project.

#### Scenario: Inspect a scoped response
- **WHEN** the user submits a well-formed assistant response for an existing mark
- **THEN** the UI presents before/after field values and offers accept, reject and adjustment without writing to the project

#### Scenario: Change or abandon the draft
- **WHEN** a user changes a draft, adjusts the target, or closes a pending proposal
- **THEN** the previous accept action and any late frame results cannot be reused

### Requirement: Truthful authoring paths
The studio SHALL distinguish local deterministic suggestions from manually exchanged ChatGPT tasks and only present rendered frame comparisons when available.

#### Scenario: No hosted model or clipboard
- **WHEN** a creator opens the ChatGPT handoff without clipboard permission
- **THEN** the scoped task remains selectable and no external request is sent
