## ADDED Requirements

### Requirement: Resume development from GitHub
The development process SHALL recover the current project context from versioned repository instructions, state, active change specifications and actual commit and test evidence.

#### Scenario: A new chat resumes the project
- **WHEN** an authorized user asks to continue Alan Video Lab
- **THEN** the assistant reads AGENTS.md, project state, active specifications and current refs before proposing or executing a change

### Requirement: Validate changes before production merge
The development process SHALL validate OpenSpec and preserve existing automated application checks before a production merge is proposed for owner approval.

#### Scenario: A feature branch contains a new specification
- **WHEN** a push or pull request triggers the quality workflow
- **THEN** the pinned OpenSpec CLI validates the change and the existing application checks remain available

#### Scenario: Verification is incomplete
- **WHEN** a check fails, is skipped, or is not available
- **THEN** the handoff reports its actual status and does not claim successful acceptance
