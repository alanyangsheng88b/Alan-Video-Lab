## Why
People and assistants need a shared, testable way to preview an edit to an annotated frame without executing arbitrary commands or overwriting a newer project.

## What Changes
- Generate a bounded target brief and typed, revision-scoped proposals. Never accept project JSON, arbitrary paths, scripts or URLs as commands.
- Show non-mutating diffs, support approval or rejection, and commit a validated edit as a single native history action.

## Capabilities
### New Capabilities
- `review-command-gate`: authorize only the live annotation, its target and its frame interval.

## Impact
Local editor adapter, pure edit engine and tests. No network, external models, filesystem bridge, upload, production mutation or autonomous approval.
