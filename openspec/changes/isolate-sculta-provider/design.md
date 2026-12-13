## Context
The editor already imports CAD. Generating it requires a separate execution and licensing boundary; source version, units and part identity must survive that boundary.

## Decisions
Use the pinned npm-release CLI as a fresh child process for each bounded job, not a linked library. A trusted compiler derives source only from a validated recipe. Use isolated temporary directories, fixed argv, limited environment, output checks, a watchdog and abort support. Only authorized same-origin service calls with constrained credentials may generate data. The GitHub job may use the same one-shot CLI without HTTP.

## Risks
Preview meshes do not imply exact or manufacturing-grade solids. Verify each export against release behavior. OS-level process, memory and network isolation still require deployment controls.
