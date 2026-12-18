## ADDED Requirements

### Requirement: Selection does not imply execution
The planner SHALL default to the local mode; browser/manual workflows SHALL NOT require a worker or AI. Local unavailability MUST NOT trigger cloud upload or paid provision.

#### Scenario: A status receipt is stale or unavailable
- **WHEN** a local tool is selected but trustworthy recent status is not available
- **THEN** it is reported unavailable and browser editing stays usable

#### Scenario: Cloud data needs permission
- **WHEN** a cloud route would transfer a private asset or no cloud consent was supplied
- **THEN** the planner SHALL require the appropriate consent and SHALL NOT initiate an action

### Requirement: Constrained local execution
The optional worker SHALL use a permission-scoped Unix socket and authenticated requests, with a fixed operation set, bounded JSON, finite work limits, cancellation and short-lived verified results.

#### Scenario: Unsupported, cancelled or unauthenticated request
- **WHEN** the caller lacks authorization, requests an unknown operation, or cancels a queued or active job
- **THEN** arbitrary execution and result disclosure SHALL NOT occur
