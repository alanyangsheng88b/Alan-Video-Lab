## Context

The editor already loads SceneIR and stores media in browser storage. Existing project saves and undo are part of the editing contract. Preview deployment is separate from the public production site.

## Goals / Non-Goals

- Goals: stable target IDs, range-aware review, shared edit history, editable built-in example and real geometrically driven model expressions.
- Non-goals: automatic publication, networked multi-user synchronization, an always-on language-model subscription, unrestricted code execution, public hosting of private GLBs, widening Site access, or claiming unsupported motion channels.

## Decisions

1. Treat annotations and proposal JSON as untrusted data. Only a bounded validator may convert supported operations into an editor change. Require revision and target compatibility. Accept commits atomically; rejecting leaves the project unchanged.
2. Store coordinates relative to the displayed frame; store exact frame/time and IDs independently. Layout or device-pixel-ratio changes do not change the target identity.
3. Keep the portable AI transfer separate from the rule-based helper. Copying an edit request and importing the returned proposal avoids unattended credentials and simulated clicks. Document the command and revision boundary for a later MCP wrapper; do not expose an unauthenticated write endpoint.
4. Use a private, access-controlled preview package. Keep preview media out of public Git and CI; CI uses synthetic/public fixtures. Example storage must be isolated from ordinary saved projects.
5. Verify model capabilities by moving geometry and report reduced presets rather than claiming all 52 ARKit shapes. Browser engine emulation is not physical device testing.

## Risks / Trade-offs

- New human edits can make prior proposals stale. Favor rejection over silently overwriting user changes.
- Coordinates are useful for review but may describe two visually overlapping objects. Confirm target ID rather than modifying every intersecting object.
- Browser audio needs a user gesture. Offer an obvious Play action, not silent autoplay or fabricated audio state.
- Historical production projects may lack newer optional fields. No migration may destroy prior autosave data.
