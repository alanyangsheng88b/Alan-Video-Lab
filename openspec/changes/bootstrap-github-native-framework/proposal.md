## Why
Development must be resumable from phone or Mac without relying on prior chats or a local coding environment.

## What Changes
- Establish GitHub-native agent instructions, project state and engineering decisions.
- Add pinned OpenSpec validation and a documented Superpowers-inspired workflow.
- Preserve existing CI and expose individual browser outcomes.
- Require owner-authorized production merge.

## Capabilities
### New Capabilities
- `github-native-development`: repository-driven context recovery and auditable quality gates.
### Modified Capabilities
- None; application preservation baseline is recorded separately.

## Impact
Documentation, OpenSpec and GitHub Actions only. No application code, asset, package version or production settings change. Cloud CI uses Node 22 and a pinned OpenSpec CLI.
