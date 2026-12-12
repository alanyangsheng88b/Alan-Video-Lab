# Video Lab Preservation Specification

## Purpose
Define the compatibility baseline for incremental engineering changes.

## Requirements

### Requirement: Preserve the current application baseline
Development SHALL preserve the authorized character asset and existing editing, CAD, scientific animation, physics and export capabilities unless a separately approved specification changes them.

#### Scenario: Infrastructure-only change
- **WHEN** a change is limited to development infrastructure
- **THEN** application source and authorized model files remain unchanged and the existing application regression suite is retained

### Requirement: Report verification accurately
The project SHALL distinguish test execution outcomes, browser capability skips, device testing and production deployment.

#### Scenario: CI job succeeds with an unsupported codec test skipped
- **WHEN** a test is skipped because the browser lacks a required codec
- **THEN** the report identifies the skip without claiming successful browser encoding
