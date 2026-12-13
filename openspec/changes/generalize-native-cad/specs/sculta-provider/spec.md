## MODIFIED Requirements

### Requirement: Constrained external generation
The operator SHALL be able to generate validated CAD files from the same bounded recipe through the CLI or an authenticated service without browser bundling. The provider SHALL preserve original examples and accept named, bounded generic solids and validated electronic templates.

#### Scenario: Valid input
- **WHEN** a supported recipe is supplied
- **THEN** both providers return matching checked outputs, identifiers and engine version

#### Scenario: Untrusted input or missing credential
- **WHEN** a request contains an arbitrary command, file path, untrusted source or invalid credential
- **THEN** the service rejects it without starting a modeling job

#### Scenario: Resource pressure
- **WHEN** a job is cancelled or exceeds the hard deadline
- **THEN** the provider terminates the worker and reclaims its temporary output

#### Scenario: Generalized topology
- **WHEN** a custom plate or mounting tab differs from the legacy fixtures
- **THEN** it is judged by its measured geometry, not by a hardcoded part-name heuristic
