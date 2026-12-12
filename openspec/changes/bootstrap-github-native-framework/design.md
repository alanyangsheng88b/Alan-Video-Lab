## Context
main c88ca5f is the verified Alpha 11 baseline. The rebuild branch was one commit behind, with zero unique commits, and was fast-forwarded.

## Goals / Non-Goals
- Resume from repository instructions, isolate writes, validate specs and report test evidence.
- No runtime rewrite, local tooling requirement, autonomous agent daemon or automatic production merge.

## Decisions
- Keep framework docs separate from runtime code.
- Pin OpenSpec 2.4.0 and refer to Superpowers 7.1.0, using original adaptation.
- Extend existing CI with an independent spec job; preserve application checks and write browser JSON evidence.
- Use read-only CI permissions and no deployment secrets. Confirm actual deployment through authorized deployment data and browser acceptance; report unavailable access.

## Risks / Trade-offs
- npm dependencies are not yet lockfile reproducible; address in V1.1.
- A green workflow can contain skipped individual tests; retain JSON and require honest interpretation.
- GitHub branch protection and Cloudflare configuration need separate admin access and owner approval.
- Rollback: revert framework-only commit via reviewed PR, preserve all existing history.

## Preview provenance
A postbuild script writes the application version and validated commit SHA to dist/build-info.json; no credentials or arbitrary environment data are exposed. CI asserts the built metadata matches the checked-out workflow SHA. Cloudflare dashboard controls remain external.
