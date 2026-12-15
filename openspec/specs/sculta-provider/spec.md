# sculta-provider Specification

## Purpose

Define the shipped bounded-recipe contract for Sculta CAD generation through the CLI or an authenticated modeling service while isolating the engine from the browser bundle.

## Requirements

### Requirement: Constrained external generation
The operator SHALL be able to generate validated CAD files from the same bounded recipe through the CLI or an authenticated service without browser bundling.

#### Scenario: Valid input
- **WHEN** a supported recipe is supplied
- **THEN** both providers return matching checked outputs, identifiers and engine version

#### Scenario: Untrusted input or missing credential
- **WHEN** a request contains an arbitrary command, file path, untrusted source or invalid credential
- **THEN** the service rejects it without starting a modeling job

#### Scenario: Resource pressure
- **WHEN** a job is cancelled or exceeds the hard deadline
- **THEN** the provider terminates the worker and reclaims its temporary output
