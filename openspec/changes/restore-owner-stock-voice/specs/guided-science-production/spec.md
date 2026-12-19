## ADDED Requirements
### Requirement: Verified stock-only sidecar for an owner build
Owner stock staging SHALL read a known product build, accept only an explicitly source-pinned manifest, verify each bounded audio resource, and emit only the licensed stock sidecar without a private example or inference model. Existing hashes and API remain supported.

#### Scenario: Reviewed stock asset restoration
- **WHEN** an operator requests owner-only staging for verified build metadata and a staged known standard Mandarin bank
- **THEN** the resulting sidecar SHALL record the exact product commit, build-info digest, approved bank digest, and upstream license
- **AND** rejected or tampered inputs SHALL leave no staged artifact
- **AND** a browser SHALL verify expected media type, BLOB contents and exact timing before writing a real narration asset.
