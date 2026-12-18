## Why
The existing two-template editor cannot transfer an arbitrary original solid from a typed assistant proposal to the pinned CAD service.

## What Changes
- Add a bounded, explicit mm model for named solids, typed cross-sections, extrude, revolve and CSG.
- Reuse the review, revision and undo boundary without accepting arbitrary scripts.
- Preserve existing canonical assets and expose independently authored electronics templates.

## Impact
Pure first-party data and string generation only. Final geometry still requires strict validation by the independent provider and native import path.
