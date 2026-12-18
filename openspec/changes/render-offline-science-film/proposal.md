## Why

A creator can already prepare an editable science storyboard and a timed Mandarin WAV, but must manually pass several matching files and flags to obtain a voiced MP4. A successful production command can still leave no film to play.

## What Changes

- Add an explicit offline render mode to the existing producer, with a prompt timing parser shared with the beginner guide and a validated local project path for edits.
- Reuse the local H.264/AAC renderer and deliver the editable files alongside the MP4.
- Exercise actual Mandarin synthesis, decoded audio and subtitle timing in CI. No paid generation, voice cloning, browser changes or model changes.

## Capabilities
### New Capabilities
- `offline-science-film`: one-prompt local Mandarin science film with editable sources.

## Impact

Local producer, production documentation, an isolated CLI integration test and one parallel verification job in the existing read-only CI workflow. No change to production deployment or saved project schemas.
