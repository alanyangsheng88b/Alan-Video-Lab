# Private CPU reconstruction

## ADDED Requirements
### Requirement: Opt-in recovery for complete results
The worker SHALL support explicit owner opt-in for restart recovery only when private retention is configured, and SHALL never retain source images for recovery.
#### Scenario: Restore an authenticated unexpired result
- **WHEN** an opted-in job successfully commits an authenticated, verified model and the same private worker is restarted before expiration
- **THEN** the verified model can be retrieved with the existing operator authorization and job ID until the original expiration.
#### Scenario: Ephemeral or expired results
- **WHEN** retention is not selected, a job has not completed, or its result has expired
- **THEN** it is not restored across restarts and no source image is replayed.
