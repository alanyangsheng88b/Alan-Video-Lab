## Why

Issue #3 needs real reproducible, named CAD output from Mac or an independent service, without adding an engine binary to the web client.

## What Changes

- Pin the standalone Sculta CLI in an isolated package, with no dependency added to the editor.
- Accept only typed, bounded CAD recipes; never execute user scripts or shell strings.
- Add one-shot CLI and authenticated HTTP adapters using the same generator and export checks.

## Capabilities

### New Capabilities

- `sculta-provider`: constrained standalone CAD provider.

## Impact

New optional Node package, checks, and operator documentation. No production deployment, live credential or web bundling.
