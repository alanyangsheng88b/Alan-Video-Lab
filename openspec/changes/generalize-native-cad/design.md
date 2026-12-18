## Context
The named GLB format, millimetre-to-metre conversion and independent CLI and owner-only Worker transports already exist.

## Decisions
Keep compilation with the audited first-party schema. Validate size and modeling complexity before execution, topology before exporting, then validate actual bytes. Reject the entire job on malformed geometry or dangerous drawings. Preserve byte stability for the two original recipes.

## Risks
A synchronous WASM call cannot be preempted from its own Worker. Enforce static complexity limits, single-job admission and cooperative checks between phases; the host is responsible for preemption. The local provider also retains subprocess and memory limits.
