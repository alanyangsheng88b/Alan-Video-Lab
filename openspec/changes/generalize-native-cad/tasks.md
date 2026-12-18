## 1. Portable CAD generation
- [x] 1.1 Probe the published CLI and reproduce the schema and output-checking gaps.
- [x] 1.2 Share bounded geometry and file validation across the Node CLI and edge.
- [x] 1.3 Verify profile, revolution, boolean and prior templates; compare actual output hashes.
- [x] 1.4 Record runtime limits and enforce negative checks.

## Evidence
The original checker rejected a valid 20-triangle polygon extrusion as it assumed every alternative to the flange had a single cylindrical STEP surface. The npm registry reported 0.4.6 as the latest release; the lockfile, CLI and WASM matched. Local Node tests: 15/15 adapter, extended provider and edge checks passed. The independently built Worker was also executed with workerd 1.20261210.1 on a loopback socket with outbound network denied. Its 13 complete JSON bundles matched the external CLI byte for byte: two unchanged original defaults, nine illustrative electronic templates, an extruded plate and bored turned bushing, and a separate union/cut/intersection. A malformed command, oversized request, foreign origin and query-path attempt returned 400/413/403/404. These tests do not establish remote hosting, physical Mac performance or manufacturing fidelity.
