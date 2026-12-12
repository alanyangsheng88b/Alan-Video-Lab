## Why
The offline science film needs less mechanical Mandarin narration and an auditable distinction between estimated and native timing.

## What Changes
- Opt into bounded, local Kokoro or MeloTTS inference from the existing CLI.
- Preserve default eSpeak and editable captions, record what was actually read, and validate film loudness.
- Allow native Kokoro timing only with the paired adapter. No model redistribution, cloning or automatic downloads.

## Capabilities
### New Capabilities
- `local-mandarin-voices`: Explicit stock Mandarin narration and provenance.

## Impact
Local production CLI, optional Python dependencies, documentation and offline contract tests only.
