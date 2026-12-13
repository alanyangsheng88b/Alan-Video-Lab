## Context
A single existing IndexedDB key stores the visitor's working document. The actor is deliberately transient. The editor already loads File objects and validates its native scene IR.

## Decisions
Use a build-only marker injected into a new staging directory outside the repository. Bind all four same-origin files by byte count and SHA-256 and parse the self-contained actor with the existing loader. Use a content-specific key. Preserve personal additions, store packaged WAVs by reference, and rebind them on reload. Keep Play gesture-driven and leave the ordinary editor untouched. Reject malformed or missing package data with retry and an explicit way back to the original workspace.

## Risks
No static URL provides privacy; verify the host independently before deployment, and never copy the result into a public build, CI artifact, or repository. A changed package gets a new namespace. Device-specific storage or playback policies can require an extra gesture.
