## Why
The Scientific CAD workspace needs the same controlled editing boundary for humans and assistants. Free-form scripts would make remote evaluation unnecessarily risky.

## What Changes
- Compile two versioned, constrained teaching models into Sculta input with explicit units, named parts, deterministic dimensions and bounded booleans.
- Propose changes by parameter and target ID; allow the user to accept or discard a review before replacing the active model.
- Keep the existing clip editor, scene store and CAD/STEP importer separate.

## Capabilities
### New Capabilities
- `sculta-parameter-gate`: strict CAD requests and versioned review.

## Impact
Pure first-party model code, controlled access through the existing editor API, and focused tests. No geometry kernel, cloud credentials, or browser evaluation runtime bundled.
