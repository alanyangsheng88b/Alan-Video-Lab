## Why

Assuming every plate has five holes or every model is a MOSFET rejects valid general CAD; different validation at the CLI and edge also makes previews unreliable.

## What Changes

Check modeled topology, actual GLB bounds, named STEP solids and binary exports using a single bounded checker for both isolated execution environments. Retain the stricter template-specific assertions for the original samples.

## Capabilities

### Modified Capabilities

- `sculta-provider`: generic named-solid recipes, extrusion, revolution, booleans and catalog parts.

## Impact

Changes the external providers and tests, not their stable result format. No embedded engine in the editing frontend.
