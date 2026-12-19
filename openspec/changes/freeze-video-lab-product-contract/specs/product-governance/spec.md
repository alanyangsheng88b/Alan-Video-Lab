## ADDED Requirements
### Requirement: Traceable product records
The project SHALL map each confirmed requirement to a feature, design, task, test and explicit evidence state and SHALL retain unfinished entries.

#### Scenario: Incomplete candidate
- **WHEN** a candidate passes only the structural checks
- **THEN** release remains blocked and no test or visual acceptance is implied

### Requirement: Verified protected capability
The project SHALL verify protected historical features with actual interaction before marking them accepted and SHALL preserve independent historical versions.

#### Scenario: Insufficient actor capability
- **WHEN** only a public fallback is available
- **THEN** the UI MUST NOT claim the original high-quality character or fabricate unsupported expressions
