# Private studio transport

## ADDED Requirements
### Requirement: Explicit deployment and verifiable evidence
The private worker SHALL enforce owner authentication and exact request origin. The review page SHALL not imply serving user inference when its results were produced offline or via loopback.
#### Scenario: Evaluate recorded outputs without a worker
- **WHEN** a review bundle includes recorded model evidence without a live inference backend
- **THEN** each output is tied to its explicit input, result and render hashes and the review offers no upload control.
